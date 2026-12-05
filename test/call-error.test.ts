// @vitest-environment jsdom
// The error text of a failed call (docs/spec/gui.md#conversation) on the recorded answers of the agents exposure: a read of a missing file
// in Claude Code, and a command that Claude Code refused with the wrapper <tool_use_error> around its text.
import { describe, expect, it } from "vitest";
import { createConversation } from "../src/conversation";
import type { SessionView } from "../src/follow";
import type { Page } from "../src/session";
import { INTERRUPT, REFUSAL } from "./replay";

function rows(page: Page): HTMLElement[] {
  const view: SessionView = { tab: "t", paired: true, program: null, kind: page.kind, session: page.session, title: page.title, total: page.total, start: 0, items: page.items, tools: page.tools, meta: null, error: null };
  const container = document.createElement("main");
  createConversation(container).draw(view);
  return [...container.querySelectorAll<HTMLElement>('[data-expose="agent-gui.row"]')];
}

describe("call error", () => {
  it("shows the error text of a failed read under its path", () => {
    const page = REFUSAL.turns[0].after!.page!;
    const read = Object.values(page.tools).find((tool) => tool.name === "Read")!;
    expect(read.state).toBe("failed");
    const row = rows(page).find((entry) => entry.dataset.id === read.id)!;
    expect(row.querySelector(".verb")!.textContent).toBe("x.txt 읽음 · 실패");
    expect(row.querySelector(".path")!.textContent).toBe("/nonexistent-dir/x.txt");
    expect(row.querySelector(".output.error")!.textContent).toBe("File does not exist. Note: your current working directory is {mock}/project.");
  });

  it("shows the text of a refused call without the wrapper <tool_use_error>", () => {
    const page = INTERRUPT.claude.turns.at(-1)!.after!.page!;
    const call = Object.values(page.tools).find((tool) => String(tool.result?.text ?? "").startsWith("<tool_use_error>"))!;
    expect(call.state).toBe("failed");
    const row = rows(page).find((entry) => entry.dataset.id === call.id)!;
    const text = row.querySelector(".output.error")!.textContent!;
    expect(text).toMatch(/^Blocked: standalone sleep 30\./u);
    expect(row.textContent).not.toContain("tool_use_error");
  });
});
