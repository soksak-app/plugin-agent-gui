// The line that names what a call does (docs/spec/gui.md#calls): the object of the call, then the Korean verb of its kind and state. The
// verb follows the kind, so every agent kind reads the same.
import type { Tool } from "./session";

const base = (path: unknown): string | null => (typeof path === "string" && path !== "" ? path.split("/").filter(Boolean).pop() ?? path : null);
/** The first line of a text, cut to max characters. */
export const short = (text: unknown, max = 60): string | null => {
  if (typeof text !== "string" || text.trim() === "") return null;
  const line = text.trim().split("\n")[0];
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

/** The server and the tool of an MCP call named mcp__<server>__<tool>. */
export function mcpName(name: string): { server: string; tool: string } | null {
  const parts = name.split("__");
  return parts.length >= 3 && parts[0] === "mcp" ? { server: parts[1], tool: parts.slice(2).join("__") } : null;
}

/** The object of a call: what the verb acts on. */
export function objectOf(tool: Tool): string | null {
  const input = tool.input ?? {};
  switch (tool.kind) {
    case "bash": return short(input.description) ?? short(input.command);
    case "read":
    case "edit": return base(input.file_path ?? input.notebook_path ?? input.path);
    case "search": return short(input.pattern ?? input.query);
    case "web": return short(input.url ?? input.query);
    case "agent": return short(input.description);
    case "mcp": {
      const name = mcpName(tool.name);
      return name === null ? null : `${name.server} · ${name.tool}`;
    }
    case "skill": return short(input.skill ?? input.name);
    case "message": return short(tool.message?.to ?? input.to);
    case "todo": return Array.isArray(input.todos) ? `할 일 ${input.todos.length}개` : short(input.subject);
    case "plan": return "플랜";
    case "question": return Array.isArray(input.questions) ? `질문 ${input.questions.length}개` : null;
    default: return null;
  }
}

const RUNNING: Record<string, string> = {
  bash: "명령 실행 중", read: "읽는 중", edit: "편집 중", search: "검색 중", web: "웹 확인 중", mcp: "도구 사용 중",
  agent: "서브에이전트 실행 중", todo: "할 일 정리 중", plan: "계획 제안 중", question: "질문 중", message: "메시지 보내는 중",
  skill: "스킬 사용 중", other: "도구 사용 중",
};
const DONE: Record<string, string> = {
  bash: "명령 실행함", read: "읽음", edit: "편집함", search: "검색함", web: "웹 확인함", mcp: "MCP 호출함",
  agent: "서브에이전트 실행함", todo: "할 일 정리함", plan: "계획 제안함", question: "질문함", message: "메시지 보냄",
  skill: "스킬 사용함", other: "도구 사용함",
};
// A call that waits for the answer of the person: a question or a plan waits for its answer, another call for the permission to run.
const WAITING: Record<string, string> = { question: "응답 대기 중", plan: "응답 대기 중" };
// A call that the person refused did not run.
const NOT_RUN: Record<string, string> = {
  bash: "명령 실행 안 함", read: "읽지 않음", edit: "편집하지 않음", search: "검색하지 않음", web: "웹 확인 안 함", mcp: "도구 사용 안 함",
  agent: "서브에이전트 실행 안 함", todo: "할 일 정리 안 함", plan: "계획 제안 안 함", question: "질문 안 함", message: "메시지 안 보냄",
  skill: "스킬 사용 안 함", other: "도구 사용 안 함",
};
const ENDED: Record<string, string> = { failed: "실패", stopped: "중단됨", denied: "거절됨" };

/** Whether the call still runs. */
export const open = (tool: Tool): boolean => tool.state === "running" || tool.state === "waiting";

// The text that Claude Code gives the model for a call that the person refused at its permission question, and the words that the person
// added to the refusal. Such a call did not run, whatever state the reader gave it.
export const REFUSED = /^\s*(<tool_use_error>)?The user doesn't want to (proceed with this tool use|take this action)/u;
export const REASON = /the user said:\s*([\s\S]*?)(\n\s*\nNote: The user's next message[\s\S]*)?(<\/tool_use_error>)?\s*$/u;

/** The state of a call as the person saw it: a call whose result is the refusal of the person is denied. */
export function stateOf(tool: Tool): Tool["state"] {
  const text = typeof tool.result?.text === "string" ? tool.result.text : "";
  return (tool.state === "failed" || tool.state === "denied") && REFUSED.test(text) ? "denied" : tool.state;
}

/** The verb of a call without its object: the verb of its kind and state, such as 명령 실행 중, 읽음 · 실패 or 실행 안 함 · 거절됨. */
export function verbAlone(tool: Tool): string {
  const state = stateOf(tool);
  if (state === "waiting") return WAITING[tool.kind] ?? "허락 대기 중";
  if (open(tool)) return RUNNING[tool.kind] ?? RUNNING.other;
  if (state === "denied") return `실행 안 함 · ${ENDED.denied}`;
  return ENDED[state] !== undefined ? `${DONE[tool.kind] ?? DONE.other} · ${ENDED[state]}` : DONE[tool.kind] ?? DONE.other;
}

/** The line of a call: its object, then the verb of its state. */
export function verbOf(tool: Tool): string {
  const object = objectOf(tool);
  const verb = tool.state === "waiting" ? WAITING[tool.kind] ?? "허락 대기 중" : open(tool) ? RUNNING[tool.kind] ?? RUNNING.other
    : tool.state === "denied" ? `${NOT_RUN[tool.kind] ?? NOT_RUN.other} · ${ENDED.denied}` : ENDED[tool.state] !== undefined ? `${DONE[tool.kind] ?? DONE.other} · ${ENDED[tool.state]}` : DONE[tool.kind] ?? DONE.other;
  return object === null ? verb : `${object} ${verb}`;
}

/** A duration in milliseconds as Korean seconds or minutes. */
export function duration(ms: number | null | undefined): string | null {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return null;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}초`;
  const minutes = Math.floor(ms / 60000);
  return `${minutes}분 ${Math.round((ms % 60000) / 1000)}초`;
}

/** The time from the start to the end of a call, or null. */
export function callDuration(tool: Tool): string | null {
  if (tool.start === null || tool.end === null) return null;
  return duration(Date.parse(tool.end) - Date.parse(tool.start));
}

/** A token count as a short text: 980, 12.3k, 1.2M. */
export function tokens(count: number | null | undefined): string | null {
  if (typeof count !== "number" || !Number.isFinite(count)) return null;
  if (count < 1000) return String(count);
  if (count < 1000000) return `${(count / 1000).toFixed(1)}k`;
  return `${(count / 1000000).toFixed(1)}M`;
}

// The name of the kind of a call, which the Badge of its line shows.
const KINDS: Record<string, string> = {
  bash: "셸 명령", read: "읽기", edit: "편집", search: "검색", web: "웹", mcp: "MCP", agent: "서브에이전트", todo: "할 일", plan: "플랜",
  question: "질문", message: "메시지", skill: "스킬",
};
/** The name of the kind of a call; a tool of no known kind is named by its name. */
export const kindName = (tool: Tool): string => KINDS[tool.kind] ?? tool.name;

// The badge of the state of a call: its words and its tone.
const STATES: Record<Tool["state"], { text: string; tone: "ok" | "warn" | "err" | "acc" | "neutral" }> = {
  running: { text: "실행 중", tone: "acc" }, waiting: { text: "응답 대기", tone: "warn" }, done: { text: "완료", tone: "ok" },
  failed: { text: "실패", tone: "err" }, denied: { text: "거절됨", tone: "neutral" }, stopped: { text: "중단됨", tone: "warn" },
};
/** The badge of the state of a call as the person saw it (stateOf). */
export const stateMark = (tool: Tool) => STATES[stateOf(tool)] ?? { text: stateOf(tool), tone: "neutral" as const };
