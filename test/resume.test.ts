// @vitest-environment jsdom
// The resume of an ended agent (docs/spec/gui.md#resume) on the mock of the exposure boundary: the recorded meta values name the session,
// 재개 runs agents.session.resume with them and the terminal tab of the GUI, where the agents plugin types the resume at the prompt of the
// shell, and the GUI keeps following that tab, as the recording continues the session after claude exited.
import { describe, expect, it } from "vitest";
import { resumeOf } from "../src/resume";
import { gridWith, settle } from "./mock-port";
import { open, hiddenOf } from "./open-page";
import { after, REPLAY } from "./replay";

const ENDED = { state: "idle", pid: 2, app: null };
const button = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.ended.resume"]')!;
const restart = REPLAY.turns.find((turn) => turn.text.startsWith("Say bye"))!;
const meta = after("Say hello").meta!;

/** The GUI over the tab t whose recorded agent answered Say hello and then exited to the shell of the tab. */
async function ended() {
  const opened = open("Say hello");
  opened.port.emit("core.grid", gridWith());
  await settle();
  opened.port.answer("agents.session.read", () => { throw new Error("tab t runs no agent of a known kind"); });
  opened.port.emit("core.grid", gridWith(ENDED));
  await settle();
  return opened;
}

describe("resume", () => {
  it("takes the kind, the session, the folder and the home of the recorded meta values", () => {
    expect(resumeOf(meta)).toEqual({ kind: "claude", session: meta.session, cwd: "{mock}/project", home: "{mock}/home" });
    expect(resumeOf({ ...meta, home: undefined })).toBeNull();
    expect(resumeOf(null)).toBeNull();
  });

  it("offers 재개 after the agent ended, resumes the session in the same terminal tab and keeps following it", async () => {
    const { port, page, root } = await ended();
    port.answer("agents.session.resume", ({ tab }) => ({ card: "card", tab }));
    expect(button(root).hidden).toBe(false);
    expect(button(root).dataset.command).toBe("agent-gui.resume");

    port.calls.length = 0;
    button(root).click();
    await settle();
    expect(port.calls.map(({ name, params }) => [name, params])).toEqual([
      ["agents.session.resume", { kind: "claude", session: meta.session, cwd: "{mock}/project", home: "{mock}/home", tab: "t" }],
    ]);
    expect(page.status()).toMatchObject({ tab: "t", error: null });

    // The agent starts again in the tab with the session, which the agents plugin reads from the recording.
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => {
      const full = restart.before!.page!;
      return { ...full, total: full.items.length, from, next: Math.min(full.items.length, from + count), items: full.items.slice(from, from + count) };
    });
    port.show(restart.before);
    port.emit("core.grid", gridWith({ state: "idle", pid: 3, app: "claude-code" }));
    await settle();
    expect(page.status()).toMatchObject({ tab: "t", paired: true, program: "idle", session: meta.session, error: null });
    expect(port.calls.filter((call) => call.name === "agents.session.read").every((call) => call.params.tab === "t")).toBe(true);
    expect(hiddenOf(root, '[data-expose="agent-gui.ended"]')).toBe(true);
    expect(hiddenOf(root, '[data-expose="agent-gui.ended.resume"]')).toBe(true);
    expect(port.calls.some(({ name }) => name === "core.layout.open" || name === "core.tab.overlay")).toBe(false);
  });

  it("shows a refused resume in the error line and keeps following the tab", async () => {
    const { port, page, root } = await ended();
    port.answer("agents.session.resume", () => { throw new Error("the terminal session of tab t has ended; resume in a new tab"); });
    await expect(page.commands["agent-gui.resume"]({})).rejects.toThrow("the terminal session of tab t has ended; resume in a new tab");
    expect(page.status()).toMatchObject({ tab: "t", error: "재개하지 못했다: the terminal session of tab t has ended; resume in a new tab" });
    expect(hiddenOf(root, ".read-error")).toBe(false);
  });

  it("refuses a reply that names another tab than its own", async () => {
    const { port, page } = await ended();
    port.answer("agents.session.resume", () => ({ card: "card", tab: "t2" }));
    await expect(page.commands["agent-gui.resume"]({})).rejects.toThrow('agents.session.resume answered the tab "t2", not t');
    expect(page.status()).toMatchObject({ tab: "t", error: '재개하지 못했다: agents.session.resume answered the tab "t2", not t' });
  });

  it("marks no prompt of the resumed session as typed in the terminal, also when the resume writes a session of another identifier", async () => {
    const { port, page, root } = await ended();
    port.answer("agents.session.resume", ({ tab }) => ({ card: "card", tab }));
    await page.commands["agent-gui.resume"]({});
    // claude --resume writes the history into a session file of a new identifier: the agents plugin reads the same prompts under it.
    const resumed = structuredClone(after("Say hello"));
    resumed.page!.session = "resumed-session";
    resumed.meta!.session = "resumed-session";
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => ({ ...resumed.page!, from, next: Math.min(resumed.page!.total, from + count), items: resumed.page!.items.slice(from, from + count) }));
    port.show(resumed);
    port.emit("core.grid", gridWith({ state: "idle", pid: 3, app: "claude-code" }));
    await settle();
    await settle();
    expect(page.status().session).toBe("resumed-session");
    expect(root.querySelectorAll('[data-source="terminal"]')).toHaveLength(0);
  });

  it("marks no prompt of the resumed session as typed in the terminal when the agents plugin reads it empty first", async () => {
    const { port, page, root } = await ended();
    port.answer("agents.session.resume", ({ tab }) => ({ card: "card", tab }));
    await page.commands["agent-gui.resume"]({});
    // Right after the resume the agents plugin reads the session of the tab without its items, then with them, as in the instance.
    const full = after("Say hello").page!;
    port.answer("agents.session.read", () => ({ ...full, total: 0, from: 0, next: 0, items: [], tools: {} }));
    port.emit("core.grid", gridWith({ state: "idle", pid: 3, app: "claude-code" }));
    await settle();
    await settle();
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => ({ ...full, from, next: Math.min(full.total, from + count), items: full.items.slice(from, from + count) }));
    port.emit("agents.session.list", [{ tab: "t", last: "read" }]);
    await settle();
    await settle();
    expect(page.status().total).toBe(full.total);
    expect(root.querySelectorAll('[data-source="terminal"]')).toHaveLength(0);
  });
});
