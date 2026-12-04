// @vitest-environment jsdom
// The switch between the GUI tab and its terminal tab (docs/spec/gui.md#switch), on the mock of the exposure boundary: the state that a
// restarted or restored GUI tab shows again, the prompts typed in the terminal tab, the end of the agent and its return, and a read again.
import { createBinder } from "@soksak/plugin-api";
import { describe, expect, it } from "vitest";
import manifest from "../plugin.json";
import { startPage } from "../src/page";
import { createMockPort, gridWith, settle, type MockPort } from "./mock-port";
import { after } from "./replay";

const declared = new Set(manifest.exposes.commands.map((command) => command.name));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Starts a GUI tab on the port, as a start or a restore of the view does. */
async function start(port: MockPort) {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const page = startPage({ port, root, tab: "t", saveDelay: 0 });
  createBinder((name, params) => page.commands[name](params), { check: (name) => { if (!declared.has(name)) throw new Error(`${name} is not declared`); } }).delegate(root);
  await page.ready;
  port.emit("core.grid", gridWith());
  await settle();
  return { page, root };
}

const typeInto = (root: HTMLElement, text: string) => {
  const input = root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!;
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

describe("switch", () => {
  it("writes the draft, the panel and its open cards to the tab state and shows them again in a restored GUI tab", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    const first = await start(port);
    typeInto(first.root, "half a line");
    await first.page.commands["agent-gui.panel"]({ open: false });
    await wait(5);
    const state = (await port.call("tab.state.read", {})) as Record<string, unknown>;
    expect(state).toMatchObject({ draft: "half a line", panel: false, cards: ["environment", "usage"], scroll: { end: true }, queue: [], terminal: [] });
    first.page.dispose();

    const second = await start(port);
    expect(second.root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!.value).toBe("half a line");
    expect(JSON.parse(second.root.querySelector<HTMLElement>('[data-expose="agent-gui.send"]')!.dataset.params!)).toEqual({ text: "half a line" });
    expect(second.page.status().panel).toBe(false);
  });

  it("scrolls a restored GUI tab to the saved row", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    await port.call("tab.state.write", { draft: "", panel: true, cards: [], scroll: { end: false, key: "turn:13", offset: 7 }, queue: [], terminal: [] });
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    const conversation = () => root.querySelector<HTMLElement>('[data-expose="agent-gui.conversation"]')!;
    const page = startPage({ port, root, tab: "t", saveDelay: 0 });
    let top = 0;
    Object.defineProperty(conversation(), "scrollTop", { get: () => top, set: (value) => { top = value; }, configurable: true });
    await page.ready;
    port.emit("core.grid", gridWith());
    await settle();
    const row = conversation().querySelector<HTMLElement>('[data-key="turn:13"]');
    expect(row).not.toBeNull();
    expect(top).toBe(row!.offsetTop + 7);
  });

  it("marks the prompts typed in the terminal tab and not the lines that the GUI sent", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    const { page, root } = await start(port);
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

  it("shows the end of the agent and of the terminal tab, and follows the tab again when an agent runs there", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    const { page, root } = await start(port);
    const ended = root.querySelector<HTMLElement>('[data-expose="agent-gui.ended"]')!;
    expect(ended.hidden).toBe(true);
    port.emit("core.grid", gridWith({ state: "idle", pid: 2, app: "zsh" }));
    await settle();
    expect(ended.hidden).toBe(false);
    expect(ended.textContent).toMatch(/^에이전트가 끝났다/u);
    expect(root.querySelector(".head .state")?.textContent).toBe("에이전트 끝남");
    port.emit("core.grid", { cards: [{ id: "card", tabs: [] }] });
    await settle();
    expect(ended.textContent).toMatch(/^터미널 탭이 닫혔다/u);
    expect(page.status().paired).toBe(false);

    port.show(after("Say hello"));
    port.calls.length = 0;
    port.emit("core.grid", gridWith({ state: "working", pid: 3, app: "claude-code" }));
    await settle();
    expect(ended.hidden).toBe(true);
    expect(port.calls.some((call) => call.name === "agents.session.read")).toBe(true);
    expect(page.status().session).toBe(after("Say hello").page!.session);
  });

  it("reads the session again from the button of the error line", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    port.answer("agents.session.read", () => { throw new Error("the session of tab t is not read yet"); });
    const { root, page } = await start(port);
    expect(page.status().error).toBe("the session of tab t is not read yet");
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => {
      const full = after("Use the Bash tool").page!;
      return { ...full, total: full.items.length, from, next: Math.min(full.items.length, from + count), items: full.items.slice(from, from + count) };
    });
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.reconnect"]')!.click();
    await settle();
    expect(page.status().error).toBeNull();
    expect(root.querySelector<HTMLElement>(".error")!.hidden).toBe(true);
  });

  it("writes a change of the queue to the tab state at once, so a reload right after a remove keeps the line removed", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    await port.call("tab.state.write", { draft: "", panel: true, cards: [], scroll: { end: true }, queue: [{ text: "kiwi", state: "stuck", reason: "refused" }], terminal: [] });
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    const page = startPage({ port, root, tab: "t" });
    await page.ready;
    port.emit("core.grid", gridWith());
    await settle();
    expect(page.status().queue).toHaveLength(1);
    await page.commands["agent-gui.queue.remove"]({ index: 0 });
    expect(((await port.call("tab.state.read", {})) as { queue: unknown[] }).queue).toEqual([]);
    page.dispose();
  });

  it("shows no error for the read that the end of the agent refuses", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    const { page, root } = await start(port);
    port.answer("agents.session.read", () => { throw new Error("tab t runs no agent of a known kind"); });
    port.answer("agents.session.meta", () => { throw new Error("tab t runs no agent of a known kind"); });
    port.emit("agents.session.list", [{ tab: "t", last: 9 }]);
    port.emit("core.grid", gridWith({ state: "idle", pid: 2, app: "zsh" }));
    await settle();
    expect(page.status().error).toBeNull();
    expect(root.querySelector<HTMLElement>(".error")!.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>('[data-expose="agent-gui.ended"]')!.hidden).toBe(false);
    expect(page.status().total).toBe(after("Use the Bash tool").page!.items.length);
  });
});
