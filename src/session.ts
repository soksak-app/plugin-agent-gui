// The values that the agents plugin gives through its exposure (agents docs/spec/sessions.md#commands): a page of
// agents.session.read and the meta values of agents.session.meta. The GUI reads them as plain JSON and checks only what it draws.

/** The kinds of a tool call, the same for every agent kind. */
export type ToolKind = "bash" | "read" | "edit" | "search" | "web" | "mcp" | "agent" | "todo" | "plan" | "question" | "message" | "skill" | "other";

/** The states of a tool call; running and waiting are open. */
export type ToolState = "waiting" | "running" | "done" | "failed" | "stopped" | "denied";

/** A call of a tool, by identifier in the tools of a page. */
export interface Tool {
  id: string;
  name: string;
  kind: ToolKind;
  input: Record<string, unknown> | null;
  parent: string | null;
  message: { channel?: string; to?: string | null; text?: string; summary?: string | null } | null;
  state: ToolState;
  start: string | null;
  end: string | null;
  result: Record<string, unknown> | null;
}

/** One item of the conversation. */
export type Item =
  | { kind: "user"; id: string; time: string; text: string; command: string | null; images: number }
  | { kind: "text" | "thinking"; id: string; time: string; text: string; durationMs: number | null; model: string | null }
  | { kind: "tool"; id: string; time: string }
  | { kind: "turn"; time: string; durationMs: number | null }
  | { kind: "system"; subtype: string; time: string; text: string | null; data: Record<string, unknown> | null }
  | { kind: "message"; id: string; time: string; direction: "in" | "out"; channel: string; from: string | null; name: string | null; text: string; answers: string | null };

/** A page of agents.session.read. */
export interface Page {
  tab: string;
  kind: string;
  session: string | null;
  title: string | null;
  /** The generation of the items, which changes when items before the end change; absent from an agents plugin that names none. */
  generation?: number;
  total: number;
  from: number;
  next: number;
  items: Item[];
  tools: Record<string, Tool>;
}

/** A background task of the meta values. */
export interface Task {
  id: string;
  kind: string;
  description: string | null;
  state: "running" | "completed" | "failed" | "stopped";
  start: string | null;
  end: string | null;
}

/** The meta values of agents.session.meta that the GUI draws. */
export interface Meta {
  tab: string;
  kind: string;
  session: string | null;
  title: string | null;
  state: string;
  model: string | null;
  permissionMode: string | null;
  context: { tokens: number; window?: number } | null;
  cost: { usd: number | null; linesAdded?: number; linesRemoved?: number; durationMs?: number } | null;
  tasks: Task[];
  cwd?: string | null;
  /** The home folder of the agent app of the session, which agents.session.resume takes. */
  home?: string | null;
  branch?: string | null;
  environment?: { cwd?: string; isGitRepo?: boolean; isWorktree?: boolean; directories?: string[] } | null;
  compactions?: number;
  connectors?: { pending: string[]; failed: string[]; connected: string[] } | null;
  files?: Array<{ path: string; op: string; time?: string; count?: number }>;
  prs?: Array<{ url: string; number: number; repository: string }>;
  recap?: string | { text: string } | null;
  queue: string[];
  /** The input line that the terminal of the tab draws (agents A154): its text, line breaks read as spaces; null while a question or no input line shows. */
  input?: { text: string } | null;
  /** The refusal of the read of the screen of the tab, such as a tab without a mounted terminal, else null (agents A155-2). */
  screenError?: string | null;
  turn: { start: string; prompt: string } | null;
  turns: number;
  /** What the session waits for, from the relay of the agents plugin: the kind, the tool and the message; null without the relay. */
  wait?: RelayedWait | null;
  /** The status of the session that the agent app names apart from its records: the effort and the rate limits of the account. */
  status?: { effort?: string | null; rateLimits?: RateLimits | null; model?: { id: string | null; name: string | null } | null; contextWindow?: { size: number | null } | null } | null;
}

/** The rate limits of the account of a session: its plan and the use of each window of time. */
export interface RateLimits {
  plan: string | null;
  windows: Array<{ name: string; minutes: number | null; usedPercent: number | null; resetsAt: string | null }>;
}

/** A wait of the relay of the agents plugin: permission with the call, such as Bash: touch notes.txt, question, elicitation or a notice. */
export interface RelayedWait {
  kind: string;
  tool: string | null;
  message: string | null;
  /** What the agents plugin reads of the box of the question on the screen: its title, its question, its rows, its choices, its input and
   * the actions of its keys row (choose for Enter, amend for Tab, cancel for Esc, key for another key). */
  title?: string | null;
  question?: string | null;
  lines?: string[];
  choices?: Array<{ index: number; text: string; current: boolean; amend?: boolean }>;
  input?: { kind: "choice" } | { kind: "form" } | { kind: "text"; index: number | null; placeholder: string | null; text: string } | null;
  /** The addresses that the rows of the box show, each whole (agents A153). */
  links?: string[];
  /** The form of an MCP server that asks through elicitation (agents A150): its fields, its buttons and, for codex, the place of its field. */
  form?: WaitForm | null;
  actions?: Array<{ action: string; key: string; label: string }>;
}

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** The page of a reply of agents.session.read, refused when it lacks the members the GUI reads. */
export function parsePage(value: unknown): Page {
  if (!isObject(value)) throw new Error("agents.session.read answered no object");
  const { total, from, next, items, tools } = value;
  if (!Number.isInteger(total) || !Number.isInteger(from) || !Number.isInteger(next)) throw new Error("agents.session.read answered no total, from and next");
  if (!Array.isArray(items) || !isObject(tools)) throw new Error("agents.session.read answered no items and tools");
  return value as unknown as Page;
}

/** The meta values of a reply of agents.session.meta. */
export function parseMeta(value: unknown): Meta {
  if (!isObject(value)) throw new Error("agents.session.meta answered no object");
  if (!Array.isArray(value.queue) || !Array.isArray(value.tasks)) throw new Error("agents.session.meta answered no queue and tasks");
  return value as unknown as Meta;
}

/** A form of an MCP server on the screen (agents A150). */
export interface WaitForm {
  fields: Array<{ index: number; label: string; required: boolean | null; value: string | null; current: boolean; kind: "text" | "choice" | "toggle" | null; options: Array<{ text: string; current: boolean }> | null; description: string | null }>;
  buttons: { current: string | null } | null;
  position: { field: number; total: number; unanswered: number } | null;
}
