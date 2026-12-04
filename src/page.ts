// The page of a GUI tab (docs/spec/gui.md): the header with the title, the program state and [TUI], the conversation and the error line.
// It follows the session of its terminal tab and serves the commands of plugin.json that a GUI tab registers; main.ts registers them
// with the view bridge.
import { el, control } from "./dom";
import { createFollower, type SessionView } from "./follow";
import { selectTui, showGui } from "./pairing";
import { createInputQueue, type Line } from "./input-queue";
import { drawStatusLine, statusLine } from "./status-line";
import type { Grid, Port } from "./port";
import { CONVERSATION_CSS, createConversation } from "./conversation";
import { PANEL_CSS, drawPanel } from "./panel";
import { WAIT_CSS, drawWait, waitOf, type Choice, type WaitKind } from "./wait";

/** The value of the status agent-gui.view. */
export interface ViewStatus {
  tab: string;
  paired: boolean;
  session: string | null;
  title: string | null;
  program: string | null;
  from: number;
  total: number;
  queue: Array<{ text: string; state: string; reason: string | null }>;
  /** The kind of the wait of the program, or null while it does not wait. */
  wait: WaitKind | null;
  /** Whether the session panel is shown. */
  panel: boolean;
  error: string | null;
}

export interface GuiPage {
  commands: Record<string, (params: Record<string, any>) => Promise<unknown>>;
  status(): ViewStatus;
  subscribe(listener: (value: ViewStatus) => void): () => void;
  view(): SessionView;
  dispose(): void;
}

/** The Korean label of a program state of the terminal tab. */
export function programLabel(view: SessionView): string {
  if (!view.paired) return "터미널 탭 없음";
  switch (view.program?.state) {
    case "working": return "작업 중";
    case "blocked": return "응답 필요";
    case "error": return "오류";
    case "idle":
    case "done": return "대기";
    default: return "실행 중인 에이전트 없음";
  }
}

export const PAGE_CSS = `
:root { color-scheme: light dark; }
html, body { height: 100%; margin: 0; }
body { font: 13px/1.5 -apple-system, BlinkMacSystemFont, sans-serif; color: var(--fg, CanvasText); background: var(--bg, Canvas); }
.gui { display: flex; flex-direction: column; height: 100%; }
.head { display: flex; align-items: center; gap: 8px; padding: 4px 10px; border-bottom: 1px solid color-mix(in srgb, currentColor 15%, transparent); }
.head .title { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.head .state { opacity: .7; font-size: 12px; }
.head button { font: inherit; font-size: 12px; padding: 1px 8px; }
.error { padding: 4px 10px; color: #c0392b; font-size: 12px; }
.body { flex: 1; display: flex; min-height: 0; }
.conversation { flex: 1; overflow-y: auto; padding: 8px 12px; }
.foot { border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent); padding: 6px 10px; display: flex; flex-direction: column; gap: 4px; }
.status-line { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; opacity: .85; align-items: center; }
.status-line .state.working { color: #d68910; }
.status-line .state.blocked { color: #c0392b; }
.status-line .meter { display: inline-block; width: 60px; height: 6px; border-radius: 3px; background: color-mix(in srgb, currentColor 15%, transparent); vertical-align: middle; overflow: hidden; }
.status-line .meter .fill { display: block; height: 100%; background: currentColor; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; }
.chip-line { font-size: 12px; border-radius: 10px; padding: 1px 8px; background: color-mix(in srgb, currentColor 10%, transparent); display: inline-flex; gap: 4px; align-items: center; }
.chip-line[data-state="stuck"] { color: #c0392b; }
.chip-line button { font: inherit; border: 0; background: none; cursor: pointer; padding: 0; }
.compose { display: flex; gap: 6px; }
.compose textarea { flex: 1; font: inherit; resize: none; min-height: 2.2em; max-height: 10em; }
`;

/** The Korean label of a line of the input queue. */
export function lineLabel(line: Line): string {
  switch (line.state) {
    case "held": return line.reason === "blocked" ? "응답 대기 중 보류" : line.reason === null ? "보류" : `다시 시도: ${line.reason}`;
    case "injecting": return "입력 중";
    case "awaiting": return "대기열";
    case "stuck": return `멈춤: ${line.reason ?? ""}`;
  }
}

export function startPage({ port, root, tab, failed = () => {}, now = () => Date.now() }: { port: Port; root: HTMLElement; tab: string; failed?: (text: string) => void; now?: () => number }): GuiPage {
  const listeners = new Set<(value: ViewStatus) => void>();
  let grid: Grid | null = null;

  const title = el("span", { class: "title" });
  const state = el("span", { class: "state" });
  const tui = control(el("button", { type: "button", title: "터미널 탭으로" }, "TUI"), "agent-gui.tui", "agent-gui.tui");
  // The session panel: shown at the start, its cards of the environment and the usage open.
  let panelShown = true;
  const panelOpen = new Set(["environment", "usage"]);
  let panelDrawn: string | null = null;
  const waitCard = el("section", { class: "wait", "data-expose": "agent-gui.wait", hidden: true });
  const panel = el("aside", { class: "panel", "data-expose": "agent-gui.panel" });
  const panelToggle = control(el("button", { type: "button", title: "세션 패널" }, "패널"), "agent-gui.panel", "agent-gui.panel.toggle", { open: false });
  const error = el("div", { class: "error", hidden: true });
  const conversation = el("main", { class: "conversation", "data-expose": "agent-gui.conversation" });
  const drawn = createConversation(conversation);
  const line = el("div", { class: "status-line", "data-expose": "agent-gui.status-line" });
  const chips = el("div", { class: "chips" });
  // The input runs agent-gui.send through the send button, whose params follow the text of the input; a change of the input runs nothing.
  const input = control(el("textarea", { rows: "1", placeholder: "메시지 입력 · Enter 로 보내기, Shift+Enter 줄바꿈" }), "agent-gui.send", "agent-gui.input");
  input.dataset.value = "text";
  const send = control(el("button", { type: "button" }, "보내기"), "agent-gui.send", "agent-gui.send", { text: "" });
  input.addEventListener("change", (event) => event.stopPropagation());
  input.addEventListener("input", (event) => {
    event.stopPropagation();
    send.dataset.params = JSON.stringify({ text: input.value });
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (input.value.trim() !== "") send.click();
  });
  root.append(el("style", {}, PAGE_CSS + CONVERSATION_CSS + PANEL_CSS + WAIT_CSS), el("div", { class: "gui" }, el("header", { class: "head" }, title, state, panelToggle, tui), error, el("div", { class: "body" }, conversation, panel), waitCard,
    el("footer", { class: "foot" }, line, chips, el("div", { class: "compose" }, input, send))));

  const status = (): ViewStatus => {
    const view = follower.view();
    return {
      tab, paired: view.paired, session: view.session, title: view.title, program: view.program?.state ?? null,
      from: view.start, total: view.total, queue: queue.lines(), wait: waitOf(view)?.kind ?? null, panel: panelShown, error: view.error,
    };
  };

  const publish = () => {
    const value = status();
    for (const listener of listeners) listener(value);
  };

  // The chips of the queue: the lines of the GUI with their state, a remove button on a held or stuck one, and the prompts that the agent
  // queued that no line of the GUI stands for, such as those typed in the terminal tab.
  function drawChips(): void {
    const lines = queue.lines();
    const own = lines.filter((entry) => entry.state === "awaiting").map((entry) => entry.text);
    const queued = [...(follower.view().meta?.queue ?? [])];
    for (const text of own) {
      const at = queued.indexOf(text);
      if (at >= 0) queued.splice(at, 1);
    }
    chips.replaceChildren(
      ...lines.map((entry, index) => el("span", { class: "chip-line", "data-expose": "agent-gui.queue.chip", "data-state": entry.state, title: entry.text },
        `${entry.text.length > 40 ? `${entry.text.slice(0, 39)}…` : entry.text} · ${lineLabel(entry)}`,
        entry.state === "held" || entry.state === "stuck" ? control(el("button", { type: "button", title: "지우기" }, "×"), "agent-gui.queue.remove", "agent-gui.queue.remove", { index }) : null)),
      ...queued.map((text) => el("span", { class: "chip-line", "data-expose": "agent-gui.queue.chip", "data-state": "agent", title: text }, `${text.length > 40 ? `${text.slice(0, 39)}…` : text} · 에이전트 대기열`)),
    );
  }

  let ticker: ReturnType<typeof setInterval> | null = null;
  function drawLine(): void {
    const value = statusLine(follower.view(), now());
    line.replaceChildren(...drawStatusLine(value));
    // The elapsed time of a working turn advances each second.
    if (value.state === "working" && ticker === null) ticker = setInterval(drawLine, 1000);
    if (value.state !== "working" && ticker !== null) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  // The end of the items that the queue has seen; the prompts after it are new.
  let seen: { session: string | null; end: number } | null = null;
  function observe(view: SessionView): void {
    const end = view.start + view.items.length;
    const from = seen === null ? end : seen.session !== view.session ? view.start : seen.end;
    const prompts = view.items.slice(Math.max(0, from - view.start)).filter((item) => item.kind === "user").map((item) => (item as { text: string }).text);
    seen = { session: view.session, end };
    queue.observe({ prompts, queued: view.meta?.queue ?? [] });
  }

  function showPanel(): void {
    panel.hidden = !panelShown;
    panelToggle.setAttribute("aria-pressed", String(panelShown));
    panelToggle.dataset.params = JSON.stringify({ open: !panelShown });
    const meta = follower.view().meta;
    const signature = JSON.stringify(meta);
    if (!panelShown || signature === panelDrawn) return;
    panelDrawn = signature;
    drawPanel(panel, meta, panelOpen, (key, open) => { if (open) panelOpen.add(key); else panelOpen.delete(key); });
  }

  // The choices of the wait, read again when the wait changes: another call, another kind or new items.
  let waitKey: string | null = null;
  let choices: Choice[] | null = null;
  let refused: string | null = null;
  function showWait(view: SessionView): void {
    const wait = waitOf(view);
    const key = wait === null ? null : `${wait.kind}:${wait.tool?.id ?? ""}:${view.total}`;
    if (key !== waitKey) {
      waitKey = key;
      choices = null;
      refused = null;
      if (wait !== null && wait.kind !== "other") void readChoices(key);
    }
    drawWait(waitCard, wait, choices, refused);
  }
  async function readChoices(key: string | null): Promise<void> {
    try {
      const value = await port.call("agents.session.choices", { tab });
      if (key !== waitKey) return;
      choices = Array.isArray(value) ? value.filter((choice): choice is Choice => Number.isInteger(choice?.index) && typeof choice?.text === "string") : [];
    } catch (error) {
      if (key !== waitKey) return;
      refused = error instanceof Error ? error.message : String(error);
    }
    drawWait(waitCard, waitOf(follower.view()), choices, refused);
  }

  function draw(view: SessionView): void {
    title.textContent = view.title ?? "에이전트 세션";
    state.textContent = programLabel(view);
    error.hidden = view.error === null;
    error.textContent = view.error ?? "";
    drawn.draw(view);
    observe(view);
    queue.tick();
    drawLine();
    drawChips();
    showWait(view);
    showPanel();
    publish();
  }

  const queue = createInputQueue({
    submit: (text) => port.call("agents.session.submit", { tab, text }),
    blocked: () => follower.view().program?.state === "blocked",
    changed: () => {
      drawChips();
      publish();
    },
  });
  const follower = createFollower({ port, tab, changed: draw });
  const stops = [
    port.watch("core.grid", (value) => {
      grid = value as Grid | null;
      follower.grid(value);
    }),
    port.watch("agents.session.list", (value) => follower.rows(value)),
  ];

  return {
    commands: {
      "agent-gui.show": (params) => showGui(port, grid, params as { tab: string }),
      "agent-gui.tui": () => selectTui(port, grid, tab),
      "agent-gui.older": () => follower.older(),
      "agent-gui.send": async ({ text }) => {
        if (typeof text !== "string") throw new Error("text must be a text");
        const lines = queue.enqueue(text);
        // A send of the text of the input empties it; a send from elsewhere keeps the draft of the person.
        if (input.value.replace(/\s+/gu, " ").trim() === text.replace(/\s+/gu, " ").trim()) {
          input.value = "";
          send.dataset.params = JSON.stringify({ text: "" });
        }
        return lines;
      },
      "agent-gui.queue.remove": async ({ index }) => queue.remove(index),
      "agent-gui.answer": async ({ index, text }) => {
        if (!Number.isInteger(index)) throw new Error("index must be the index of a choice");
        await port.call("agents.session.answer", text === undefined ? { tab, index } : { tab, index, text });
        // The screen may ask the next question of the same call; the choices are read again.
        choices = null;
        void readChoices(waitKey);
        return null;
      },
      "agent-gui.panel": async ({ open }) => {
        if (open !== undefined && typeof open !== "boolean") throw new Error("open must be true or false");
        panelShown = open ?? !panelShown;
        showPanel();
        publish();
        return { open: panelShown };
      },
    },
    status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    view: () => follower.view(),
    dispose() {
      if (ticker !== null) clearInterval(ticker);
      queue.dispose();
      for (const stop of stops) stop();
      listeners.clear();
    },
  };
}
