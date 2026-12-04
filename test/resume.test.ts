// @vitest-environment jsdom
// The resume of an ended agent (docs/spec/gui.md#resume) on the mock of the exposure boundary: the recorded meta values name the session,
// 재개 runs agents.session.resume with them, and the GUI tab follows the terminal tab of core.grid that shows the returned owned session.
import { describe, expect, it } from "vitest";
import type { GridTab } from "../src/port";
import { resumeOf } from "../src/resume";
import { startPage } from "../src/page";
import { createMockPort, gridWith, settle } from "./mock-port";
import { open } from "./open-page";
import { after } from "./replay";

const ENDED = { state: "idle", pid: 2, app: "zsh" };
const RESUMED: GridTab = { tab: "t2", plugin: "terminal", title: "claude", active: true, params: { session: "owned-2" }, program: { state: "idle", pid: 3, app: "claude-code" } };
const button = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.ended.resume"]')!;
const meta = after("Use the Bash tool").meta!;

describe("resume", () => {
  it("takes the kind, the session, the folder and the home of the recorded meta values", () => {
    expect(resumeOf(meta)).toEqual({ kind: "claude", session: meta.session, cwd: "{mock}/project", home: "{mock}/home" });
    expect(resumeOf({ ...meta, home: undefined })).toBeNull();
    expect(resumeOf(null)).toBeNull();
  });

  it("offers 재개 after the agent ended, resumes the session and follows the tab that shows it", async () => {
    const { port, page, root } = open();
    port.answer("agents.session.resume", () => ({ session: "owned-2" }));
    port.emit("core.grid", gridWith());
    await settle();
    expect(button(root).hidden).toBe(true);
    port.emit("core.grid", gridWith(ENDED));
    await settle();
    expect(button(root).hidden).toBe(false);
    expect(button(root).dataset.command).toBe("agent-gui.resume");

    port.calls.length = 0;
    button(root).click();
    await settle();
    expect(port.calls.find((call) => call.name === "agents.session.resume")?.params).toEqual({ kind: "claude", session: meta.session, cwd: "{mock}/project", home: "{mock}/home" });
    expect(page.status().tab).toBe("t");

    port.show(after("Say hello"));
    port.emit("core.grid", gridWith(ENDED, [RESUMED]));
    await settle();
    expect(page.status()).toMatchObject({ tab: "t2", paired: true, program: "idle", session: after("Say hello").page!.session, error: null });
    expect(port.calls.filter((call) => call.name === "agents.session.read").every((call) => call.params.tab === "t2")).toBe(true);
    expect(root.querySelector<HTMLElement>('[data-expose="agent-gui.ended"]')!.hidden).toBe(true);
    expect(button(root).hidden).toBe(true);
    // The tab shows the title of the session that it follows now, since its parameter still names the first terminal tab.
    expect(port.calls.filter((call) => call.name === "tab.title").at(-1)?.params).toBe(after("Say hello").page!.title);
    await page.commands["agent-gui.stop"]({}).catch(() => null);
    expect(port.calls.at(-1)).toEqual({ name: "agents.session.interrupt", params: { tab: "t2" } });
  });

  it("shows a refused resume in the error line and keeps the pairing", async () => {
    const { port, page, root } = open();
    port.answer("agents.session.resume", () => { throw new Error("a session of kind claude cannot be resumed"); });
    port.emit("core.grid", gridWith(ENDED));
    await settle();
    await expect(page.commands["agent-gui.resume"]({})).rejects.toThrow("a session of kind claude cannot be resumed");
    expect(page.status()).toMatchObject({ tab: "t", error: "재개하지 못했다: a session of kind claude cannot be resumed" });
    expect(root.querySelector<HTMLElement>(".error")!.hidden).toBe(false);
  });

  it("refuses when the window shows no tab of the resumed session in time", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    port.answer("agents.session.resume", () => ({ session: "owned-2" }));
    const root = document.createElement("div");
    const page = startPage({ port, root, tab: "t", resumeWait: 5 });
    port.emit("core.grid", gridWith(ENDED));
    await settle();
    await expect(page.commands["agent-gui.resume"]({})).rejects.toThrow("the window shows no tab of the resumed session owned-2");
    expect(page.status()).toMatchObject({ tab: "t", error: "재개하지 못했다: the window shows no tab of the resumed session owned-2" });
  });

  it("writes the followed tab to the tab state, and a restored GUI tab follows it", async () => {
    const port = createMockPort({ look: after("Use the Bash tool") });
    port.answer("agents.session.resume", () => ({ session: "owned-2" }));
    const first = startPage({ port, root: document.createElement("div"), tab: "t", saveDelay: 0 });
    await first.ready;
    port.emit("core.grid", gridWith(ENDED, [RESUMED]));
    await settle();
    await first.commands["agent-gui.resume"]({});
    await settle();
    expect(await port.call("tab.state.read", {})).toMatchObject({ tab: "t2" });
    first.dispose();

    const second = startPage({ port, root: document.createElement("div"), tab: "t", saveDelay: 0 });
    await second.ready;
    port.emit("core.grid", gridWith(ENDED, [RESUMED]));
    await settle();
    expect(second.status()).toMatchObject({ tab: "t2", paired: true });
  });
});
