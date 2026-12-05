// The timer check (docs/spec/gui.md#timers): a timer or a loop on a time without its reason in the comment above it is a finding.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = new URL("../scripts/check-timers.mjs", import.meta.url).pathname;

function check(source: string): { ok: boolean; out: string } {
  const folder = mkdtempSync(join(tmpdir(), "check-timers-"));
  writeFileSync(join(folder, "a.ts"), source);
  try {
    return { ok: true, out: execFileSync("node", [SCRIPT, folder], { encoding: "utf8", stdio: "pipe" }) };
  } catch (error) {
    return { ok: false, out: String((error as { stderr?: string }).stderr ?? "") };
  }
}

describe("timer check", () => {
  it("finds a timeout, an interval, an animation frame and a loop on a time without a reason", () => {
    const result = check([
      "setTimeout(run, 5000);",
      "const id = setInterval(read, 1000);",
      "requestAnimationFrame(step);",
      "while (Date.now() - start < 5000) read();",
      "// The read waits a moment.",
      "setTimeout(read, 100);",
    ].join("\n"));
    expect(result.ok).toBe(false);
    expect(result.out.split("\n").filter(Boolean).map((line) => line.replace(/^.*a\.ts:(\d+): ([^,;]+).*$/u, "$1 $2"))).toEqual([
      "1 setTimeout without a reason",
      "2 setInterval without a reason",
      "3 requestAnimationFrame without a reason",
      "4 a loop that compares a time without a reason",
      "6 setTimeout without a reason",
    ]);
  });

  it("passes a timer whose comment block above names one of the three reasons with its event", () => {
    const result = check([
      "// timer after the input event of the field: one write for a burst of keys.",
      "setTimeout(write, 300);",
      "// The ticker of the turn.",
      "// timer clock the program state working: the elapsed time of the turn.",
      "setInterval(draw, 1000);",
      "// timer bound the reply of the flush: a reply that never comes is an error.",
      "setTimeout(fail, 5000);",
    ].join("\n"));
    expect(result).toEqual({ ok: true, out: "Timer checks passed\n" });
  });

  it("refuses a reason without its event, of another kind, too short, or in the former form", () => {
    const result = check([
      "// timer after: a burst of keys of the field.",
      "setTimeout(write, 300);",
      "// timer poll every second: the state of the tab.",
      "setInterval(read, 1000);",
      "// timer after the input event: short.",
      "setTimeout(write, 300);",
      "// timer: coalesce after the input event of the field: one write for a burst of keys.",
      "setTimeout(write, 300);",
    ].join("\n"));
    expect(result.ok).toBe(false);
    expect(result.out.match(/without a reason/gu)).toHaveLength(4);
    expect(result.out.match(/timer marker without the form/gu)).toHaveLength(3);
  });

  it("finds a loop only when its condition compares a time, not when its body reads a clock", () => {
    const result = check([
      "for (const fn of observers) fn({ time: performance.now(), ...entry });",
      "while (pending.length > 0) handle(pending.shift(), Date.now());",
    ].join("\n"));
    expect(result).toEqual({ ok: true, out: "Timer checks passed\n" });
  });
});
