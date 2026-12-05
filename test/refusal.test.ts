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
});
