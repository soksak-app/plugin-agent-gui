// @vitest-environment jsdom
// The interrupt of a turn (docs/spec/gui.md#conversation) on the answers of the agents exposure for the recorded sessions of Claude Code and
// Codex in which the person pressed Escape twice: an interrupt is a row of its own with its reason, the turn that it stopped ends as
// stopped, and no prompt of the person stands for it.
import { describe, expect, it } from "vitest";
import { createConversation } from "../src/conversation";
import type { SessionView } from "../src/follow";
import { INTERRUPT, type Replay } from "./replay";

function rowsOf(replay: Replay) {
  const page = replay.turns.at(-1)!.after!.page!;
  const view: SessionView = { tab: "t", paired: true, program: null, kind: page.kind, session: page.session, title: page.title, total: page.total, start: 0, items: page.items, tools: page.tools, meta: null, error: null };
  const container = document.createElement("main");
  createConversation(container).draw(view);
  return { page, rows: [...container.querySelectorAll<HTMLElement>('[data-expose="agent-gui.row"]')] };
}

describe("interrupt", () => {
  for (const [name, replay] of Object.entries(INTERRUPT)) {
    it(`${name}: draws each interrupt as an interrupt row with its reason, and the turn that it stopped as stopped`, () => {
      const { rows } = rowsOf(replay);
      const prompts = replay.turns.map((turn) => turn.text);
      // The prompts are the lines that the person typed, and no row of a prompt stands for an interrupt.
      expect(rows.filter((row) => row.dataset.kind === "user").map((row) => row.querySelector(".prompt")?.textContent)).toEqual(prompts);
      const interrupts = rows.filter((row) => row.dataset.kind === "interrupt");
      expect(interrupts).toHaveLength(2);
      for (const row of interrupts) {
        expect(row.dataset.reason).toBe("interrupted");
        expect(row.textContent).toBe("중단됨 · 사람이 중단했다");
        // The turn that the interrupt stopped ends right after it, as stopped.
        const next = row.nextElementSibling as HTMLElement;
        expect(next.dataset.kind).toBe("turn");
        expect(next.dataset.end).toBe("interrupt");
        expect(next.textContent).toMatch(/^턴 중단됨/u);
      }
      // The turn of the last line ended as a turn ends.
      const turns = rows.filter((row) => row.dataset.kind === "turn");
      expect(turns.map((row) => row.dataset.end)).toEqual(["interrupt", "interrupt", "end"]);
      expect(turns.at(-1)!.textContent).toMatch(/^턴 완료/u);
      // The order: a prompt, its interrupt, a prompt, its interrupt, the last prompt.
      expect(rows.filter((row) => row.dataset.kind === "user" || row.dataset.kind === "interrupt").map((row) => row.dataset.kind)).toEqual(["user", "interrupt", "user", "interrupt", "user"]);
    });
  }

  it("codex: the call that the interrupt stopped is drawn stopped", () => {
    const { rows, page } = rowsOf(INTERRUPT.codex);
    const stopped = Object.values(page.tools).filter((tool) => tool.state === "stopped");
    expect(stopped).toHaveLength(1);
    const row = rows.find((entry) => entry.dataset.id === stopped[0].id)!;
    expect(row.dataset.state).toBe("stopped");
    expect(row.querySelector(".verb")!.textContent).toMatch(/중단됨$/u);
    // The interrupt that stopped it comes after it.
    const at = rows.indexOf(row);
    expect(rows.slice(at + 1).find((entry) => entry.dataset.kind !== "thinking")?.dataset.kind).toBe("interrupt");
  });

  it("names another reason that the agent gives as it gives it", () => {
    const container = document.createElement("main");
    const items = [{ kind: "system", subtype: "interrupt", time: "2026-01-01T00:00:00Z", text: null, data: { reason: "budget_exceeded", message: null } }, { kind: "turn", time: "2026-01-01T00:00:00Z", durationMs: 1500 }] as SessionView["items"];
    createConversation(container).draw({ tab: "t", paired: true, program: null, kind: "codex", session: "s", title: null, total: 2, start: 0, items, tools: {}, meta: null, error: null });
    const [interrupt, turn] = [...container.querySelectorAll<HTMLElement>('[data-expose="agent-gui.row"]')];
    expect(interrupt.dataset.reason).toBe("budget_exceeded");
    expect(interrupt.textContent).toBe("중단됨 · budget_exceeded");
    expect(turn.textContent).toBe("턴 중단됨 · 1.5초");
  });
});
