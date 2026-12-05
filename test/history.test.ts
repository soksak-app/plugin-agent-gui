// @vitest-environment jsdom
// A session whose earlier items change (docs/spec/gui.md#following) on the recorded answers of the agents exposure for Claude Code started
// with a model that it does not know: before the first prompt the page holds the startup warning of the screen alone, and after the answer
// the same session holds the records of the session file first and the warning after them. The GUI draws the items as the last page gives
// them, each once.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { CLAUDE_WARNING, CODEX_ERROR } from "./replay";

describe("changed history", () => {
  it("starts over when an item that it loaded is no longer at its index, and draws the warning once", async () => {
    const turn = CLAUDE_WARNING.turns[0];
    expect(turn.before!.page!.items.map((item) => item.kind === "system" ? item.subtype : item.kind)).toEqual(["warning"]);
    const { root, port, page } = openLook(turn.before);
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    port.emit("agents.session.list", [turn.before!.row]);
    await settle();
    expect(root.querySelectorAll('[data-kind="warning"]')).toHaveLength(1);
    // The same session after the answer: its items grew, and the warning is no longer its first item. The program worked and is idle again.
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    port.show(turn.after);
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    port.emit("agents.session.list", [turn.after!.row]);
    await settle();
    await settle();
    const after = turn.after!.page!;
    expect(after.session).toBe(turn.before!.page!.session);
    expect(root.querySelectorAll('[data-kind="warning"]')).toHaveLength(1);
    expect(page.status()).toMatchObject({ from: 0, total: after.items.length });
    expect(page.view().items).toEqual(after.items);
  });

  it("tells two notices of the same time apart by their text, and draws the prompt that Codex wrote before them", async () => {
    // Codex writes its session at the first prompt: before it the page holds the two notices of its screen, which the agents plugin gave
    // at the same time, and after the answer the prompt comes first.
    const turn = CODEX_ERROR.turns[0];
    const [warning, count] = turn.before!.page!.items;
    expect(warning.time).toBe(count.time);
    const { root, port, page } = openLook(turn.before);
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "codex" }));
    port.emit("agents.session.list", [turn.before!.row]);
    await settle();
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "codex" }));
    await settle();
    port.show(turn.after);
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "codex" }));
    port.emit("agents.session.list", [turn.after!.row]);
    await settle();
    await settle();
    expect(page.view().items).toEqual(turn.after!.page!.items);
    expect([...root.querySelectorAll<HTMLElement>('[data-expose="agent-gui.row"]')].map((row) => row.dataset.kind)).toEqual(["user", "warning", "warning", "error", "turn"]);
  });
});
