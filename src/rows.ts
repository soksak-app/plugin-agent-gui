// The rows of the conversation (docs/spec/gui.md#conversation): the loaded items of the session turned into the rows that the page draws.
// Each row has a key that stays the same while its item stays, so a redraw keeps the element of a row that did not change. Consecutive
// reads and searches that ended well form one group row; the calls of a subagent are drawn in the row of the subagent, not as rows. A turn
// that an interrupt stopped ends right after the interrupt, which the agents plugin gives as a system item, not as a prompt.
import type { Item, Tool } from "./session";

export type Row =
  | { key: string; type: "user"; item: Extract<Item, { kind: "user" }> }
  | { key: string; type: "text" | "thinking"; item: Extract<Item, { kind: "text" | "thinking" }> }
  | { key: string; type: "tool"; tool: Tool }
  | { key: string; type: "group"; tools: Tool[] }
  /** The end of a turn: end for a turn that ended, interrupt for one that an interrupt stopped, refused for one whose request the service
   * refused with a status such as 404, the item before it. */
  | { key: string; type: "turn"; item: Extract<Item, { kind: "turn" }>; end: "end" | "interrupt" | "refused" }
  | { key: string; type: "system"; item: Extract<Item, { kind: "system" }> }
  /** Consecutive notices, such as the output of the hooks of the person, folded into one row. */
  | { key: string; type: "notices"; items: Array<Extract<Item, { kind: "system" }>> }
  | { key: string; type: "message"; item: Extract<Item, { kind: "message" }> }
  | { key: string; type: "missing"; id: string };

const GROUPED = new Set(["read", "search"]);
const groupable = (tool: Tool): boolean => GROUPED.has(tool.kind) && tool.state === "done";

/** The rows of the items, whose first item has the index start. */
export function buildRows(items: Item[], tools: Record<string, Tool>, start = 0): Row[] {
  const rows: Row[] = [];
  let group: Tool[] = [];
  const flush = () => {
    if (group.length === 1) rows.push({ key: `t:${group[0].id}`, type: "tool", tool: group[0] });
    else if (group.length > 1) rows.push({ key: `g:${group[0].id}`, type: "group", tools: group });
    group = [];
  };
  items.forEach((item, offset) => {
    if (item === undefined) return;
    const index = start + offset;
    if (item.kind === "tool") {
      const tool = tools[item.id];
      if (tool === undefined) {
        flush();
        rows.push({ key: `t:${item.id}`, type: "missing", id: item.id });
        return;
      }
      // A call of a subagent is drawn in the row of the subagent.
      if (tool.parent !== null && tool.parent !== undefined) return;
      if (groupable(tool)) {
        group.push(tool);
        return;
      }
      flush();
      rows.push({ key: `t:${tool.id}`, type: "tool", tool });
      return;
    }
    // A thinking block without text between calls does not break a group.
    if (item.kind === "thinking" && item.text.trim() === "" && group.length > 0) return;
    flush();
    // Consecutive notices form one row, keyed by the index of the first.
    if (item.kind === "system" && item.subtype === "notice") {
      const last = rows.at(-1);
      if (last?.type === "notices" && items[offset - 1]?.kind === "system" && (items[offset - 1] as { subtype: string }).subtype === "notice") last.items.push(item);
      else rows.push({ key: `n:${index}`, type: "notices", items: [item] });
      return;
    }
    switch (item.kind) {
      case "user": rows.push({ key: `u:${item.id}`, type: "user", item }); break;
      case "text":
      case "thinking": {
        const block = item as Extract<Item, { kind: "text" | "thinking" }>;
        rows.push({ key: `${block.kind}:${block.id}`, type: block.kind, item: block });
        break;
      }
      case "turn": {
        const before = items[offset - 1];
        const refused = before?.kind === "system" && before.subtype === "error" && typeof before.data?.status === "number" && before.data.status >= 400;
        rows.push({ key: `turn:${index}`, type: "turn", item, end: before?.kind === "system" && before.subtype === "interrupt" ? "interrupt" : refused ? "refused" : "end" });
        break;
      }
      case "system": rows.push({ key: `s:${index}`, type: "system", item }); break;
      case "message": rows.push({ key: `m:${item.id}`, type: "message", item }); break;
    }
  });
  flush();
  return rows;
}
