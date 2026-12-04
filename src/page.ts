// The page of a GUI tab (docs/spec/gui.md): the header with the title, the program state and [TUI], the conversation and the error line.
// It follows the session of its terminal tab and serves the commands of plugin.json that a GUI tab registers; main.ts registers them
// with the view bridge.
import { el, control } from "./dom";
import { createFollower, type SessionView } from "./follow";
import { selectTui, showGui } from "./pairing";
import { createInputQueue, type Line } from "./input-queue";
import { drawStatusLine, statusLine } from "./status-line";
import { findTab, type Grid, type Port } from "./port";
import { CONVERSATION_CSS, createConversation } from "./conversation";
import { PANEL_CSS, drawPanel } from "./panel";
import { AGENT_APPS } from "./auto-gui";
import { joins, normalize } from "./input-queue";
import { WAIT_CSS, drawWait, waitOf, type Choice, type WaitKind } from "./wait";
import { resumeOf } from "./resume";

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
  /** Resolves when the saved state was read and applied. */
  ready: Promise<void>;
  dispose(): void;
}

/** The state of the tab state store: what a restarted or restored GUI tab shows again (docs/spec/gui.md#switch). */
export interface SavedState {
  draft: string;
  panel: boolean;
  cards: string[];
  scroll: { end: true } | { end: false; key: string; offset: number };
  queue: Line[];
  terminal: string[];
  /** The terminal tab that the GUI tab follows, which a resume changes. */
  tab: string;
}

/** Whether the terminal tab runs an agent app: false after the agent ended, when the shell or no program runs there. */
export function agentRuns(view: SessionView): boolean {
  return view.paired && typeof view.program?.app === "string" && Object.hasOwn(AGENT_APPS, view.program.app);
}

/** The names of the agent apps, which title a GUI tab before its session has a title. */
const AGENT_NAMES: Record<string, string> = { "claude-code": "Claude Code", codex: "Codex" };

/**
 * The title of the GUI tab for tab.title: the title of the session, else the name of the agent app of the terminal tab, without control
 * characters and at most 256 characters, or null while neither is known.
 */
export function tabTitle(view: SessionView): string | null {
  const app = view.program?.app;
  const raw = view.title ?? (typeof app === "string" && Object.hasOwn(AGENT_NAMES, app) ? AGENT_NAMES[app] : null);
  const text = raw?.replace(/[\u0000-\u001f\u007f-\u009f]+/gu, " ").trim().slice(0, 256) ?? "";
  return text === "" ? null : text;
}

/** The Korean label of a program state of the terminal tab. */
export function programLabel(view: SessionView): string {
  if (!view.paired) return "터미널 탭 없음";
  if (!agentRuns(view)) return "에이전트 끝남";
  switch (view.program?.state) {
    case "working": return "작업 중";
    case "blocked": return "응답 필요";
    case "error": return "오류";
    default: return "대기";
  }
}

export const PAGE_CSS = `
:root { color-scheme: light dark; }
html, body { height: 100%; margin: 0; }
/* The hidden attribute hides every element, also one whose class sets a display of its own. */
[hidden] { display: none !important; }
body { font: 13px/1.5 -apple-system, BlinkMacSystemFont, sans-serif; color: var(--fg, CanvasText); background: var(--bg, Canvas); }
.gui { display: flex; flex-direction: column; height: 100%; }
.head { display: flex; align-items: center; gap: 8px; padding: 4px 10px; border-bottom: 1px solid color-mix(in srgb, currentColor 15%, transparent); }
.head .title { flex: 1; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.head .state { opacity: .7; font-size: 12px; }
.head button { font: inherit; font-size: 12px; padding: 1px 8px; }
.error { padding: 4px 10px; color: #c0392b; font-size: 12px; display: flex; gap: 8px; align-items: center; }
.error button, .ended button { font: inherit; font-size: 12px; padding: 0 8px; }
.ended { padding: 4px 10px; font-size: 12px; background: color-mix(in srgb, currentColor 8%, transparent); display: flex; gap: 8px; align-items: center; }
.row.user[data-source="terminal"] .source { font-size: 11px; opacity: .65; }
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

export function startPage({ port, root, tab: first, surface, failed = () => {}, now = () => Date.now(), saveDelay = 300 }: {
  port: Port; root: HTMLElement; tab: string; failed?: (text: string) => void; now?: () => number;
  /** The tab of the GUI tab itself in core.grid, the surface of its start values; the seen mark needs it. */
  surface?: string;
  /** The milliseconds that a change of the saved state waits before it is written, so a burst of changes writes once. */
  saveDelay?: number;
}): GuiPage {
  // The terminal tab that the GUI tab follows: the parameter tab, until a resume pairs it with the tab of the resumed session.
  let tab = first;
  const listeners = new Set<(value: ViewStatus) => void>();
  let grid: Grid | null = null;

  const title = el("span", { class: "title" });
  const state = el("span", { class: "state" });
  // The stop button while the agent works. A refused agents.session.interrupt hides it for the terminal tab that refused it, until an
  // interrupt of that tab succeeds; another followed tab shows it again.
  let stopRefused: string | null = null;
  const stop = control(el("button", { type: "button", title: "에이전트 중지", hidden: true }, "중지"), "agent-gui.stop", "agent-gui.stop");
  const tui = control(el("button", { type: "button", title: "터미널 탭으로" }, "TUI"), "agent-gui.tui", "agent-gui.tui");
  // The session panel: shown at the start, its cards of the environment and the usage open.
  let panelShown = true;
  const panelOpen = new Set(["environment", "usage"]);
  let panelDrawn: string | null = null;
  const waitCard = el("section", { class: "wait", "data-expose": "agent-gui.wait", hidden: true });
  const panel = el("aside", { class: "panel", "data-expose": "agent-gui.panel" });
  const panelToggle = control(el("button", { type: "button", title: "세션 패널" }, "패널"), "agent-gui.panel", "agent-gui.panel.toggle", { open: false });
  const errorText = el("span", { class: "text" });
  const reread = control(el("button", { type: "button" }, "다시 읽기"), "agent-gui.reconnect", "agent-gui.reconnect");
  const error = el("div", { class: "error", hidden: true }, errorText, reread);
  // The line of an ended agent or a closed terminal tab; the GUI follows the tab again when an agent runs there again.
  const endedText = el("span", {});
  // 재개 resumes the session of the last meta values in a new terminal tab and follows that tab.
  const resume = control(el("button", { type: "button", hidden: true }, "재개"), "agent-gui.resume", "agent-gui.ended.resume");
  const ended = el("div", { class: "ended", "data-expose": "agent-gui.ended", hidden: true }, endedText, resume,
    control(el("button", { type: "button" }, "터미널 탭으로"), "agent-gui.tui", "agent-gui.ended.terminal"));
  // The user items of prompts typed in the terminal tab while the GUI followed it.
  const terminal = new Set<string>();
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
  root.append(el("style", {}, PAGE_CSS + CONVERSATION_CSS + PANEL_CSS + WAIT_CSS), el("div", { class: "gui" }, el("header", { class: "head" }, title, state, panelToggle, tui), ended, error, el("div", { class: "body" }, conversation, panel), waitCard,
    el("footer", { class: "foot" }, line, chips, el("div", { class: "compose" }, input, stop, send))));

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
    const users = view.items.slice(Math.max(0, from - view.start)).filter((item): item is Extract<typeof item, { kind: "user" }> => item?.kind === "user");
    const prompts = users.map((item) => item.text);
    // A new prompt that no line of the GUI stands for was typed in the terminal tab; the items of the first read are history.
    if (seen !== null && seen.session !== null) {
      const own = queue.lines().filter((line) => line.state !== "held").map((line) => normalize(line.text));
      for (const item of users) {
        // A prompt that joins a line of the GUI to the text that the input line held before, such as after an interrupt, is a line of the GUI.
        const text = normalize(item.text);
        const at = own.indexOf(text) >= 0 ? own.indexOf(text) : own.findIndex((line) => joins(text, line));
        if (at >= 0) own.splice(at, 1);
        else if (item.command === null) terminal.add(item.id);
      }
      if (users.length > 0) save(true);
    }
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
    drawPanel(panel, meta, panelOpen, (key, open) => {
      if (open) panelOpen.add(key);
      else panelOpen.delete(key);
      save(true);
    });
  }

  // The choices of the wait, read again when the wait changes: another call, another kind or new items.
  let waitKey: string | null = null;
  let choices: Choice[] | null = null;
  let refused: string | null = null;
  function showWait(view: SessionView): void {
    const wait = waitOf(view);
    const key = wait === null ? null : `${wait.kind}:${wait.tool?.id ?? ""}:${view.total}`;
    // A wait before the first read of the session names no call yet; the choices are read once the session is read.
    if (key !== waitKey && (wait === null || view.session !== null)) {
      waitKey = key;
      choices = null;
      refused = null;
      // Every wait reads the choices: a wait that no call names, such as without the relay of the agents plugin, may still show a list.
      if (wait !== null) void readChoices(key);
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

  // The title of the tab, sent with tab.title when it changes, so the tab names the session that it follows and not the parameter tab.
  let titled: string | null = null;
  function sendTitle(view: SessionView): void {
    const text = tabTitle(view);
    if (text === null || text === titled) return;
    titled = text;
    port.call("tab.title", text as unknown as Record<string, unknown>).catch((reason) => {
      titled = null;
      failed(`tab.title: ${reason instanceof Error ? reason.message : String(reason)}`);
    });
  }

  function draw(view: SessionView): void {
    title.textContent = view.title ?? "에이전트 세션";
    sendTitle(view);
    state.textContent = programLabel(view);
    error.hidden = view.error === null;
    errorText.textContent = view.error ?? "";
    const runs = agentRuns(view);
    ended.hidden = runs;
    endedText.textContent = !view.paired ? "터미널 탭이 닫혔다. 대화는 마지막으로 읽은 데까지 보인다." : "에이전트가 끝났다. 터미널 탭에서 다시 시작하면 이어서 따라간다.";
    resume.hidden = runs || resumeOf(view.meta) === null;
    input.disabled = !view.paired;
    stop.hidden = stopRefused === tab || !runs || view.program?.state !== "working";
    observe(view);
    drawn.draw(view);
    markTerminal();
    restoreScroll();
    queue.tick();
    drawLine();
    drawChips();
    showWait(view);
    showPanel();
    // The lines under the conversation may have changed its room after the rows were drawn.
    drawn.follow();
    publish();
  }

  function markTerminal(): void {
    for (const id of terminal) {
      const row = conversation.querySelector<HTMLElement>(`[data-key="u:${CSS.escape(id)}"]`);
      if (row === null || row.dataset.source === "terminal") continue;
      row.dataset.source = "terminal";
      row.append(el("span", { class: "source" }, "터미널에서 입력"));
    }
  }

  // The saved state: read once at the start, written after each change.
  let saved: SavedState | null = null;
  let restored = false;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  function scrollState(): SavedState["scroll"] {
    if (conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 24) return { end: true };
    const top = conversation.scrollTop;
    const row = [...conversation.querySelectorAll<HTMLElement>("[data-key]")].find((element) => element.offsetTop + element.offsetHeight > top);
    return row === undefined ? { end: true } : { end: false, key: row.dataset.key!, offset: top - row.offsetTop };
  }
  function current(): SavedState {
    return { draft: input.value, panel: panelShown, cards: [...panelOpen], scroll: scrollState(), queue: queue.lines(), terminal: [...terminal].slice(-200), tab };
  }
  // A change of the draft or of the scroll place, which comes in bursts, is written saveDelay after the last one; every other change, such
  // as of the queue, the panel or the followed tab, is written at once with the pending ones, so a reload of the view right after it, which
  // ends the page without a warning, keeps it.
  function write(): void {
    port.call("tab.state.write", current() as unknown as Record<string, unknown>).catch((reason) => failed(`tab.state.write: ${reason instanceof Error ? reason.message : String(reason)}`));
  }
  function save(now = false): void {
    if (disposed || !restored) return;
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = null;
    if (now) {
      write();
      return;
    }
    saveTimer = setTimeout(() => {
      saveTimer = null;
      write();
    }, saveDelay);
  }
  // The scroll place of the saved state, applied once the conversation holds its row.
  function restoreScroll(): void {
    if (saved === null || saved.scroll.end) return;
    const { key, offset } = saved.scroll;
    const row = conversation.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    if (row === null) return;
    drawn.place(row.offsetTop + offset);
    saved = null;
  }
  const ready = port.call("tab.state.read", {}).then((value) => {
    if (value === null || typeof value !== "object") return;
    const state = value as Partial<SavedState>;
    if (typeof state.draft === "string" && input.value === "") {
      input.value = state.draft;
      send.dataset.params = JSON.stringify({ text: state.draft });
    }
    if (typeof state.panel === "boolean") panelShown = state.panel;
    if (Array.isArray(state.cards)) {
      panelOpen.clear();
      for (const key of state.cards) if (typeof key === "string") panelOpen.add(key);
      panelDrawn = null;
    }
    if (Array.isArray(state.terminal)) for (const id of state.terminal) if (typeof id === "string") terminal.add(id);
    if (Array.isArray(state.queue)) queue.restore(state.queue);
    if (typeof state.tab === "string" && state.tab !== "") pair(state.tab);
    if (state.scroll !== undefined && state.scroll !== null && typeof state.scroll === "object") saved = { ...current(), scroll: state.scroll } as SavedState;
    draw(follower.view());
  }).catch((reason) => failed(`tab.state.read: ${reason instanceof Error ? reason.message : String(reason)}`)).finally(() => { restored = true; });
  input.addEventListener("input", () => save());
  conversation.addEventListener("scroll", () => save());

  // The terminal tab whose turn agent-gui.stop interrupted: the agent put the interrupted prompt back into its input line, so the first
  // line after it clears that line with agents.session.clear before its submit. The clear belongs to that line (clearing): each try of the
  // line clears first, and a refused clear is a refused submit of the line, which stops it as stuck after its tries; the lines after it,
  // also the same text sent again, submit without a clear.
  let interrupted: string | null = null;
  let clearing: { line: object; tab: string } | null = null;
  const queue = createInputQueue({
    submit: async (text, line) => {
      const target = tab;
      if (interrupted === target) {
        interrupted = null;
        clearing = { line, tab: target };
      }
      if (clearing?.line === line && clearing.tab === target) {
        await port.call("agents.session.clear", { tab: target });
        clearing = null;
      }
      return port.call("agents.session.submit", { tab: target, text });
    },
    blocked: () => follower.view().program?.state === "blocked",
    changed: () => {
      drawChips();
      publish();
      save(true);
    },
  });
  const follower = createFollower({ port, tab, changed: draw });

  // Follows another terminal tab: its session is read from the start, and its prompts of the first read are history.
  function pair(next: string): void {
    if (next === tab) return;
    tab = next;
    seen = null;
    drawn.stick();
    follower.pair(next);
    follower.grid(grid);
    marked = false;
    markSeen();
    save(true);
  }

  // The seen mark (docs/spec/gui.md#seen): while the GUI tab is the shown tab of its card, an unread row of the followed tab in
  // agents.session.list is marked seen with agents.session.seen {tab}, once for each unread value, so the list of the agents plugin does
  // not keep a session unread that the person reads here.
  let rows: unknown = null;
  let marked = false;
  function markSeen(): void {
    const row = Array.isArray(rows) ? rows.find((entry) => entry !== null && typeof entry === "object" && entry.tab === tab) : undefined;
    if (row?.unread !== true) {
      marked = false;
      return;
    }
    const shown = surface !== undefined && findTab(grid, surface)?.entry.active === true;
    if (!shown || marked) return;
    marked = true;
    port.call("agents.session.seen", { tab }).catch((reason) => failed(`agents.session.seen: ${reason instanceof Error ? reason.message : String(reason)}`));
  }

  const stops = [
    port.watch("core.grid", (value) => {
      grid = value as Grid | null;
      follower.grid(value);
      markSeen();
    }),
    port.watch("agents.session.list", (value) => {
      rows = value;
      follower.rows(value);
      markSeen();
    }),
  ];

  return {
    commands: {
      "agent-gui.show": (params) => showGui(port, grid, params as { tab: string }),
      "agent-gui.tui": () => selectTui(port, grid, tab),
      "agent-gui.older": () => follower.older(),
      "agent-gui.reconnect": async () => {
        await follower.refresh();
        return { error: follower.view().error };
      },
      "agent-gui.send": async ({ text }) => {
        if (typeof text !== "string") throw new Error("text must be a text");
        const lines = queue.enqueue(text);
        // A send of the text of the input empties it; a send from elsewhere keeps the draft of the person.
        if (input.value.replace(/\s+/gu, " ").trim() === text.replace(/\s+/gu, " ").trim()) {
          input.value = "";
          send.dataset.params = JSON.stringify({ text: "" });
          save(true);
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
      "agent-gui.stop": async () => {
        const asked = tab;
        try {
          await port.call("agents.session.interrupt", { tab: asked });
        } catch (reason) {
          stopRefused = asked;
          if (asked === tab) stop.hidden = true;
          throw reason;
        }
        if (stopRefused === asked) stopRefused = null;
        interrupted = asked;
        return null;
      },
      "agent-gui.resume": async () => {
        const target = resumeOf(follower.view().meta);
        try {
          if (target === null) throw new Error("the GUI read no kind, session, folder and home of a session to resume");
          // The agents plugin opens the terminal tab of the resumed session and answers its card and tab.
          const reply = await port.call("agents.session.resume", { ...target });
          const next = reply?.tab;
          if (typeof next !== "string" || next === "") throw new Error("agents.session.resume answered no tab");
          pair(next);
          return { card: typeof reply.card === "string" ? reply.card : null, tab: next };
        } catch (reason) {
          follower.fail(`재개하지 못했다: ${reason instanceof Error ? reason.message : String(reason)}`);
          throw reason;
        }
      },
      "agent-gui.panel": async ({ open }) => {
        if (open !== undefined && typeof open !== "boolean") throw new Error("open must be true or false");
        panelShown = open ?? !panelShown;
        showPanel();
        save(true);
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
    ready,
    dispose() {
      // A draft or a scroll place that waits for its write is written before the page ends.
      if (saveTimer !== null) {
        clearTimeout(saveTimer);
        saveTimer = null;
        if (restored) write();
      }
      disposed = true;
      if (ticker !== null) clearInterval(ticker);
      queue.dispose();
      for (const stop of stops) stop();
      listeners.clear();
    },
  };
}
