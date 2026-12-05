// @vitest-environment jsdom
// A call that the person refused (docs/spec/gui.md#conversation) on the recorded answers of the agents exposure after the person answered
// the permission question of Claude Code with 4. No: the row says that the call did not run because the person refused it, and shows
// none of the text that Claude Code gives the model.
import { describe, expect, it } from "vitest";
import type { SessionView } from "../src/follow";
import { drawView } from "./draw";
import { REFUSAL } from "./replay";

function rows(): HTMLElement[] {
  const page = REFUSAL.turns[1].after!.page!;
  const view: SessionView = { tab: "t", paired: true, program: null, kind: page.kind, session: page.session, title: page.title, total: page.total, start: 0, items: page.items, tools: page.tools, meta: null, error: null };
  return drawView(view).rows;
}

describe("refused call", () => {
  it("says that the refused command did not run, without the text for the model", () => {
    const row = rows().find((entry) => entry.dataset.tool === "bash")!;
    expect(row.dataset.state).toBe("denied");
    expect([".kind", ".target", ".state"].map((part) => row.querySelector(`.line ${part}`)!.textContent)).toEqual(["셸 명령", "Create empty probe-file.txt in current directory", "거절됨"]);
    expect(row.querySelector(".command")!.textContent).toBe("$ touch probe-file.txt");
    expect(row.querySelector(".refusal")!.textContent).toBe("사람이 거절해 실행하지 않았다.");
    expect(row.textContent).not.toContain("doesn't want to proceed");
    expect(row.querySelector(".error")).toBeNull();
  });

  it("follows the refusal with the interrupt of the turn", () => {
    const all = rows();
    const at = all.findIndex((entry) => entry.dataset.tool === "bash");
    const next = all.slice(at + 1).filter((entry) => entry.dataset.kind !== "system");
    expect(next[0].dataset.kind).toBe("interrupt");
    expect([next[0].querySelector(".label")!.textContent, next[0].querySelector(".text")!.textContent]).toEqual(["중단됨", "사람이 중단했다"]);
  });

  it("shows the words that the person added to the refusal without the note that Claude Code adds after them", () => {
    // The result of a command that the person refused with `4. No` and a text in the instance (agents.session.respond amend).
    const text = "The user doesn't want to proceed with this tool use. The tool use was rejected (eg. if it was a file edit, the new_string was NOT written to the file). To tell you how to proceed, the user said:\ndo not create files; say no\n\nNote: The user's next message may contain a correction or preference. Pay close attention — if they explicitly disagree with a previous action, please do not repeat it.";
    const tool = { id: "c", name: "Bash", kind: "bash", state: "denied", parent: null, input: { command: "touch probe-file.txt", description: "Touch" }, result: { text }, start: null, end: null } as any;
    const [row] = drawView({ tab: "t", paired: true, program: null, kind: "claude", session: "s", title: null, total: 1, start: 0, items: [{ kind: "tool", id: "c", time: "" }], tools: { c: tool }, meta: null, error: null }).rows;
    expect(row.querySelector(".refusal")!.textContent).toBe("사람이 거절해 실행하지 않았다: do not create files; say no");
  });
});
