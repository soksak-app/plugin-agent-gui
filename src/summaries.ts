// The short results and the diffs of tool calls (docs/spec/gui.md#calls). A summary states only what the result holds: a count that the
// result does not give is not guessed, and a call without one has the empty summary.
import type { Tool } from "./session";

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const count = (value: string): number => value.split("\n").filter((line) => line.trim() !== "").length;

/** One row of a diff: a context, an added or a removed line, or a note of the diff such as a missing newline. */
export interface DiffRow {
  type: "ctx" | "add" | "del" | "note";
  text: string;
  old: number | null;
  new: number | null;
}

/**
 * The rows of the change from one text to another: the common lines at the start and the end stay context, and the lines between them are
 * removed and added. It is the diff of a call that names the old and the new text but gives no patch.
 */
export function diffLines(before: string, after: string): DiffRow[] {
  const a = before === "" ? [] : before.split("\n");
  const b = after === "" ? [] : after.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  const rows: DiffRow[] = [];
  for (let at = 0; at < head; at += 1) rows.push({ type: "ctx", text: a[at], old: at + 1, new: at + 1 });
  for (let at = head; at < a.length - tail; at += 1) rows.push({ type: "del", text: a[at], old: at + 1, new: null });
  for (let at = head; at < b.length - tail; at += 1) rows.push({ type: "add", text: b[at], old: null, new: at + 1 });
  for (let at = 0; at < tail; at += 1) {
    const old = a.length - tail + at;
    rows.push({ type: "ctx", text: a[old], old: old + 1, new: b.length - tail + at + 1 });
  }
  return rows;
}

/** A hunk of a structured patch, as a writing call gives it. */
export interface Hunk {
  oldStart: number;
  newStart: number;
  lines: string[];
}

/** The rows of the hunks of a patch, numbered from the start of each hunk. */
export function patchRows(hunks: Hunk[]): DiffRow[][] {
  return hunks.map((hunk) => {
    let old = hunk.oldStart;
    let next = hunk.newStart;
    return hunk.lines.map((line): DiffRow => {
      const mark = line[0];
      const body = line.slice(1);
      if (mark === "+") return { type: "add", text: body, old: null, new: next++ };
      if (mark === "-") return { type: "del", text: body, old: old++, new: null };
      if (mark === "\\") return { type: "note", text: line.slice(2), old: null, new: null };
      return { type: "ctx", text: body, old: old++, new: next++ };
    });
  });
}

/** The hunks of the diff of a writing call: its patch, else the old and the new text of its input, else the content that it wrote. */
export function diffOf(tool: Tool): DiffRow[][] {
  const patch = tool.result?.patch;
  if (Array.isArray(patch) && patch.length > 0) return patchRows(patch as Hunk[]);
  const input = tool.input ?? {};
  if (Array.isArray(input.edits)) return (input.edits as Array<Record<string, unknown>>).map((edit) => diffLines(text(edit.old_string), text(edit.new_string)));
  if (typeof input.old_string === "string" || typeof input.new_string === "string") return [diffLines(text(input.old_string), text(input.new_string))];
  if (typeof input.content === "string") return [diffLines("", input.content)];
  return [];
}

/** The added and removed line counts of the rows. */
export function diffCounts(hunks: DiffRow[][]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const row of hunks.flat()) {
    if (row.type === "add") added += 1;
    if (row.type === "del") removed += 1;
  }
  return { added, removed };
}

/** The short result of a call that ended: the counts that its result gives, or the empty text. */
export function resultSummary(tool: Tool): string {
  if (tool.state === "running" || tool.state === "waiting") return "";
  const result = tool.result ?? {};
  switch (tool.kind) {
    case "read":
      return typeof result.lines === "number" ? `${result.lines}줄` : "";
    case "edit": {
      const { added, removed } = diffCounts(diffOf(tool));
      return added + removed === 0 ? "" : `+${added} −${removed}`;
    }
    case "search": {
      const lines = count(text(result.text));
      return lines === 0 ? "" : `${lines}건`;
    }
    case "bash": {
      if (typeof result.background === "string") return "백그라운드";
      const lines = count(text(result.stdout)) + count(text(result.stderr));
      return lines === 0 ? "" : `출력 ${lines}줄`;
    }
    default:
      return "";
  }
}
