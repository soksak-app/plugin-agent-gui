// @vitest-environment jsdom
// The notices that an agent app shows only on its screen (docs/spec/gui.md#conversation), which the agents plugin gives as the system items
// warning: the startup warning and the warning count of Codex started with a model that the account refuses, and the startup warning of
// Claude Code started with a model that it does not know, on the recorded answers of the agents exposure.
import { describe, expect, it } from "vitest";
import { CONVERSATION_CSS, createConversation } from "../src/conversation";
import type { SessionView } from "../src/follow";
import { CLAUDE_WARNING, CODEX_ERROR, type Replay } from "./replay";

function rows(replay: Replay): HTMLElement[] {
  const page = replay.turns.at(-1)!.after!.page!;
  const view: SessionView = { tab: "t", paired: true, program: null, kind: page.kind, session: page.session, title: page.title, total: page.total, start: 0, items: page.items, tools: page.tools, meta: null, error: null };
  const container = document.createElement("main");
  const style = document.createElement("style");
  style.textContent = CONVERSATION_CSS;
  document.body.replaceChildren(style, container);
  createConversation(container).draw(view);
  return [...container.querySelectorAll<HTMLElement>('[data-expose="agent-gui.row"]')];
}

describe("screen warnings", () => {
  it("draws the startup warning and the warning count of Codex as warnings", () => {
    const all = rows(CODEX_ERROR);
    const warnings = all.filter((row) => row.dataset.kind === "warning");
    expect(warnings.map((row) => row.textContent)).toEqual([
      "⚠ 경고Your ChatGPT model list doesn't include `gpt-4.1`. Check the spelling or use /model to choose another model.",
      "⚠ 경고3개 · 내용은 터미널 탭에서 f2 로 본다",
    ]);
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
