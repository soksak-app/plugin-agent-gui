// The short results and the diffs of calls (docs/spec/gui.md#calls), on the calls of the recorded session where it has them.
import { describe, expect, it } from "vitest";
import { diffLines, diffOf, patchRows, resultSummary } from "../src/summaries";
import type { Tool } from "../src/session";
import { toolNamed } from "./replay";

const call = (kind: Tool["kind"], result: Record<string, unknown>, input: Record<string, unknown> = {}): Tool => ({
  id: "t", name: kind, kind, input, parent: null, message: null, state: "done", start: null, end: null, result,
});

describe("diffs", () => {
  it("keeps the common start and end as context and numbers each side", () => {
    expect(diffLines("a\nb\nc", "a\nx\nc")).toEqual([
      { type: "ctx", text: "a", old: 1, new: 1 },
      { type: "del", text: "b", old: 2, new: null },
      { type: "add", text: "x", old: null, new: 2 },
      { type: "ctx", text: "c", old: 3, new: 3 },
    ]);
    expect(diffLines("", "new")).toEqual([{ type: "add", text: "new", old: null, new: 1 }]);
  });

  it("reads the patch of the recorded Edit call with its newline notes", () => {
    const rows = diffOf(toolNamed("Edit"));
    expect(rows).toEqual([[
      { type: "del", text: "hello", old: 1, new: null },
      { type: "note", text: "No newline at end of file", old: null, new: null },
      { type: "add", text: "hi", old: null, new: 1 },
      { type: "note", text: "No newline at end of file", old: null, new: null },
    ]]);
    expect(resultSummary(toolNamed("Edit"))).toBe("+1 −1");
  });

  it("draws the content of the recorded Write call, whose patch is empty, as added lines", () => {
    expect(diffOf(toolNamed("Write"))).toEqual([[{ type: "add", text: "hello", old: null, new: 1 }]]);
  });

  it("numbers the hunks of a patch from their starts", () => {
    expect(patchRows([{ oldStart: 10, newStart: 12, lines: [" a", "-b", "+c"] }])[0].map((row) => [row.old, row.new])).toEqual([[10, 12], [11, null], [null, 13]]);
  });
});

describe("summaries", () => {
  it("gives the line count of the recorded Read call", () => {
    expect(resultSummary(toolNamed("Read"))).toBe("1줄");
  });

  it("counts the output lines of a shell call and names a background one", () => {
    const calls = Object.values({ a: toolNamed("Bash") });
    expect(calls).toHaveLength(1);
    expect(resultSummary(call("bash", { stdout: "---\nhi\nexit=0", stderr: "" }))).toBe("출력 3줄");
    expect(resultSummary(call("bash", { stdout: "", background: "b1" }))).toBe("백그라운드");
    expect(resultSummary(call("bash", { stdout: "" }))).toBe("");
  });

  it("counts the matches of a search and states nothing it does not know", () => {
    expect(resultSummary(call("search", { text: "a.ts\nb.ts\n" }))).toBe("2건");
    expect(resultSummary(call("web", { text: "page" }))).toBe("");
    expect(resultSummary({ ...call("read", { lines: 3 }), state: "running" })).toBe("");
  });
});
