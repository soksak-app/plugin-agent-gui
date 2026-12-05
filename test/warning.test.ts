// @vitest-environment jsdom
// The notices that an agent app shows only on its screen (docs/spec/gui.md#conversation), which the agents plugin gives as the system items
// warning: the startup warning and the warning count of Codex started with a model that the account refuses, and the startup warning of
// Claude Code started with a model that it does not know, on the recorded answers of the agents exposure.
import { describe, expect, it } from "vitest";
import type { SessionView } from "../src/follow";
import { drawView } from "./draw";
import { CLAUDE_WARNING, CODEX_ERROR, type Replay } from "./replay";

function rows(replay: Replay): HTMLElement[] {
  const page = replay.turns.at(-1)!.after!.page!;
  const view: SessionView = { tab: "t", paired: true, program: null, kind: page.kind, session: page.session, title: page.title, total: page.total, start: 0, items: page.items, tools: page.tools, meta: null, error: null };
  return drawView(view).rows;
}

describe("screen warnings", () => {
  it("draws the startup warning and the warning count of Codex as warnings", () => {
    const all = rows(CODEX_ERROR);
    const warnings = all.filter((row) => row.dataset.kind === "warning");
    expect(warnings.map((row) => [row.querySelector(".label")!.textContent, row.querySelector(".text")!.textContent])).toEqual([
      ["경고", "Your ChatGPT model list doesn't include `gpt-4.1`. Check the spelling or use /model to choose another model."],
      ["경고 3개", "에이전트가 경고 3개를 알렸다."],
    ]);
    expect(warnings[1].querySelector('[data-expose="agent-gui.warnings"]')!.textContent).toBe("경고 보기");
    // Codex writes its session at the first prompt, so the agents plugin gives the notices of its start after that prompt.
    expect(all.map((row) => row.dataset.kind)).toEqual(["user", "warning", "warning", "error", "turn"]);
    expect(getComputedStyle(warnings[0].querySelector(".label")!).whiteSpace).toBe("nowrap");
  });

  it("draws the startup warning of Claude Code for a model that it does not know", () => {
    const warnings = rows(CLAUDE_WARNING).filter((row) => row.dataset.kind === "warning");
    expect(warnings).toHaveLength(1);
    expect(warnings[0].querySelector(".text")!.textContent).toMatch(/^Model "claude-nonexistent-9" isn't recognized · context assumed to be 1m tokens/u);
  });
});
