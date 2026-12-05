// The session panel of the GUI (docs/spec/gui.md#panel): the cards of the values of agents.session.meta, which PanelCard of src/components.ts
// draws as folded Sections. A card without a value is not drawn, and a session without a card has no panel and no toggle.
import type { PanelCardView } from "./components";
import type { Meta } from "./session";
import { DEFAULT_WINDOW, modeName } from "./status-line";
import { tokens } from "./verbs";

const TASK_STATES: Record<string, { text: string; tone: "ok" | "err" | "acc" | "warn" }> = {
  running: { text: "실행 중", tone: "acc" }, completed: { text: "완료", tone: "ok" }, failed: { text: "실패", tone: "err" }, stopped: { text: "중지", tone: "warn" },
};
const FILE_OPS: Record<string, string> = { create: "생성", update: "편집", edit: "편집", write: "쓰기", delete: "삭제" };

/** The home of an agent app with the home of the person as ~: the folder that the app names, such as ~/.claude. */
export function shortHome(home: string): string {
  const match = /^\/(Users|home)\/[^/]+(\/.*)?$/u.exec(home);
  return match === null ? home : `~${match[2] ?? ""}`;
}

/** The cards that are open while the person has not folded or unfolded them. */
export const OPEN_CARDS = new Set(["environment", "usage"]);

/** The cards of the meta values, without the cards that have nothing to show. */
export function panelCards(meta: Meta | null): PanelCardView[] {
  if (meta === null) return [];
  const cards: PanelCardView[] = [];
  const card = (key: string, title: string, rows: PanelCardView["rows"], rest: Partial<PanelCardView> = {}) => cards.push({ key, title, count: null, summary: null, rows, text: null, ...rest });
  const environment = meta.environment ?? null;
  const cwd = meta.cwd ?? environment?.cwd ?? null;
  const env: PanelCardView["rows"] = [];
  if (cwd) env.push({ label: "폴더", value: cwd, kind: "path" });
  if (meta.branch && environment?.isGitRepo !== false) env.push({ label: "브랜치", value: meta.branch === "HEAD" ? "분리된 HEAD" : meta.branch, kind: "value" });
  if (environment?.isWorktree) env.push({ label: "작업 트리", value: "worktree", kind: "value" });
  const model = meta.model ?? meta.status?.model?.id ?? null;
  if (model) env.push({ label: "모델", value: model, kind: "value" });
  if (meta.permissionMode) env.push({ label: "권한 모드", value: modeName(meta.kind, meta.permissionMode), kind: "value" });
  if (meta.home) env.push({ label: "홈", value: shortHome(meta.home), kind: "path" });
  if (environment?.directories?.length) env.push({ label: "추가 폴더", value: environment.directories.join(", "), kind: "path" });
  if (env.length > 0) card("environment", "환경", env);
  const usage: PanelCardView["rows"] = [];
  if (meta.context && typeof meta.context.tokens === "number") {
    const size = meta.status?.contextWindow?.size;
    const window = typeof meta.context.window === "number" && meta.context.window > 0 ? meta.context.window : typeof size === "number" && size > 0 ? size : DEFAULT_WINDOW;
    usage.push({ label: "컨텍스트", value: `${tokens(meta.context.tokens)} 토큰 · ${Math.min(100, Math.round((meta.context.tokens / window) * 100))}%`, kind: "value" });
  }
  if (meta.compactions) usage.push({ label: "압축", value: `${meta.compactions}회`, kind: "value" });
  if (meta.turns) usage.push({ label: "턴", value: String(meta.turns), kind: "value" });
  if (typeof meta.cost?.usd === "number") usage.push({ label: "비용", value: `$${meta.cost.usd.toFixed(4)}`, kind: "value" });
  if (meta.cost && (meta.cost.linesAdded || meta.cost.linesRemoved)) usage.push({ label: "줄 변경", value: `+${meta.cost.linesAdded ?? 0} −${meta.cost.linesRemoved ?? 0}`, kind: "value" });
  if (usage.length > 0) card("usage", "사용량", usage);
  const connectors = meta.connectors ?? null;
  const servers: PanelCardView["rows"] = [
    ...(connectors?.failed ?? []).map((name) => ({ label: name, value: "실패", kind: "value" as const, badge: { text: "실패", tone: "err" as const } })),
    ...(connectors?.pending ?? []).map((name) => ({ label: name, value: "연결 중", kind: "value" as const, badge: { text: "연결 중", tone: "warn" as const } })),
    ...(connectors?.connected ?? []).map((name) => ({ label: name, value: "연결됨", kind: "value" as const, badge: { text: "연결됨", tone: "ok" as const } })),
  ];
  const failed = connectors?.failed?.length ?? 0;
  if (servers.length > 0) {
    card("connectors", "MCP 서버", servers, { count: { text: String(servers.length), tone: failed > 0 ? "err" : "neutral" }, summary: failed > 0 ? `${failed} 실패` : (connectors?.pending?.length ?? 0) > 0 ? "연결 중" : "모두 연결됨" });
  }
  const files = meta.files ?? [];
  if (files.length > 0) {
    card("files", "파일", files.map((file) => ({ label: file.path.split("/").pop() ?? file.path, value: `${FILE_OPS[file.op] ?? file.op}${file.count && file.count > 1 ? ` ×${file.count}` : ""}`, kind: "value" as const })),
      { count: { text: String(files.length), tone: "neutral" } });
  }
  const prs = meta.prs ?? [];
  if (prs.length > 0) card("prs", "풀 리퀘스트", prs.map((pr) => ({ label: `${pr.repository} #${pr.number}`, value: pr.url, kind: "mono" as const })), { count: { text: String(prs.length), tone: "neutral" } });
  if (meta.tasks.length > 0) {
    card("tasks", "백그라운드 작업", meta.tasks.map((task) => ({ label: task.description ?? task.kind, value: task.state, kind: "value" as const, badge: TASK_STATES[task.state] ?? { text: task.state, tone: "neutral" as const } })),
      { count: { text: String(meta.tasks.length), tone: "neutral" } });
  }
  const recap = typeof meta.recap === "string" ? meta.recap : meta.recap?.text ?? null;
  if (recap) card("recap", "요약", [], { text: recap });
  return cards;
}
