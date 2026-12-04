// The status line of a GUI tab (docs/spec/gui.md#status-line): the program state of the terminal tab with the elapsed time of the open turn,
// the context tokens with the meter against the context window, the model, the permission mode and the running background tasks, all
// from core.grid and agents.session.meta.
import { el } from "./dom";
import type { SessionView } from "./follow";
import { tokens } from "./verbs";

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
  mode: string | null;
  tasks: number;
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
    mode: meta?.permissionMode ?? null,
    tasks: (meta?.tasks ?? []).filter((task) => task.state === "running").length,
  };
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
  if (line.mode !== null) parts.push(el("span", { class: "mode" }, line.mode));
  if (line.model !== null) parts.push(el("span", { class: "model" }, line.model));
  return parts;
}
