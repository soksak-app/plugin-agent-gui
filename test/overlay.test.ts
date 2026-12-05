// @vitest-environment jsdom
// The GUI over its terminal tab (docs/spec/gui.md#tab-overlay, docs/spec/gui.md#switch), on the mock of the exposure boundary with the
// recorded answers of the agents exposure: the view that a hide and a show of the overlay keep, the prompts typed in the terminal tab, the
// end of the agent and its new start in the same tab, as the recording exits claude and starts it again with --continue, and a read again.
import { describe, expect, it } from "vitest";
import { gridWith, settle, type MockPort } from "./mock-port";
import { open } from "./open-page";
import { after, REPLAY } from "./replay";
import type { Grid, GridTab } from "../src/port";

const CLAUDE = { state: "idle", pid: 1, app: "claude-code" };
/** core.grid with the GUI over the tab t hidden or shown. */
function withOverlay(shown: boolean, program: GridTab["program"] = CLAUDE): Grid {
  const grid = gridWith(program);
  grid.cards[0].tabs[0].overlays = [{ overlay: "agent-gui.gui", label: "GUI", shown }];
  return grid;
}
const reads = (port: MockPort) => port.calls.filter(({ name }) => name === "agents.session.read").length;
const typeInto = (root: HTMLElement, text: string) => {
  const input = root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!;
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

async function start(text = "Use the Bash tool") {
  const opened = open(text);
  opened.port.emit("core.grid", gridWith());
  await settle();
  return opened;
}

describe("tab overlay", () => {
  it("keeps its view across a hide and a show of the overlay and reads nothing for them", async () => {
    const { port, page, root } = await start();
    typeInto(root, "half a line");
    await page.commands["agent-gui.panel"]({ open: false });
    const before = reads(port);
    port.emit("core.grid", withOverlay(false));
    port.emit("core.grid", withOverlay(true));
    await settle();
    expect(reads(port)).toBe(before);
    expect(root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!.value).toBe("half a line");
    expect(page.status()).toMatchObject({ tab: "t", panel: false, total: after("Use the Bash tool").page!.items.length });
  });

  it("hides itself over its tab with agent-gui.tui, from the buttons of the ended line and of the wait card", async () => {
    const { port, page, root } = await start();
    port.emit("core.grid", gridWith({ state: "idle", pid: 2, app: null }));
    await settle();
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.ended.terminal"]')!.click();
    await settle();
    expect(await page.commands["agent-gui.tui"]({})).toBeNull();
    const overlays = port.calls.filter(({ name }) => name === "core.tab.overlay").map(({ params }) => params);
    expect(overlays).toEqual([{ tab: "t", overlay: "agent-gui.gui", shown: false }, { tab: "t", overlay: "agent-gui.gui", shown: false }]);
    expect(port.calls.some(({ name }) => name === "core.layout.select" || name === "core.layout.open")).toBe(false);
  });

  it("marks the prompts typed in the terminal tab and not the lines that the GUI sent", async () => {
    const { port, page, root } = await start();
    port.show(after("Run `sleep 8"));
    port.emit("agents.session.list", [{ tab: "t", last: 1 }]);
    await settle();
    const typed = after("Run `sleep 8").page!.items.filter((item) => item.kind === "user").at(-1)!;
    expect(root.querySelector<HTMLElement>(`[data-key="u:${typed.id}"]`)!.dataset.source).toBe("terminal");
    expect(root.querySelector(`[data-key="u:${typed.id}"] .source`)?.textContent).toBe("터미널에서 입력");

    const next = after("Use the AskUserQuestion").page!.items.filter((item) => item.kind === "user").at(-1)! as { id: string; text: string };
    await page.commands["agent-gui.send"]({ text: next.text });
    await settle();
    port.show(after("Use the AskUserQuestion"));
    port.emit("agents.session.list", [{ tab: "t", last: 2 }]);
    await settle();
    expect(root.querySelector<HTMLElement>(`[data-key="u:${next.id}"]`)!.dataset.source).toBeUndefined();
  });

  it("follows the agent that exits and starts again in its tab, as the recording continues the session, and opens no tab", async () => {
    const restart = REPLAY.turns.find((turn) => turn.text.startsWith("Say bye"))!;
    const { port, page, root } = await start("Say hello");
    const ended = root.querySelector<HTMLElement>('[data-expose="agent-gui.ended"]')!;
    expect(ended.hidden).toBe(true);
    // claude exits to the shell of the tab: core keeps the open overlay over the tab, and the agents plugin no longer reads the tab.
    port.answer("agents.session.read", () => { throw new Error("tab t runs no agent of a known kind"); });
    port.emit("core.grid", withOverlay(true, { state: "idle", pid: 7, app: null }));
    await settle();
    expect(ended.hidden).toBe(false);
    expect(ended.textContent).toMatch(/^에이전트가 끝났다/u);
    expect(root.querySelector(".head .state")?.textContent).toBe("에이전트 끝남");
    expect(page.status().error).toBeNull();

    // claude --continue starts in the same tab with the same session: the GUI reads it again, its prompts of the first read are history.
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => {
      const full = restart.before!.page!;
      return { ...full, total: full.items.length, from, next: Math.min(full.items.length, from + count), items: full.items.slice(from, from + count) };
    });
    port.show(restart.before);
    port.emit("core.grid", withOverlay(true, { state: "idle", pid: 8, app: "claude-code" }));
    await settle();
    expect(ended.hidden).toBe(true);
    expect(page.status()).toMatchObject({ tab: "t", session: restart.before!.page!.session, total: restart.before!.page!.items.length });
    expect(root.querySelectorAll('[data-source="terminal"]')).toHaveLength(0);

    // The line typed in the terminal tab after the start is new.
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => {
      const full = restart.after!.page!;
      return { ...full, total: full.items.length, from, next: Math.min(full.items.length, from + count), items: full.items.slice(from, from + count) };
    });
    port.show(restart.after);
    port.emit("agents.session.list", [{ tab: "t", last: 3 }]);
    await settle();
    const bye = restart.after!.page!.items.filter((item) => item.kind === "user").at(-1)!;
    expect(root.querySelector<HTMLElement>(`[data-key="u:${bye.id}"]`)!.dataset.source).toBe("terminal");
    expect(port.calls.some(({ name }) => name === "core.layout.open" || name === "core.tab.overlay")).toBe(false);
  });

  it("says that the window holds no terminal tab and disables the input", async () => {
    const { page, root, port } = await start();
    port.emit("core.grid", { cards: [{ id: "card", tabs: [] }] });
    await settle();
    expect(root.querySelector<HTMLElement>('[data-expose="agent-gui.ended"]')!.textContent).toMatch(/^창에 터미널 탭이 없다/u);
    expect(root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!.disabled).toBe(true);
    expect(page.status().paired).toBe(false);
  });

  it("reads the session again from the button of the error line", async () => {
    const { root, page, port } = open();
    port.answer("agents.session.read", () => { throw new Error("the session of tab t is not read yet"); });
    port.emit("core.grid", gridWith());
    await settle();
    expect(page.status().error).toBe("the session of tab t is not read yet");
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => {
      const full = after("Use the Bash tool").page!;
      return { ...full, total: full.items.length, from, next: Math.min(full.items.length, from + count), items: full.items.slice(from, from + count) };
    });
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.reconnect"]')!.click();
    await settle();
    expect(page.status().error).toBeNull();
    expect(root.querySelector<HTMLElement>(".read-error")!.hidden).toBe(true);
  });

  it("shows no error for the read that the end of the agent refuses", async () => {
    const { port, page, root } = await start();
    port.answer("agents.session.read", () => { throw new Error("tab t runs no agent of a known kind"); });
    port.answer("agents.session.meta", () => { throw new Error("tab t runs no agent of a known kind"); });
    port.emit("agents.session.list", [{ tab: "t", last: 9 }]);
    port.emit("core.grid", gridWith({ state: "idle", pid: 2, app: "zsh" }));
    await settle();
    expect(page.status().error).toBeNull();
    expect(root.querySelector<HTMLElement>(".read-error")!.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('[data-expose="agent-gui.ended"]')!.hidden).toBe(false);
    expect(page.status().total).toBe(after("Use the Bash tool").page!.items.length);
  });
});
