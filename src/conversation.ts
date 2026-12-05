// The conversation of the GUI (docs/spec/gui.md#conversation). It turns the rows of src/rows.ts into the components of src/components.ts,
// one element for each row with the element name agent-gui.row and data-kind, and keeps the element of a row whose content did not change, so
// a redraw of a long session touches only the rows that changed. The view follows the end while the person keeps it there: a scroll of the
// person decides it, and a draw or a change of the room of the conversation keeps the end in view. This module creates no element.
import type { Components, FoldState, Mark, Target } from "./components";
import type { SessionView } from "./follow";
import { OLDER } from "./follow";
import { buildRows, type Row } from "./rows";
import type { Item, Tool } from "./session";
import { agentProgress } from "./subagents";
import { diffCounts, diffOf, resultSummary } from "./summaries";
import { callDuration, duration, kindName, mcpName, objectOf, open, REASON, REFUSED, stateMark, stateOf, tokens, verbOf } from "./verbs";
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
  return string(tool.result?.text).replace(WRAPPER, "$1");
}

/** The fold state of the folds of the conversation: the key of each fold and whether it is folded, with the state of a fold not yet set. */
export type Folds = (key: string, folded: boolean) => FoldState;

/** The warnings of a warning count: not read, read, or refused with the reason for the person. */
export type WarningsState = { phase: "idle" } | { phase: "open"; warnings: Array<{ category: string; text: string }> } | { phase: "failed"; reason: string };

/** What the rows read from the page besides the session: the fold state, the prompts typed in the terminal and the warnings read. */
export interface RowContext {
  fold: Folds;
  terminal: Set<string>;
  warnings: (index: number) => WarningsState;
}

/** The text under a denied call: the refusal of the person with the words that the person added, or the reason of a rule or a hook. */
function refusalText(tool: Tool): string {
  const text = string(tool.result?.text).trim();
  if (text === "" || REFUSED.test(text)) {
    const reason = REASON.exec(text)?.[1]?.trim() ?? "";
    return reason === "" ? "사람이 거절해 실행하지 않았다." : `사람이 거절해 실행하지 않았다: ${reason}`;
  }
  return resultText(tool).trim();
}

/** The target of the line of a call: the path of a read or a write, else its object. */
function targetOf(tool: Tool): Target {
  const input = tool.input ?? {};
  if (tool.kind === "read" || tool.kind === "edit") {
    const path = string(tool.result?.path) || string(input.file_path ?? input.notebook_path ?? input.path);
    if (path !== "") return { kind: "path", text: path };
  }
  const object = objectOf(tool);
  return object === null ? null : { kind: "caption", text: object };
}

/** The line of a call. */
function callLine(c: Components, tool: Tool): HTMLElement {
  const state = stateOf(tool);
  const diff = tool.kind === "edit" && state === "done" ? diffCounts(diffOf(tool)) : null;
  const result = diff !== null && diff.added + diff.removed > 0 ? `+${diff.added} −${diff.removed}` : resultSummary(tool);
  return c.CallLine({ kind: kindName(tool), target: targetOf(tool), state: stateMark(tool), result: result === "" ? null : result, time: callDuration(tool) });
}

// The bodies of a call by its kind; none for a call whose line says all.
function callBodies(c: Components, tool: Tool, tools: Record<string, Tool>, key: string, x: RowContext): Array<HTMLElement | null> {
  const input = tool.input ?? {};
  const result = tool.result ?? {};
  const done = tool.state === "done";
  const fold = (part: string) => x.fold(`${key}:${part}`, true);
  switch (tool.kind) {
    case "bash": {
      const output = plain([string(result.stdout), string(result.stderr)].filter((part) => part !== "").join("\n"));
      return [c.CommandBlock(string(input.command)), output === "" ? null : c.OutputBlock(output, OUTPUT_LINES, fold("output"))];
    }
    case "edit": {
      const hunks = diffOf(tool);
      return hunks.length === 0 ? [] : [c.DiffBlock(string(result.path) || string(input.file_path), hunks)];
    }
    case "read":
      return [];
    case "agent": {
      const progress = agentProgress(tool, tools);
      const facts = [progress.type, progress.background ? "백그라운드" : null, progress.calls > 0 ? `호출 ${progress.calls}회` : null, tokens(progress.tokens) === null ? null : `${tokens(progress.tokens)} 토큰`, duration(progress.durationMs), progress.model]
        .filter((fact): fact is string => fact !== null);
      return [
        facts.length === 0 ? null : c.SubCaption(facts.join(" · "), "facts"),
        open(tool) && progress.last !== null ? c.SubCaption(`⎿ ${verbOf(progress.last)}`, "last") : null,
        string(input.prompt) === "" ? null : c.FoldBody(fold("prompt"), "지시", string(input.prompt), "text"),
        done && resultText(tool) !== "" && !progress.background ? c.FoldBody(fold("result"), "결과", resultText(tool), "markdown") : null,
      ];
    }
    case "todo":
      if (Array.isArray(input.todos)) return [c.TodoList((input.todos as Array<Record<string, unknown>>).map((todo) => ({ status: string(todo.status), content: string(todo.content) })))];
      {
        const line = [string(input.subject), string(input.taskId) === "" ? "" : `#${string(input.taskId)}`, string(input.status)].filter(Boolean).join(" · ");
        return line === "" ? [] : [c.SubCaption(line, "todo-call")];
      }
    case "plan":
      return string(input.plan) === "" ? [] : [c.SubMarkdown(string(input.plan), "plan")];
    case "question": {
      const questions = ((Array.isArray(input.questions) ? input.questions : []) as Array<Record<string, unknown>>).map((question) => ({
        header: string(question.header), question: string(question.question),
        options: ((Array.isArray(question.options) ? question.options : []) as Array<Record<string, unknown>>).map((option) => ({ label: string(option.label), description: string(option.description) })),
      }));
      return [c.QuestionList(questions, done && resultText(tool) !== "" ? resultText(tool) : null)];
    }
    case "message": {
      const message = tool.message ?? {};
      return [c.SentMessage(`${message.to ?? string(input.to)}${message.channel === "soksak" ? " (soksak)" : ""}`, string(message.text))];
    }
    case "mcp":
      return [
        Object.keys(input).length === 0 ? null : c.FoldBody(fold("input"), "입력", JSON.stringify(input, null, 2), "mono"),
        done && resultText(tool) !== "" ? c.FoldBody(fold("result"), "결과", plain(resultText(tool)), "mono") : null,
      ];
    default:
      return [
        tool.kind === "other" && Object.keys(input).length > 0 ? c.FoldBody(fold("input"), "입력", JSON.stringify(input, null, 2), "mono") : null,
        done && resultText(tool) !== "" ? c.FoldBody(fold("result"), "결과", plain(resultText(tool)), "mono") : null,
      ];
  }
}

/** The error under a call that ended without its result: the refusal of a denied call, the error text of a failed or stopped call. */
function callError(c: Components, tool: Tool): HTMLElement | null {
  const state = stateOf(tool);
  if (state === "denied") {
    const text = refusalText(tool);
    return REFUSED.test(string(tool.result?.text).trim()) || string(tool.result?.text).trim() === "" ? c.SubCaption(text, "refusal") : c.SubError(text);
  }
  if (state !== "failed" && state !== "stopped") return null;
  const result = tool.result ?? {};
  if (tool.kind === "bash" && (string(result.stdout) !== "" || string(result.stderr) !== "")) return null;
  const text = resultText(tool).trim();
  return text === "" ? null : c.SubError(text);
}

const TASK: Record<string, Mark> = {
  completed: { text: "백그라운드 작업 완료", tone: "ok" }, failed: { text: "백그라운드 작업 실패", tone: "err" },
  stopped: { text: "백그라운드 작업 중단됨", tone: "warn" }, running: { text: "백그라운드 작업 실행 중", tone: "acc" },
};
const muted = (text: string): Mark => ({ text, tone: "neutral" });

function systemRow(c: Components, item: Extract<Item, { kind: "system" }>, index: number, x: RowContext): HTMLElement {
  const data = item.data ?? {};
  const text = item.text ?? "";
  const attributes = { "data-subtype": item.subtype };
  switch (item.subtype) {
    case "task": {
      const state = string(data.state);
      return c.SystemRow("task", { "data-state": state }, TASK[state] ?? muted(`백그라운드 작업 ${state}`), { text });
    }
    case "compact": {
      const before = tokens(data.before as number);
      const after = tokens(data.after as number);
      return c.SystemRow("system", attributes, muted("대화를 압축함"), before !== null && after !== null ? { text: `${before} → ${after} 토큰` } : null);
    }
    case "command-output": {
      const output = plain(text).replace(/\n+$/u, "");
      const row = c.SystemRow("system", attributes, muted("명령 출력"), output.trim() === "" ? null : { code: output });
      row.hidden = output.trim() === "";
      return row;
    }
    case "error":
      return c.SystemRow("error", attributes, { text: typeof data.status === "number" ? `오류 · ${data.status}` : "오류", tone: "err" }, { text: plain(text) });
    case "hook-error":
      return c.SystemRow("error", attributes, { text: typeof data.hook === "string" ? `훅 오류 · ${data.hook}` : "훅 오류", tone: "err" }, { text: plain(text) });
    case "goal":
      return c.SystemRow("system", attributes, data.met === true ? { text: "목표 달성", tone: "ok" } : muted("목표"), { text });
    case "delivery":
      return c.SystemRow("system", attributes, muted(data.delivered === false ? "메시지 보류됨" : "메시지 전달됨"), typeof data.to === "string" ? { text: `→ ${data.to}` } : null);
    // An interrupt of the turn: the person interrupted it (reason interrupted), or the agent stopped it for the reason that it gives.
    case "interrupt": {
      const reason = string(data.reason);
      return c.SystemRow("interrupt", { ...attributes, "data-reason": reason }, { text: "중단됨", tone: "warn" }, reason === "" ? null : { text: reason === "interrupted" ? "사람이 중단했다" : reason });
    }
    case "warning":
      return c.WarningRow(index, plain(text), typeof data.count === "number" ? data.count : null, x.warnings(index));
    case "recap":
      return c.SystemRow("system", attributes, muted("요약"), { markdown: text });
    case "scheduled":
      return c.SystemRow("system", attributes, muted("예약 실행"), { text: plain(text) });
    case "plan-mode":
      return c.SystemRow("system", attributes, muted("계획 모드 시작"), null);
    case "plan-mode-exit":
      return c.SystemRow("system", attributes, muted("계획 모드 종료"), null);
    case "request":
      return c.SystemRow("system", attributes, muted("앱 요청"), { text: plain(text) });
    case "notice":
      return c.SystemRow("system", attributes, muted("알림"), { text: plain(text) });
    default:
      return c.SystemRow("system", attributes, muted(item.subtype), { text: plain(text) });
  }
}

// The source of a run of notices, such as the hook that wrote them, and the line of each without the source and its bracket.
function noticeParts(items: Array<Extract<Item, { kind: "system" }>>): { source: string; lines: string[] } {
  const texts = items.map((item) => plain(item.text ?? ""));
  const source = /^([^:\n]{1,60}):\s/u.exec(texts[0] ?? "")?.[1] ?? "";
  const same = source !== "" && texts.every((text) => text.startsWith(`${source}: `));
  return { source: same ? source : "", lines: texts.map((text) => (same ? text.slice(source.length + 2) : text).replace(/^\[[^\]]+\]\s*/u, "")) };
}

/** The element of a row. */
export function drawRow(c: Components, row: Row, tools: Record<string, Tool>, x: RowContext): HTMLElement {
  switch (row.type) {
    case "user":
      return c.PromptBubble({ text: row.item.text, command: row.item.command, images: row.item.images, terminal: x.terminal.has(row.item.id) });
    case "text":
      return c.AnswerBubble(row.item.text);
    case "thinking":
      return c.ThinkingFold(x.fold(`${row.key}:thinking`, true), ["생각", duration(row.item.durationMs)].filter(Boolean).join(" · "), row.item.text);
    case "tool": {
      const { tool } = row;
      return c.CallRow({ "data-tool": tool.kind, "data-state": stateOf(tool), "data-id": tool.id }, callLine(c, tool), ...callBodies(c, tool, tools, row.key, x), callError(c, tool));
    }
    case "group": {
      const reads = row.tools.filter((tool) => tool.kind === "read").length;
      const searches = row.tools.length - reads;
      const label = [reads > 0 ? `파일 ${reads}개 읽음` : null, searches > 0 ? `검색 ${searches}회` : null].filter(Boolean).join(" · ");
      return c.GroupFold(x.fold(`${row.key}:group`, true), label, row.tools.map((tool) => callLine(c, tool)), row.tools.length);
    }
    case "turn": {
      const text = row.end === "refused" ? "턴 끝남 · 요청 거절" : [row.end === "interrupt" ? "턴 중단됨" : "턴 완료", duration(row.item.durationMs)].filter(Boolean).join(" · ");
      return c.TurnRule(row.end, text);
    }
    case "system":
      return systemRow(c, row.item, Number(row.key.slice(2)), x);
    case "notices": {
      const { source, lines } = noticeParts(row.items);
      return c.NoticeGroup(x.fold(`${row.key}:notices`, true), [`훅 알림 ${row.items.length}`, source].filter(Boolean).join(" · "), lines);
    }
    case "message": {
      const { item } = row;
      const who = item.name ?? item.from ?? "다른 세션";
      return c.MessageRow({ "data-direction": item.direction, "data-channel": item.channel }, `${item.direction === "in" ? "←" : "→"} ${who}${item.from !== null && item.name !== null ? ` (${item.from})` : ""}`,
        item.text, item.answers === null ? null : `답할 메시지 ${item.answers}`);
    }
    case "missing":
      return c.MissingCall(row.id);
  }
}

// The content of a row that decides whether its element is drawn again: the row with the calls that it shows, the fold state of its folds,
// the mark of a prompt typed in the terminal and the warnings read for it.
function signature(row: Row, tools: Record<string, Tool>, x: RowContext, folds: string): string {
  const children = row.type === "tool" && row.tool.kind === "agent" ? Object.values(tools).filter((tool) => tool.parent === row.tool.id).map((tool) => [tool.id, tool.state]) : null;
  const terminal = row.type === "user" ? x.terminal.has(row.item.id) : null;
  const warnings = row.type === "system" && row.item.subtype === "warning" ? x.warnings(Number(row.key.slice(2))) : null;
  return JSON.stringify([row, children, terminal, warnings, folds]);
}

export interface Conversation {
  /** Draws the rows of the view, then the nodes of the tail, such as the card of a wait, at the end of the column. */
  draw(view: SessionView, tail?: Array<HTMLElement | null>): void;
  /** Scrolls to the end while the view follows it, such as after the page under the conversation changed its room. */
  follow(): void;
  /** Follows the end from now on, such as for the session of another terminal tab. */
  stick(): void;
  /** Shows the place of the scroll offset and stops following the end, as a scroll of the person does. */
  place(top: number): void;
  /** The number of row elements that the last draw built anew. */
  built(): number;
}

/**
 * The conversation in the scroller: its column holds the button for the earlier items, then a row element for each row and the tail. The
 * fold state, the terminal prompts and the warnings come from the page.
 */
export function createConversation(c: Components, scroller: HTMLElement, column: HTMLElement, x: RowContext & { folds: () => Map<string, boolean> }): Conversation {
  const drawn = new Map<string, { signature: string; element: HTMLElement }>();
  let older: { label: string; element: HTMLElement } | null = null;
  let built = 0;
  // Whether the view follows the end. Only a scroll decides it: a draw or a smaller room moves no scroll place, so the distance to the end
  // that they leave says nothing of the place that the person chose.
  let stuck = true;
  const distance = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  const follow = () => {
    if (stuck) scroller.scrollTop = scroller.scrollHeight;
  };
  scroller.addEventListener("scroll", () => { stuck = distance() < 24; });
  if (typeof ResizeObserver === "function") new ResizeObserver(follow).observe(scroller);
  return {
    follow,
    stick() {
      stuck = true;
      follow();
    },
    place(top) {
      stuck = false;
      scroller.scrollTop = top;
    },
    draw(view, tail = []) {
      // The call that waits for the answer of the person is drawn waiting, though the agents plugin gives it running.
      const waiting = waitingCall(view);
      const tools = waiting === null || waiting.state === "waiting" ? view.tools : { ...view.tools, [waiting.id]: { ...waiting, state: "waiting" as const } };
      const rows = buildRows(view.items, tools, view.start);
      const folds = x.folds();
      const elements: HTMLElement[] = [];
      const keep = new Set<string>();
      built = 0;
      for (const row of rows) {
        const own = JSON.stringify([...folds].filter(([key]) => key.startsWith(`${row.key}:`)));
        const mark = signature(row, tools, x, own);
        let entry = drawn.get(row.key);
        if (entry === undefined || entry.signature !== mark) {
          entry = { signature: mark, element: drawRow(c, row, tools, x) };
          entry.element.dataset.key = row.key;
          drawn.set(row.key, entry);
          built += 1;
        }
        keep.add(row.key);
        elements.push(entry.element);
      }
      for (const key of [...drawn.keys()]) if (!keep.has(key)) drawn.delete(key);
      const label = `이전 항목 ${Math.min(OLDER, view.start)}개 더 보기`;
      if (view.start > 0 && older?.label !== label) older = { label, element: c.Older(label) };
      const children = [...(view.start > 0 && older !== null ? [older.element] : []), ...elements, ...tail.filter((node): node is HTMLElement => node !== null)];
      // The rows are moved only when their order differs, so a control that stays keeps its place.
      const current = [...column.children];
      if (current.length !== children.length || current.some((child, index) => child !== children[index])) column.replaceChildren(...children);
      follow();
    },
    built: () => built,
  };
}
