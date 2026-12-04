// @vitest-environment jsdom
// The seen mark (docs/spec/gui.md#seen) on the mock of the exposure boundary: while the GUI tab is the shown tab of its card, a row of
// agents.session.list that marks the session of the followed tab unread is marked seen with agents.session.seen {tab}.
import { describe, expect, it } from "vitest";
import type { Grid } from "../src/port";
import { gridWith, settle } from "./mock-port";
import { open } from "./open-page";

const IDLE = { state: "idle", pid: 1, app: "claude-code" };
const row = (unread: boolean, tab = "t") => [{ tab, state: unread ? "unread" : "idle", unread }];
/** core.grid with the terminal tab t shown and the GUI tab hidden in the same card. */
const terminalShown = (): Grid => {
  const grid = gridWith(IDLE);
  for (const entry of grid.cards[0].tabs) entry.active = entry.tab === "t";
  return grid;
};
const seen = (port: ReturnType<typeof open>["port"]) => port.calls.filter(({ name }) => name === "agents.session.seen").map(({ params }) => params);

describe("seen", () => {
  it("marks the session seen when the GUI tab is shown and at each new unread answer while it stays shown", async () => {
    const { port } = open();
    port.answer("agents.session.seen", () => null);
    port.emit("core.grid", terminalShown());
    port.emit("agents.session.list", row(true));
    await settle();
    // The GUI tab is hidden: the session stays unread.
    expect(seen(port)).toEqual([]);
    port.emit("core.grid", gridWith(IDLE));
    await settle();
    expect(seen(port)).toEqual([{ tab: "t" }]);
    // The same unread value marks nothing again; the row read after the mark clears it, and the next turn that ends unread marks it again.
    port.emit("agents.session.list", row(true));
    await settle();
    expect(seen(port)).toEqual([{ tab: "t" }]);
    port.emit("agents.session.list", row(false));
    port.emit("agents.session.list", row(true));
    await settle();
    expect(seen(port)).toEqual([{ tab: "t" }, { tab: "t" }]);
  });

  it("marks nothing for a read row or for another tab, and logs a refusal", async () => {
    const failures: string[] = [];
    const { port } = open("Use the Bash tool", { failed: (text) => failures.push(text) });
    port.answer("agents.session.seen", () => { throw new Error("tab t is not followed"); });
    port.emit("core.grid", gridWith(IDLE));
    port.emit("agents.session.list", [...row(false), ...row(true, "other")]);
    await settle();
    expect(seen(port)).toEqual([]);
    port.emit("agents.session.list", row(true));
    await settle();
    expect(seen(port)).toEqual([{ tab: "t" }]);
    expect(failures).toEqual(["agents.session.seen: tab t is not followed"]);
  });

  it("marks the unread session of the tab that a resume follows", async () => {
    const { port, page } = open();
    port.answer("agents.session.seen", () => null);
    port.answer("agents.session.resume", () => ({ card: "card", tab: "t2" }));
    const resumed = { tab: "t2", plugin: "terminal", title: "claude", active: false, params: { session: "owned-2" }, program: IDLE };
    // The meta values that the resume takes are read while the agent of the tab runs.
    port.emit("core.grid", gridWith(IDLE));
    await settle();
    port.emit("core.grid", gridWith({ state: "idle", pid: 2, app: "zsh" }, [resumed]));
    port.emit("agents.session.list", row(true, "t2"));
    await settle();
    expect(seen(port)).toEqual([]);
    await page.commands["agent-gui.resume"]({});
    await settle();
    expect(seen(port)).toEqual([{ tab: "t2" }]);
  });
});
