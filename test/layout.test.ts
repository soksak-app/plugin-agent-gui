// @vitest-environment jsdom
// The layout of the rows (docs/spec/gui.md#conversation) on the recorded answers of a Codex turn that failed and of a Claude Code command
// that the person refused: a label and a time stay on one line, whatever room the text beside them takes.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { CODEX_ERROR, REFUSAL } from "./replay";

async function shown(look: Parameters<typeof openLook>[0], program: Parameters<typeof gridWith>[0]) {
  const opened = openLook(look);
  opened.port.emit("core.grid", gridWith(program));
  await settle();
  await settle();
  return opened;
}

describe("row layout", () => {
  it("keeps the label of an error row on one line beside its text", async () => {
    const { root } = await shown(CODEX_ERROR.turns[0].after, { state: "idle", pid: 1, app: "codex" });
    const row = root.querySelector<HTMLElement>('[data-expose="agent-gui.row"][data-kind="error"]')!;
    expect(row.querySelector(".label")!.textContent).toBe("오류");
    expect(row.textContent).toContain("The 'gpt-4.1' model is not supported when using Codex with a ChatGPT account.");
    const label = getComputedStyle(row.querySelector(".label")!);
    expect(label.whiteSpace).toBe("nowrap");
    expect(label.flexShrink).toBe("0");
    // The text takes the room that is left and wraps by word.
    const text = getComputedStyle(row.querySelector(".text")!);
    expect(text.minWidth).toBe("0px");
    expect(text.whiteSpace).toBe("pre-wrap");
  });

  it("does not style a row with the rule of the error line of the page", async () => {
    const { root } = await shown(CODEX_ERROR.turns[0].after, { state: "idle", pid: 1, app: "codex" });
    const row = root.querySelector<HTMLElement>('[data-kind="error"]')!;
    // The error line under the header has a class of its own, so an error row takes neither its padding nor its font size.
    expect(getComputedStyle(row).fontSize).not.toBe("12px");
    expect(getComputedStyle(row).paddingLeft).not.toBe("10px");
  });

  it("keeps the kind, the state and the time of a call on one line while its target takes the room that is left", async () => {
    const { root } = await shown(REFUSAL.turns[1].after, { state: "idle", pid: 1, app: "claude-code" });
    const row = [...root.querySelectorAll<HTMLElement>('[data-kind="tool"]')].find((entry) => entry.dataset.tool === "bash")!;
    expect(row.querySelector(".time")!.textContent).toMatch(/^\d+\.\d초$/u);
    for (const part of [".kind", ".state", ".time"]) {
      const style = getComputedStyle(row.querySelector(`.line ${part}`)!);
      expect(style.whiteSpace).toBe("nowrap");
      expect(style.flexShrink).toBe("0");
    }
    const target = getComputedStyle(row.querySelector(".target")!);
    expect(target.minWidth).toBe("0px");
    expect(target.flexGrow).toBe("1");
  });
});
