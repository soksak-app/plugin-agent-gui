// The wait of the program of the terminal tab (docs/spec/gui.md#wait): which call waits, its kind, and what its card (WaitCard of
// src/components.ts) shows from the call, the meta value wait that the agents plugin reads from the screen and the choices of
// agents.session.choices. A wait without choices or a field, such as a sign-in or a form of an MCP server, gets the button to the terminal.
import type { WaitCardView } from "./components";
import type { SessionView } from "./follow";
import { forPerson } from "./person";
import type { RelayedWait, Tool } from "./session";

export type WaitKind = "permission" | "question" | "plan" | "other";

export interface Choice {
  index: number;
  text: string;
  current: boolean;
}

export interface Wait {
  kind: WaitKind;
  /** The call that waits, or null for a wait that no loaded call names. */
  tool: Tool | null;
  /** What the relay of the agents plugin names of the wait, or null without the relay. */
  relayed: RelayedWait | null;
}

/**
 * The call that waits for the answer of the person: while the program of the tab is blocked, the last loaded call that is still open. The
 * agents plugin gives such a call running, because the session file holds no wait; the program state of the tab says that it waits.
 */
export function waitingCall(view: SessionView): Tool | null {
  if (!view.paired || view.program?.state !== "blocked") return null;
  let tool: Tool | null = null;
  for (const item of view.items) {
    if (item?.kind !== "tool") continue;
    const call = view.tools[item.id];
    if (call?.state === "waiting" || call?.state === "running") tool = call;
  }
  return tool;
}

/** The wait of the view: null while the program is not blocked; else the call that waits, by its kind. */
// The hints of a box that tell keys and selections of the terminal, which are false in the GUI, as the card copies an address itself: a key
// in parentheses, such as `(c to copy)`, and a row about the selection of the terminal, such as `Hold Option while selecting to use your
// terminal's native copy`.
const KEY_HINT = /\s*\((?:press\s+)?[^\s()]{1,12} to [a-z]+(?: [a-z]+)?\)/gu;
const TERMINAL_HINT = /\bwhile selecting\b|\bterminal's native\b/iu;

export function waitOf(view: SessionView): Wait | null {
  if (!view.paired) return null;
  const relayed = view.meta?.wait ?? null;
  // A box that the agents plugin reads as a form, an MCP menu or an MCP sign-in is that box, also while the call that asks it still waits,
  // and also while the program state stays idle, as claude keeps it under the menus of /mcp.
  const box = relayed !== null && ((relayed.choices?.length ?? 0) > 0 || relayed.input?.kind === "text" || relayed.input?.kind === "form");
  if (relayed !== null && box && (relayed.kind === "elicitation" || relayed.kind === "mcp" || relayed.input?.kind === "form")) return { kind: "other", tool: null, relayed };
  if (view.program?.state !== "blocked") return null;
  const tool = waitingCall(view);
  if (tool !== null) return { kind: tool.kind === "question" ? "question" : tool.kind === "plan" ? "plan" : "permission", tool, relayed };
  // A wait that no loaded call names takes its kind from the relay, which names the call of a permission request before its record.
  return { kind: relayed?.kind === "permission" ? "permission" : "other", tool: null, relayed };
}

// The kind of a permission request by the kind of its call, as the screen of the agent names it.
const REQUESTS: Record<string, string> = { bash: "셸 명령", read: "파일 읽기", edit: "파일 편집", search: "검색", web: "웹 요청", mcp: "MCP 도구", skill: "스킬", agent: "서브에이전트" };
// The kind of a permission request by the tool that the relay names.
const RELAYED: Record<string, string> = { Bash: "bash", Read: "read", Edit: "edit", MultiEdit: "edit", Write: "edit", NotebookEdit: "edit", Grep: "search", Glob: "search", WebFetch: "web", WebSearch: "web", Skill: "skill", Agent: "agent", Task: "agent" };

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value : null);

/** The parts of a permission request: the kind of the request, the description of the call, what it acts on and the question. */
export function requestOf(wait: Wait): { request: string; description: string | null; subject: string | null; question: string } {
  const tool = wait.tool;
  const name = tool?.name ?? wait.relayed?.tool ?? null;
  const kind = tool?.kind ?? (name === null ? null : RELAYED[name] ?? (name.startsWith("mcp__") ? "mcp" : null));
  const input = tool?.input ?? {};
  const server = kind === "mcp" && name !== null ? name.split("__").slice(1).join(" · ") : null;
  const request = kind === "mcp" ? `MCP 도구${server ? ` · ${server}` : ""}` : (kind === null ? null : REQUESTS[kind]) ?? name ?? "권한";
  const subject = tool === null ? text(wait.relayed?.message)
    : kind === "bash" ? text(input.command)
    : kind === "read" || kind === "edit" ? text(input.file_path ?? input.notebook_path ?? input.path)
    : kind === "web" ? text(input.url ?? input.query)
    : kind === "search" ? text(input.pattern ?? input.query)
    : kind === "skill" ? text(input.skill ?? input.name)
    : text(wait.relayed?.message);
  const question = name === "Write" ? "이 파일을 쓸까요?" : kind === "edit" ? "이 편집을 할까요?" : "진행할까요?";
  return { request, description: text(input.description), subject, question };
}

const TITLES: Record<WaitKind, string> = { permission: "권한 요청", question: "질문", plan: "플랜 승인", other: "응답 필요" };

/** The words of the button of an action of the keys row: 취소 (Esc) or 건너뛰기 (Esc) for cancel, else the label that the screen gives. */
function actionLabel(action: { action: string; key: string; label: string }): string {
  if (action.action === "cancel") return /skip/iu.test(action.label) ? "건너뛰기 (Esc)" : "취소 (Esc)";
  return action.label === "" ? action.key : action.label.includes(action.key) ? action.label : `${action.label} (${action.key})`;
}

/**
 * What the card of the wait shows. choices are the choices of agents.session.choices, null while it did not answer; the choices that the
 * meta values read from the screen come first. refused is the person-facing line of a refused read of the choices, answer of a refused
 * answer.
 */
export function waitView(wait: Wait, choices: Choice[] | null, refused: string | null, answer: string | null, values: ReadonlyMap<string, string | boolean> = new Map()): WaitCardView {
  const screen = wait.relayed;
  const input = wait.tool?.input ?? {};
  const form = screen?.form ?? null;
  const read = (screen?.choices?.length ?? 0) > 0 ? screen!.choices! : choices ?? [];
  const keys = screen?.actions ?? [];
  const actions = keys.filter((action) => action.action !== "choose" && action.action !== "amend").map((action) => ({ ...action, label: actionLabel(action) }));
  const typed = screen?.input?.kind === "text" ? screen.input : null;
  // A form answers its fields, also the field of codex whose options are choices of the screen; another box answers its choices, a choice
  // that takes a text (amend) with the field of its text, which Tab opened when the screen shows the field of that choice.
  const shown: WaitCardView["choices"] = form !== null ? [] : read.map((choice) => ({
    index: choice.index, text: choice.text, current: choice.current,
    amend: (choice as { amend?: boolean }).amend === true
      ? { placeholder: typed?.index === choice.index ? typed.placeholder ?? "덧붙여 답할 말" : "덧붙여 답할 말 · Enter 로 이 선택지와 함께 보낸다", text: typed?.index === choice.index ? typed.text : "" }
      : null,
  }));
  const fieldOfChoice = typed !== null && typed.index !== null && shown.some((choice) => choice.index === typed.index && choice.amend !== null);
  const field: WaitCardView["field"] = typed !== null && !fieldOfChoice
    ? { action: "text", index: typed.index ?? null, label: "답", placeholder: typed.placeholder ?? "답 입력 · Enter 로 보내기", text: typed.text ?? "" }
    : null;
  const formView: WaitCardView["form"] = form === null ? null : {
    fields: form.fields.map((entry) => ({
      label: entry.label, required: entry.required === true, kind: entry.kind, description: entry.description,
      options: entry.options === null ? null : entry.options.map((option) => option.text),
      value: values.has(entry.label) ? values.get(entry.label)! : entry.kind === "toggle" ? entry.value === "Yes" : entry.value,
    })),
    place: form.position === null ? null : `필드 ${form.position.field}/${form.position.total}${form.position.unanswered > 0 ? ` · 답하지 않은 필수 ${form.position.unanswered}` : ""}`,
  };
  const links = screen?.links ?? [];
  const note = answer ?? (refused !== null ? `선택지를 읽지 못했다: ${forPerson(refused)}` : wait.kind !== "other" && choices !== null && shown.length === 0 && field === null && formView === null ? "화면에 선택지가 없다." : null);
  const answerable = shown.length > 0 || field !== null || formView !== null;
  const base = { kind: wait.kind as string, choices: shown, field, links, form: formView, actions, note, terminal: !answerable, plan: null, description: null, subject: null, request: null };
  if (wait.kind === "permission") {
    const { request, description, subject, question } = requestOf(wait);
    return { ...base, title: TITLES.permission, request, description, subject, question: text(screen?.question) ?? question };
  }
  if (wait.kind === "question") {
    const questions = (Array.isArray(input.questions) ? input.questions : []).map((entry: any) => [String(entry?.header ?? ""), String(entry?.question ?? "")].filter(Boolean).join(" · "));
    return { ...base, title: TITLES.question, question: questions.join("\n") || text(screen?.question) };
  }
  if (wait.kind === "plan") return { ...base, title: TITLES.plan, plan: typeof input.plan === "string" ? input.plan : null, question: text(screen?.question) };
  // A wait that no call names, such as a question of the agent app at its start, a form or the sign-in of an MCP server: the title and the
  // rows of the box of its screen, without the rows that the card draws apart: its question, its choices, its keys, its addresses and the
  // rows of its form.
  // The screen pads the columns of a row, such as `✔ easel              1 tool`, which the agents plugin reads as `✔ easel 1 tool`.
  const plain = (line: string) => line.trim().replace(/\s+/gu, " ");
  const drawn = new Set([screen?.title ?? "", screen?.question ?? "", ...read.map((choice) => choice.text)].map(plain));
  const labels = keys.map((action) => action.label).filter((label) => label !== "");
  const joined = links.join(" ");
  // A row of buttons, such as `❯ Accept    Decline`, is its choices.
  const buttons = (line: string) => { const words = line.replace(/^[›❯>]\s*/u, "").split(/\s{2,}/u); return words.length > 1 && words.every((word) => drawn.has(plain(word))); };
  const rows = formView !== null ? [] : (screen?.lines ?? []).map((line) => line.trim().replace(KEY_HINT, "").trim()).filter((line) => !TERMINAL_HINT.test(line)).filter((line) => line !== "" && line !== ">" && !drawn.has(plain(line.replace(/^[›❯>✳✶✻✽✢·*]\s*/u, ""))) && !buttons(line)
    && !labels.some((label) => line.includes(label)) && !(line.length > 8 && joined.includes(line)));
  return {
    ...base, title: text(screen?.title) ?? TITLES.other, question: text(screen?.question),
    description: rows.length > 0 ? rows.join(" ") : answerable ? null : "에이전트가 GUI 가 답할 수 없는 입력을 기다린다. 터미널 탭에서 답한다.",
  };
}

/** The line for the person of a refusal of agents.session.respond or agents.session.answer, which names no tab. */
export function refusalLine(text: string): string {
  if (/shows no (question|list) to answer/u.test(text)) return "화면에 답할 질문이 없다.";
  if (/changed before the answer/u.test(text)) return "질문이 바뀌었다. 새 질문을 다시 읽었다.";
  if (/has no choice \d+|choice \d+ of tab \S+ reads/u.test(text)) return "그 선택지가 화면에 없다. 선택지를 다시 읽었다.";
  if (/offers no /u.test(text)) return "화면이 그 동작을 받지 않는다.";
  if (/takes no text/u.test(text)) return "그 선택지는 글을 받지 않는다.";
  if (/text field of tab \S+ reads/u.test(text)) return "입력란의 글이 보낸 글과 다르다.";
  if (/is still shown after/u.test(text)) return "답한 뒤에도 질문이 그대로다.";
  return forPerson(text);
}
