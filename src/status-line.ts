// The status line of the GUI (docs/spec/gui.md#status-line): the program state of the terminal tab with the elapsed time of the open turn,
// the context tokens with the meter against the context window, the model, the permission mode and the running background tasks, all
// from core.grid and agents.session.meta.
import { el } from "./dom";
import type { SessionView } from "./follow";
import type { RateLimits } from "./session";
import { tokens } from "./verbs";

// The names of the permission modes as each agent app shows them to the person, by the kind of the session: the modes of Claude Code and
// the sandboxes of Codex.
const MODES: Record<string, Record<string, string>> = {
  claude: { default: "수동 모드", auto: "자동 모드", acceptEdits: "편집 자동 수락", plan: "계획 모드", bypassPermissions: "권한 확인 안 함", dontAsk: "묻지 않음" },
  codex: { "read-only": "읽기 전용", "workspace-write": "작업 폴더 쓰기", "danger-full-access": "전체 접근" },
};

/** The name of a permission mode for the person; a mode that the GUI does not know is shown as the agent gives it. */
export function modeName(kind: string | null | undefined, mode: string): string {
  return (kind === null || kind === undefined ? undefined : MODES[kind]?.[mode]) ?? mode;
}

/** The context window that the meter measures against while the meta values name none. */
export const DEFAULT_WINDOW = 200000;

export interface StatusLine {
  state: "working" | "blocked" | "idle" | "none";
  label: string;
  elapsed: string | null;
  tokens: number | null;
  window: number;
  /** Whether the window is the default, because the meta values name none. */
  assumed: boolean;
  percent: number | null;
  model: string | null;
  /** The name of the permission mode for the person, and its identifier. */
  mode: string | null;
  modeId: string | null;
  tasks: number;
  /** The effort of the model, as the agent app names it. */
  effort: string | null;
  /** The part of each window of the rate limits that is left, with the plan of the account. */
  usage: { windows: Array<{ label: string; left: number; resets: string | null }>; plan: string | null } | null;
}

/** The name of a window of the rate limits by its length, else its name. */
export function windowName(name: string, minutes: number | null): string {
  switch (minutes) {
    case 300: return "5시간";
    case 1440: return "일간";
    case 10080: return "주간";
    case 43200: return "월간";
    default: return minutes !== null && minutes % 60 === 0 && minutes < 1440 ? `${minutes / 60}시간` : name;
  }
}

/** Seconds as `12초`, `3분 4초` or `1시간 2분`. */
export function elapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds}초`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
  return `${Math.floor(seconds / 3600)}시간 ${Math.floor((seconds % 3600) / 60)}분`;
}

export function statusLine(view: SessionView, now: number): StatusLine {
  const program = view.paired ? view.program?.state ?? null : null;
  const state = program === "working" ? "working" : program === "blocked" ? "blocked" : program === null ? "none" : "idle";
  const meta = view.meta;
  const start = meta?.turn?.start ? Date.parse(meta.turn.start) : NaN;
  const count = typeof meta?.context?.tokens === "number" ? meta.context.tokens : null;
  const named = typeof meta?.context?.window === "number" && meta.context.window > 0 ? meta.context.window : null;
  const window = named ?? DEFAULT_WINDOW;
  return {
    state,
    label: { working: "작업 중", blocked: "응답 필요", idle: "대기", none: "에이전트 없음" }[state],
    elapsed: state === "working" && Number.isFinite(start) ? elapsed(now - start) : null,
    tokens: count,
    window,
    assumed: named === null,
    percent: count === null ? null : Math.min(100, Math.round((count / window) * 100)),
    model: meta?.model ?? null,
    mode: meta?.permissionMode ? modeName(meta.kind, meta.permissionMode) : null,
    modeId: meta?.permissionMode ?? null,
    tasks: (meta?.tasks ?? []).filter((task) => task.state === "running").length,
    effort: typeof meta?.status?.effort === "string" && meta.status.effort !== "" ? meta.status.effort : null,
    usage: usageOf(meta?.status?.rateLimits ?? null),
  };
}

/** The part of each window of the rate limits that is left; null without rate limits. */
function usageOf(limits: RateLimits | null): StatusLine["usage"] {
  if (limits === null || !Array.isArray(limits.windows)) return null;
  const windows = limits.windows.filter((entry) => typeof entry?.usedPercent === "number").map((entry) => ({
    label: windowName(entry.name, typeof entry.minutes === "number" ? entry.minutes : null),
    left: Math.max(0, Math.round(100 - (entry.usedPercent as number))),
    resets: typeof entry.resetsAt === "string" && Number.isFinite(Date.parse(entry.resetsAt)) ? new Date(entry.resetsAt).toLocaleString("ko-KR") : null,
  }));
  const plan = typeof limits.plan === "string" && limits.plan !== "" ? limits.plan : null;
  return windows.length === 0 && plan === null ? null : { windows, plan };
}

/** The elements of the status line. */
export function drawStatusLine(line: StatusLine): Node[] {
  const parts: Node[] = [el("span", { class: `state ${line.state}`, "data-state": line.state }, line.elapsed === null ? line.label : `${line.label} · ${line.elapsed}`)];
  if (line.tokens !== null) {
    const title = `${line.tokens.toLocaleString("en-US")} / ${line.window.toLocaleString("en-US")} 토큰${line.assumed ? " (창 크기를 알리지 않아 200k 기준)" : ""}`;
    parts.push(el("span", { class: "context", title, "data-percent": String(line.percent) },
      el("span", { class: "meter" }, el("span", { class: "fill", style: `width: ${line.percent}%` })),
      ` ${tokens(line.tokens)} · ${line.percent}%`));
  }
  if (line.tasks > 0) parts.push(el("span", { class: "tasks" }, `백그라운드 ${line.tasks}`));
  if (line.mode !== null) parts.push(el("span", { class: "mode", title: line.modeId }, line.mode));
  if (line.model !== null) parts.push(el("span", { class: "model" }, line.model));
  if (line.effort !== null) parts.push(el("span", { class: "effort", title: "추론 노력" }, `추론 ${line.effort}`));
  if (line.usage !== null) {
    const text = [...line.usage.windows.map((entry) => `${entry.label} ${entry.left}% 남음`), ...(line.usage.plan === null ? [] : [line.usage.plan])].join(" · ");
    const title = line.usage.windows.filter((entry) => entry.resets !== null).map((entry) => `${entry.label} 초기화 ${entry.resets}`).join(", ");
    parts.push(el("span", { class: "usage", title: title === "" ? null : title }, text));
  }
  return parts;
}
