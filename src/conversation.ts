// The conversation of the GUI (docs/spec/gui.md#conversation). It draws the rows of src/rows.ts, one element for each row with the element
// name agent-gui.row and data-kind, and keeps the element of a row whose content did not change, so an open block stays open and a redraw
// of a long session touches only the rows that changed. The view follows the end while the person keeps it there: a scroll of the person
// decides it, and a draw or a change of the room of the conversation keeps the end in view.
import { control, el } from "./dom";
import type { SessionView } from "./follow";
import { OLDER } from "./follow";
import { markdown } from "./markdown";
import { buildRows, type Row } from "./rows";
import type { Item, Tool } from "./session";
import { agentProgress } from "./subagents";
import { diffOf, resultSummary, type DiffRow } from "./summaries";
import { callDuration, duration, mcpName, open, tokens, verbOf } from "./verbs";
import { waitingCall } from "./wait";

/** The lines of an output that a row shows before it folds the rest. */
export const OUTPUT_LINES = 12;

// The control sequences of a terminal in a command output.
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(\u0007|\u001b\\)/gu;
export const plain = (text: string): string => text.replace(ANSI, "");

const string = (value: unknown): string => (typeof value === "string" ? value : "");

// The wrapper that Claude Code puts around the error text of a call for the model.
const WRAPPER = /^\s*<tool_use_error>([\s\S]*?)<\/tool_use_error>\s*$/u;
/** The text of the result of a call, without the wrapper <tool_use_error> of an error. */
export function resultText(tool: Tool): string {
  const text = string(tool.result?.text);
  return text.replace(WRAPPER, "$1");
}
const rowOf = (kind: string, attributes: Record<string, string | null> = {}, ...children: Array<Node | string | null>) =>
  el("div", { class: `row ${kind}`, "data-expose": "agent-gui.row", "data-kind": kind, ...attributes }, ...children);

/** A block that shows the first lines of a text and folds the rest. */
function output(text: string, kind = "output"): HTMLElement {
  const lines = plain(text).replace(/\n+$/u, "").split("\n");
  if (lines.length <= OUTPUT_LINES) return el("pre", { class: kind }, lines.join("\n"));
  return el("div", { class: kind },
    el("pre", {}, lines.slice(0, OUTPUT_LINES).join("\n")),
    el("details", {}, el("summary", {}, `${lines.length - OUTPUT_LINES}줄 더`), el("pre", {}, lines.slice(OUTPUT_LINES).join("\n"))));
}

/** A folded block with its summary. */
const fold = (summary: string, ...body: Array<Node | null>) => el("details", { class: "fold" }, el("summary", {}, summary), ...body);

function diff(hunks: DiffRow[][]): HTMLElement {
  const table = el("table", { class: "diff" });
  hunks.forEach((rows, at) => {
    if (at > 0) table.append(el("tr", { class: "hunk" }, el("td", { colspan: "3" }, "⋯")));
    for (const row of rows) {
      const mark = row.type === "add" ? "+" : row.type === "del" ? "−" : row.type === "note" ? "\\" : " ";
      table.append(el("tr", { class: row.type }, el("td", { class: "num" }, String(row.old ?? "")), el("td", { class: "num" }, String(row.new ?? "")), el("td", { class: "line" }, `${mark} ${row.text}`)));
    }
  });
  return table;
}

// The body of a call by its kind; null for a call whose line says all.
function callBody(tool: Tool, tools: Record<string, Tool>): HTMLElement | null {
  const input = tool.input ?? {};
  const result = tool.result ?? {};
  switch (tool.kind) {
    case "bash": {
      const body = el("div", { class: "bash" }, el("pre", { class: "command" }, `$ ${string(input.command)}`));
      const out = [string(result.stdout), string(result.stderr)].filter((part) => part !== "").join("\n");
      if (out !== "") body.append(output(out));
      return body;
    }
    case "edit": {
      const hunks = diffOf(tool);
      const path = string(result.path) || string(input.file_path);
      const body = el("div", { class: "file" }, el("div", { class: "path" }, path));
      if (hunks.length > 0) body.append(diff(hunks));
      return body;
    }
    case "read":
      return el("div", { class: "file" }, el("div", { class: "path" }, string(result.path) || string(input.file_path)));
    case "agent": {
      const progress = agentProgress(tool, tools);
      const facts = [progress.type, progress.background ? "백그라운드" : null, progress.calls > 0 ? `호출 ${progress.calls}회` : null, tokens(progress.tokens) === null ? null : `${tokens(progress.tokens)} 토큰`, duration(progress.durationMs), progress.model]
        .filter((fact): fact is string => fact !== null);
      const body = el("div", { class: "agent" }, el("div", { class: "facts" }, facts.join(" · ")));
      if (open(tool) && progress.last !== null) body.append(el("div", { class: "last" }, `⎿ ${verbOf(progress.last)}`));
      if (string(input.prompt) !== "") body.append(fold("지시", el("div", { class: "prompt" }, string(input.prompt))));
      if (tool.state === "done" && resultText(tool) !== "" && !progress.background) body.append(fold("결과", markdown(resultText(tool))));
      return body;
    }
    case "todo": {
      if (Array.isArray(input.todos)) {
        const list = el("ul", { class: "todos" });
        for (const todo of input.todos as Array<Record<string, unknown>>) {
          const status = string(todo.status);
          const mark = status === "completed" ? "☑" : status === "in_progress" ? "◐" : "☐";
          list.append(el("li", { class: `todo ${status}` }, `${mark} ${string(todo.content)}`));
        }
        return list;
      }
      const line = [string(input.subject), string(input.taskId) === "" ? "" : `#${string(input.taskId)}`, string(input.status)].filter(Boolean).join(" · ");
      return line === "" ? null : el("div", { class: "todo-call" }, line);
    }
    case "plan":
      return string(input.plan) === "" ? null : el("div", { class: "plan" }, markdown(string(input.plan)));
    case "question": {
      const body = el("div", { class: "question" });
      for (const question of (Array.isArray(input.questions) ? input.questions : []) as Array<Record<string, unknown>>) {
        const options = (Array.isArray(question.options) ? question.options : []) as Array<Record<string, unknown>>;
        body.append(el("div", { class: "ask" }, string(question.question)),
          el("ul", { class: "options" }, ...options.map((option) => el("li", {}, string(option.label), string(option.description) === "" ? null : el("span", { class: "hint" }, ` — ${string(option.description)}`)))));
      }
      if (tool.state === "done" && resultText(tool) !== "") body.append(el("div", { class: "answer" }, resultText(tool)));
      return body;
    }
    case "message": {
      const message = tool.message ?? {};
      return el("div", { class: "message out" }, el("div", { class: "to" }, `→ ${message.to ?? string(input.to)}${message.channel === "soksak" ? " (soksak)" : ""}`), el("div", { class: "text" }, string(message.text)));
    }
    case "mcp": {
      const name = mcpName(tool.name);
      const body = el("div", { class: "mcp" }, el("div", { class: "server" }, name === null ? tool.name : `${name.server} · ${name.tool}`));
      if (Object.keys(input).length > 0) body.append(fold("입력", el("pre", {}, JSON.stringify(input, null, 2))));
      if (tool.state === "done" && resultText(tool) !== "") body.append(fold("결과", output(resultText(tool))));
      return body;
    }
    case "search":
    case "web":
    case "skill":
    case "other": {
      const body = el("div", { class: tool.kind });
      if (tool.kind === "other") body.append(el("div", { class: "name" }, tool.name));
      if (tool.kind === "other" && Object.keys(input).length > 0) body.append(fold("입력", el("pre", {}, JSON.stringify(input, null, 2))));
      if (tool.state === "done" && resultText(tool) !== "") body.append(fold("결과", output(resultText(tool))));
      return body.childElementCount === 0 ? null : body;
    }
  }
  return null;
}

// The text that Claude Code gives the model for a call that the person refused at its permission question, and the words that the person
// added to the refusal.
const REFUSED = /^The user doesn't want to (proceed with this tool use|take this action)/u;
const REASON = /the user said:\s*([\s\S]*)$/u;

/**
 * The line of a denied call: a call that the person refused says so, with the words that the person added, and shows none of the text that
 * the agent gives the model; a call that a rule or a hook denied shows the reason of the denial.
 */
function refusal(tool: Tool): HTMLElement | null {
  const text = resultText(tool).trim();
  if (text === "" || REFUSED.test(text)) {
    const reason = REASON.exec(text)?.[1]?.trim() ?? "";
    return el("div", { class: "refusal" }, reason === "" ? "사람이 거절해 실행하지 않았다." : `사람이 거절해 실행하지 않았다: ${reason}`);
  }
  return output(text, "output error");
}

/**
 * The error text of a call that ended without its result: a failed or stopped call shows the text of its result, of every kind, after its
 * body, and a shell call that wrote an output shows that output instead; a denied call shows its refusal.
 */
function callError(tool: Tool): HTMLElement | null {
  if (tool.state === "denied") return refusal(tool);
  if (tool.state !== "failed" && tool.state !== "stopped") return null;
  const result = tool.result ?? {};
  if (tool.kind === "bash" && (string(result.stdout) !== "" || string(result.stderr) !== "")) return null;
  const text = resultText(tool).trim();
  return text === "" ? null : output(text, "output error");
}

/** The line of a call: its state mark, the verb and its short result and time. */
function callLine(tool: Tool): HTMLElement {
  const meta = [resultSummary(tool), callDuration(tool)].filter((part): part is string => part !== null && part !== "");
  return el("div", { class: "line" }, el("span", { class: `dot ${tool.state}` }, tool.state === "waiting" ? "?" : open(tool) ? "◌" : tool.state === "done" ? "●" : "✕"), el("span", { class: "verb" }, verbOf(tool)), meta.length === 0 ? null : el("span", { class: "meta" }, meta.join(" · ")));
}

const SYSTEM: Record<string, string> = {
  compact: "대화를 압축함", recap: "요약", "command-output": "명령 출력", error: "오류", "hook-error": "훅 오류", scheduled: "예약 실행",
  goal: "목표", "plan-mode": "계획 모드 시작", "plan-mode-exit": "계획 모드 종료", request: "앱 요청", delivery: "메시지 전달", notice: "알림",
};
const TASK: Record<string, string> = { completed: "완료", failed: "실패", stopped: "중단됨", running: "실행 중" };

function systemRow(item: Extract<Item, { kind: "system" }>): HTMLElement {
  const data = item.data ?? {};
  const text = item.text ?? "";
  switch (item.subtype) {
    case "task": {
      const state = string(data.state);
      return rowOf("task", { "data-state": state }, el("span", { class: "label" }, `백그라운드 작업 ${TASK[state] ?? state}`), text === "" ? null : el("span", { class: "text" }, ` · ${text}`));
    }
    case "compact": {
      const before = tokens(data.before as number);
      const after = tokens(data.after as number);
      return rowOf("system", { "data-subtype": "compact" }, `${SYSTEM.compact}${before !== null && after !== null ? ` · ${before} → ${after} 토큰` : ""}`);
    }
    case "command-output":
      return plain(text).trim() === "" ? rowOf("system", { "data-subtype": "command-output", hidden: "" }) : rowOf("system", { "data-subtype": "command-output" }, output(text));
    case "error":
    case "hook-error":
      return rowOf("error", { "data-subtype": item.subtype }, el("span", { class: "label" }, item.subtype === "hook-error" && typeof data.hook === "string" ? `${SYSTEM[item.subtype]} (${data.hook})` : SYSTEM[item.subtype]), text === "" ? null : output(text));
    case "goal":
      return rowOf("system", { "data-subtype": "goal" }, `${SYSTEM.goal}: ${text}${data.met === true ? " · 달성" : ""}`);
    case "delivery":
      return rowOf("system", { "data-subtype": "delivery" }, `${data.delivered === false ? "메시지 보류됨" : "메시지 전달됨"}${typeof data.to === "string" ? ` → ${data.to}` : ""}`);
    // An interrupt of the turn: the person interrupted it (reason interrupted), or the agent stopped it for the reason that it gives.
    case "interrupt": {
      const reason = string(data.reason);
      return rowOf("interrupt", { "data-subtype": "interrupt", "data-reason": reason }, el("span", { class: "label" }, "중단됨"), reason === "" ? null : ` · ${reason === "interrupted" ? "사람이 중단했다" : reason}`);
    }
    // A notice that the agent app showed only on its screen, such as the startup warning of a model; a count of warnings names the
    // warnings that the terminal tab lists.
    case "warning": {
      const count = typeof data.count === "number" ? data.count : null;
      return rowOf("warning", { "data-subtype": "warning" }, el("span", { class: "label" }, "⚠ 경고"),
        el("span", { class: "text" }, count === null ? plain(text) : `${count}개 · 내용은 터미널 탭에서 f2 로 본다`));
    }
    case "recap":
      return rowOf("system", { "data-subtype": "recap" }, el("span", { class: "label" }, `${SYSTEM.recap} `), markdown(text));
    default:
      return rowOf("system", { "data-subtype": item.subtype }, `${SYSTEM[item.subtype] ?? item.subtype}${text === "" ? "" : `: ${plain(text)}`}`);
  }
}

/** The element of a row. */
export function drawRow(row: Row, tools: Record<string, Tool>): HTMLElement {
  switch (row.type) {
    case "user": {
      const { item } = row;
      if (item.command === "!") return rowOf("user", { "data-command-kind": "shell" }, el("pre", { class: "shell" }, `! ${item.text}`));
      if (item.command !== null) {
        const [name, ...rest] = item.text.split(" ");
        return rowOf("user", { "data-command-kind": "slash" }, el("span", { class: "chip" }, name), rest.length === 0 ? null : el("span", { class: "args" }, ` ${rest.join(" ")}`));
      }
      return rowOf("user", {}, el("div", { class: "prompt" }, item.text), item.images > 0 ? el("span", { class: "images" }, `이미지 ${item.images}개`) : null);
    }
    case "text":
      return rowOf("text", {}, markdown(row.item.text));
    case "thinking": {
      const label = ["생각", duration(row.item.durationMs)].filter(Boolean).join(" · ");
      return rowOf("thinking", {}, fold(label, el("div", { class: "thought" }, row.item.text.trim() === "" ? "(내용 없음)" : row.item.text)));
    }
    case "tool": {
      const { tool } = row;
      return rowOf("tool", { "data-tool": tool.kind, "data-state": tool.state, "data-id": tool.id }, callLine(tool), callBody(tool, tools), callError(tool));
    }
    case "group": {
      const reads = row.tools.filter((tool) => tool.kind === "read").length;
      const searches = row.tools.length - reads;
      const label = [reads > 0 ? `파일 ${reads}개 읽음` : null, searches > 0 ? `검색 ${searches}회` : null].filter(Boolean).join(" · ");
      return rowOf("group", { "data-count": String(row.tools.length) }, fold(label, el("div", { class: "calls" }, ...row.tools.map((tool) => callLine(tool)))));
    }
    case "turn":
      return rowOf("turn", { "data-end": row.end }, [row.end === "interrupt" ? "턴 중단됨" : "턴 완료", duration(row.item.durationMs)].filter(Boolean).join(" · "));
    case "system":
      return systemRow(row.item);
    case "message": {
      const { item } = row;
      const who = item.name ?? item.from ?? "다른 세션";
      return rowOf("message", { "data-direction": item.direction, "data-channel": item.channel },
        el("div", { class: "from" }, `${item.direction === "in" ? "←" : "→"} ${who}${item.from !== null && item.name !== null ? ` (${item.from})` : ""}`),
        el("div", { class: "text" }, item.text),
        item.answers === null ? null : el("div", { class: "answers" }, `답할 메시지 ${item.answers}`));
    }
    case "missing":
      return rowOf("tool", { "data-state": "missing", "data-id": row.id }, el("div", { class: "line" }, "호출 정보 없음"));
  }
}

// The content of a row that decides whether its element is drawn again: the row with the calls that it shows.
function signature(row: Row, tools: Record<string, Tool>): string {
  if (row.type === "tool" && row.tool.kind === "agent") {
    const children = Object.values(tools).filter((tool) => tool.parent === row.tool.id).map((tool) => [tool.id, tool.state]);
    return JSON.stringify([row, children]);
  }
  return JSON.stringify(row);
}

export const CONVERSATION_CSS = `
.older { display: block; margin: 0 auto 8px; font: inherit; font-size: 12px; }
.row { margin: 6px 0; }
.row.user .prompt { background: color-mix(in srgb, currentColor 8%, transparent); border-radius: 6px; padding: 6px 10px; white-space: pre-wrap; }
.row.user .chip { font-family: ui-monospace, monospace; background: color-mix(in srgb, currentColor 12%, transparent); border-radius: 4px; padding: 0 6px; }
.row .images { font-size: 11px; opacity: .7; }
.row.thinking, .row.turn, .row.system, .row.task { font-size: 12px; opacity: .75; }
.row.turn { text-align: center; border-top: 1px dashed color-mix(in srgb, currentColor 20%, transparent); padding-top: 2px; }
.row.warning { font-size: 12px; color: #d68910; display: flex; gap: 8px; align-items: baseline; }
.row.warning .label { white-space: nowrap; flex: none; font-weight: 600; }
.row.error { color: #c0392b; display: flex; gap: 8px; align-items: baseline; }
.row.error .label { white-space: nowrap; flex: none; }
.row.error > pre, .row.error > .output { flex: 1 1 auto; min-width: 0; }
.row.interrupt { font-size: 12px; color: #c0392b; border-left: 2px solid currentColor; padding-left: 8px; }
.row.interrupt .label { font-weight: 600; }
.row.tool .line, .row.group .line { display: flex; gap: 6px; align-items: baseline; }
/* The verb takes the room that is left and breaks its words; the mark and the short result with the time stay on one line. */
.row .line .verb { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.row .line .dot, .row .line .meta { flex: none; white-space: nowrap; }
.row .dot.running { color: #d68910; }
.row .dot.waiting { color: #2e86de; }
.row .dot.done { color: #27ae60; }
.row .dot.failed, .row .dot.denied, .row .dot.stopped { color: #c0392b; }
.row .meta { opacity: .6; font-size: 12px; }
.row pre { margin: 4px 0; padding: 6px 8px; overflow-x: auto; font: 12px/1.4 ui-monospace, monospace; background: color-mix(in srgb, currentColor 6%, transparent); border-radius: 4px; white-space: pre-wrap; }
.row .output.error pre, .row pre.output.error { color: #c0392b; }
.row .refusal { font-size: 12px; color: #c0392b; margin: 2px 0; }
.row .path { font: 12px ui-monospace, monospace; opacity: .8; }
.row table.diff { border-collapse: collapse; font: 12px/1.4 ui-monospace, monospace; width: 100%; }
.row table.diff td.num { opacity: .5; text-align: right; padding: 0 4px; width: 3em; }
.row table.diff tr.add { background: color-mix(in srgb, #27ae60 18%, transparent); }
.row table.diff tr.del { background: color-mix(in srgb, #c0392b 18%, transparent); }
.row table.diff tr.note { opacity: .6; }
.row.message { border-left: 3px solid color-mix(in srgb, currentColor 30%, transparent); padding-left: 8px; }
.row .md p { margin: 4px 0; }
.row .md code { font-family: ui-monospace, monospace; background: color-mix(in srgb, currentColor 8%, transparent); border-radius: 3px; padding: 0 3px; }
.row .md table { border-collapse: collapse; }
.row .md td, .row .md th { border: 1px solid color-mix(in srgb, currentColor 20%, transparent); padding: 2px 6px; }
.row details > summary { cursor: pointer; }
`;

export interface Conversation {
  draw(view: SessionView): void;
  /** Scrolls to the end while the view follows it, such as after the page under the conversation changed its room. */
  follow(): void;
  /** Follows the end from now on, such as for the session of another terminal tab. */
  stick(): void;
  /** Shows the place of the scroll offset and stops following the end, as a scroll of the person does. */
  place(top: number): void;
  /** The number of row elements that the last draw built anew. */
  built(): number;
}

/** The conversation in the container: the button for the earlier items, then a row element for each row. */
export function createConversation(container: HTMLElement): Conversation {
  const drawn = new Map<string, { signature: string; element: HTMLElement }>();
  const older = control(el("button", { type: "button", class: "older" }), "agent-gui.older", "agent-gui.older");
  let built = 0;
  // Whether the view follows the end. Only a scroll decides it: a draw or a smaller room moves no scroll place, so the distance to the end
  // that they leave says nothing of the place that the person chose.
  let stuck = true;
  const distance = () => container.scrollHeight - container.scrollTop - container.clientHeight;
  const follow = () => {
    if (stuck) container.scrollTop = container.scrollHeight;
  };
  container.addEventListener("scroll", () => { stuck = distance() < 24; });
  if (typeof ResizeObserver === "function") new ResizeObserver(follow).observe(container);
  return {
    follow,
    stick() {
      stuck = true;
      follow();
    },
    place(top) {
      stuck = false;
      container.scrollTop = top;
    },
    draw(view) {
      // The call that waits for the answer of the person is drawn waiting, though the agents plugin gives it running.
      const waiting = waitingCall(view);
      const tools = waiting === null || waiting.state === "waiting" ? view.tools : { ...view.tools, [waiting.id]: { ...waiting, state: "waiting" as const } };
      const rows = buildRows(view.items, tools, view.start);
      const elements: HTMLElement[] = [];
      const keep = new Set<string>();
      built = 0;
      for (const row of rows) {
        const mark = signature(row, tools);
        let entry = drawn.get(row.key);
        if (entry === undefined || entry.signature !== mark) {
          entry = { signature: mark, element: drawRow(row, tools) };
          entry.element.dataset.key = row.key;
          drawn.set(row.key, entry);
          built += 1;
        }
        keep.add(row.key);
        elements.push(entry.element);
      }
      for (const key of [...drawn.keys()]) if (!keep.has(key)) drawn.delete(key);
      older.textContent = `이전 항목 ${Math.min(OLDER, view.start)}개 더 보기`;
      const children = view.start > 0 ? [older, ...elements] : elements;
      // The rows are moved only when their order differs, so a control that stays keeps its place.
      const current = [...container.children];
      if (current.length !== children.length || current.some((child, index) => child !== children[index])) container.replaceChildren(...children);
      follow();
    },
    built: () => built,
  };
}
