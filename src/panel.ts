// The session panel of the GUI (docs/spec/gui.md#panel): folding cards of the values of agents.session.meta. A card without a value is
// not drawn. The open state of each card is kept by the page across draws and switches.
import { el } from "./dom";
import type { Meta } from "./session";
import { modeName } from "./status-line";
import { tokens } from "./verbs";

export const PANEL_CSS = `
.panel { width: 260px; overflow-y: auto; border-left: 1px solid color-mix(in srgb, currentColor 15%, transparent); padding: 6px 8px; font-size: 12px; }
.panel details { margin: 0 0 6px; }
.panel summary { cursor: pointer; font-weight: 600; }
.panel summary .count { font-weight: 400; opacity: .6; margin-left: 4px; }
.panel dl { display: grid; grid-template-columns: auto 1fr; gap: 1px 8px; margin: 4px 0; }
.panel dt { opacity: .65; }
.panel dd { margin: 0; overflow-wrap: anywhere; }
.panel ul { margin: 4px 0; padding-left: 16px; }
.panel .failed { color: #c0392b; }
`;

/** A card of the panel: its key, its title, the count beside the title and its body. */
export interface Card {
  key: string;
  title: string;
  count: number | null;
  body: Node[];
}

const pairs = (entries: Array<[string, string | null | undefined]>): Node[] => {
  const shown = entries.filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "");
  return shown.length === 0 ? [] : [el("dl", {}, ...shown.flatMap(([name, value]) => [el("dt", {}, name), el("dd", {}, value)]))];
};

const TASK_STATES: Record<string, string> = { running: "실행 중", completed: "완료", failed: "실패", stopped: "중지" };
const FILE_OPS: Record<string, string> = { create: "생성", edit: "수정", write: "쓰기", delete: "삭제" };

/** The cards of the meta values, without the cards that have nothing to show. */
export function panelCards(meta: Meta | null): Card[] {
  if (meta === null) return [];
  const cards: Card[] = [];
  const environment = meta.environment ?? null;
  const place = pairs([
    ["폴더", meta.cwd ?? environment?.cwd ?? null],
    ["브랜치", environment?.isGitRepo === false ? null : meta.branch ?? null],
    ["작업 트리", environment?.isWorktree ? "worktree" : null],
    ["모델", meta.model],
    ["권한 모드", meta.permissionMode ? modeName(meta.kind, meta.permissionMode) : null],
    ["추가 폴더", environment?.directories?.length ? environment.directories.join(", ") : null],
  ]);
  if (place.length > 0) cards.push({ key: "environment", title: "환경", count: null, body: place });
  const usage = pairs([
    ["컨텍스트", meta.context ? `${tokens(meta.context.tokens)} 토큰` : null],
    ["압축", meta.compactions ? `${meta.compactions}회` : null],
    ["턴", meta.turns ? `${meta.turns}` : null],
    ["비용", typeof meta.cost?.usd === "number" ? `$${meta.cost.usd.toFixed(4)}` : null],
    ["줄 변경", meta.cost && (meta.cost.linesAdded || meta.cost.linesRemoved) ? `+${meta.cost.linesAdded ?? 0} −${meta.cost.linesRemoved ?? 0}` : null],
  ]);
  if (usage.length > 0) cards.push({ key: "usage", title: "사용량", count: null, body: usage });
  const connectors = meta.connectors ?? null;
  const servers = [
    ...(connectors?.failed ?? []).map((name) => el("li", { class: "failed" }, `${name} · 실패`)),
    ...(connectors?.pending ?? []).map((name) => el("li", {}, `${name} · 연결 중`)),
    ...(connectors?.connected ?? []).map((name) => el("li", {}, name)),
  ];
  if (servers.length > 0) cards.push({ key: "connectors", title: "MCP 서버", count: servers.length, body: [el("ul", {}, ...servers)] });
  const files = meta.files ?? [];
  if (files.length > 0) {
    cards.push({ key: "files", title: "파일", count: files.length, body: [el("ul", {}, ...files.map((file) =>
      el("li", { title: file.path }, `${file.path.split("/").pop()} · ${FILE_OPS[file.op] ?? file.op}${file.count && file.count > 1 ? ` ×${file.count}` : ""}`)))] });
  }
  const prs = meta.prs ?? [];
  if (prs.length > 0) {
    cards.push({ key: "prs", title: "풀 리퀘스트", count: prs.length, body: [el("ul", {}, ...prs.map((pr) =>
      el("li", { title: pr.url }, `${pr.repository} #${pr.number}`)))] });
  }
  if (meta.tasks.length > 0) {
    cards.push({ key: "tasks", title: "백그라운드 작업", count: meta.tasks.length, body: [el("ul", {}, ...meta.tasks.map((task) =>
      el("li", { class: task.state === "failed" ? "failed" : "" }, `${task.description ?? task.kind} · ${TASK_STATES[task.state] ?? task.state}`)))] });
  }
  const recap = typeof meta.recap === "string" ? meta.recap : meta.recap?.text ?? null;
  if (recap) cards.push({ key: "recap", title: "요약", count: null, body: [el("p", {}, recap)] });
  return cards;
}

/** Draws the cards into the panel; open names the cards that are open, and toggled reports a fold or an unfold. */
export function drawPanel(panel: HTMLElement, meta: Meta | null, open: Set<string>, toggled: (key: string, isOpen: boolean) => void): void {
  const cards = panelCards(meta);
  panel.replaceChildren(...(cards.length === 0 ? [el("p", { class: "empty" }, "세션 정보가 아직 없다.")] : cards.map((card) => {
    const details = el("details", { "data-card": card.key }, el("summary", {}, card.title, card.count === null ? null : el("span", { class: "count" }, `${card.count}`)), ...card.body);
    details.open = open.has(card.key);
    details.addEventListener("toggle", () => toggled(card.key, details.open));
    return details;
  })));
}
