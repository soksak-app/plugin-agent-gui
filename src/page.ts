// The page of the GUI over a terminal tab (docs/spec/gui.md): the header with the title and the program state, the conversation and the
// error line. It follows the session of its terminal tab, the tab of its start values, for as long as the overlay lives, and serves the
// commands of plugin.json; main.ts registers them with the view bridge.
import { el, control } from "./dom";
import { createFollower, type SessionView } from "./follow";
import { showOverlay } from "./overlay";
import { createInputQueue, type Line } from "./input-queue";
import { drawStatusLine, statusLine } from "./status-line";
import type { Port } from "./port";
import { CONVERSATION_CSS, createConversation } from "./conversation";
import { PANEL_CSS, drawPanel } from "./panel";
import { AGENT_APPS } from "./auto-gui";
import { joins, normalize } from "./input-queue";
import { WAIT_CSS, drawWait, refusalLine, waitOf, type Choice, type WaitKind } from "./wait";
import { resumeOf } from "./resume";
import { forPerson } from "./person";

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

/** Whether the terminal tab runs an agent app: false after the agent ended, when the shell or no program runs there. */
export function agentRuns(view: SessionView): boolean {
  return view.paired && typeof view.program?.app === "string" && Object.hasOwn(AGENT_APPS, view.program.app);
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
.read-error { padding: 4px 10px; color: #c0392b; font-size: 12px; display: flex; gap: 8px; align-items: center; }
.read-error button, .ended button { font: inherit; font-size: 12px; padding: 0 8px; }
.pending { padding: 4px 10px; font-size: 12px; opacity: .75; }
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

/** The warnings of a warning count: not read, read, or refused with the reason for the person. */
export type WarningsState = { phase: "idle" } | { phase: "open"; warnings: Array<{ category: string; text: string }> } | { phase: "failed"; reason: string };

// The refusals of agents.session.warnings as the person reads them; another refusal is shown with this tab for its identifier.
const WARNING_REFUSALS: Array<[RegExp, string]> = [
  [/ works; /u, "에이전트가 작업 중이다. 끝나면 다시 시도한다."],
  [/ waits for an answer/u, "에이전트가 답을 기다린다. 답한 뒤 다시 시도한다."],
  [/shows no input line/u, "화면에 입력 줄이 없다. 입력 줄이 보이면 다시 시도한다."],
  [/it shows no warning/u, "보일 경고가 없다."],
  [/screen changed/u, "화면이 바뀌었다. 다시 시도한다."],
  [/has no warnings panel/u, "이 에이전트는 경고 목록이 없다."],
];

/** The Korean label of a line of the input queue. */
export function lineLabel(line: Line): string {
  switch (line.state) {
    case "held": return line.reason === "blocked" ? "응답 대기 중 보류" : line.reason === null ? "보류" : `다시 시도: ${line.reason}`;
    case "injecting": return "입력 중";
    case "awaiting": return "대기열";
    case "stuck": return `멈춤: ${line.reason ?? ""}`;
  }
}

export function startPage({ port, root, tab, now = () => Date.now() }: {
  /** The terminal tab that the GUI covers, the tab of its start values. */
  port: Port; root: HTMLElement; tab: string; now?: () => number;
}): GuiPage {
  const listeners = new Set<(value: ViewStatus) => void>();
  // The warnings of each warning count, by the index of its item.
  const warnings = new Map<number, WarningsState>();

  const title = el("span", { class: "title" });
  const state = el("span", { class: "state" });
  // The stop button while the agent works. A refused agents.session.interrupt hides it until an interrupt succeeds.
  let stopRefused = false;
  const stop = control(el("button", { type: "button", title: "에이전트 중지", hidden: true }, "중지"), "agent-gui.stop", "agent-gui.stop");
  // The session panel: shown at the start, its cards of the environment and the usage open.
  let panelShown = true;
  const panelOpen = new Set(["environment", "usage"]);
  let panelDrawn: string | null = null;
  const waitCard = el("section", { class: "wait", "data-expose": "agent-gui.wait", hidden: true });
  const panel = el("aside", { class: "panel", "data-expose": "agent-gui.panel" });
  const panelToggle = control(el("button", { type: "button", title: "세션 패널" }, "패널"), "agent-gui.panel", "agent-gui.panel.toggle", { open: false });
  const errorText = el("span", { class: "text" });
  const reread = control(el("button", { type: "button" }, "다시 읽기"), "agent-gui.reconnect", "agent-gui.reconnect");
  // The line of a refused read; its class is its own, so no row of the conversation takes its style.
  const error = el("div", { class: "read-error", hidden: true }, errorText, reread);
  // The line of a session that the agents plugin has not read yet, which is no error.
  const pending = el("div", { class: "pending", hidden: true }, "에이전트가 아직 세션을 기록하지 않았다. 기록이 생기면 대화를 보인다.");
  // The line of an ended agent; the GUI follows the tab again when an agent runs there again.
  const endedText = el("span", {});
  // 재개 resumes the session of the last meta values in the terminal tab, at the prompt of its shell.
  const resume = control(el("button", { type: "button", hidden: true }, "재개"), "agent-gui.resume", "agent-gui.ended.resume");
  const ended = el("div", { class: "ended", "data-expose": "agent-gui.ended", hidden: true }, endedText, resume,
    control(el("button", { type: "button" }, "터미널 보기"), "agent-gui.tui", "agent-gui.ended.terminal"));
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
  root.append(el("style", {}, PAGE_CSS + CONVERSATION_CSS + PANEL_CSS + WAIT_CSS), el("div", { class: "gui" }, el("header", { class: "head" }, title, state, panelToggle), ended, error, pending, el("div", { class: "body" }, conversation, panel), waitCard,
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

  // The end of the items that the queue has seen; the prompts after it are new. An agent that ends forgets it, so the first read of the
  // agent that starts again in the tab, also of the same session, is history.
  let seen: { session: string | null; end: number } | null = null;
  function observe(view: SessionView): void {
    if (!agentRuns(view)) {
      seen = null;
      return;
    }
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
    });
  }

  // The choices of the wait, read again when the wait changes: another call, another kind or new items.
  let waitKey: string | null = null;
  let choices: Choice[] | null = null;
  let refused: string | null = null;
  // The line of a refused answer, until the next answer or the next wait.
  let answerRefused: string | null = null;
  function showWait(view: SessionView): void {
    const wait = waitOf(view);
    const key = wait === null ? null : `${wait.kind}:${wait.tool?.id ?? ""}:${view.total}`;
    // A wait before the first read of the session names no call yet; the choices are read once the session is read, or once the agents
    // plugin answered that it has no session to read yet, such as for a question that the agent app asks before it writes its session.
    if (key !== waitKey && (wait === null || view.session !== null || view.pending === true)) {
      waitKey = key;
      choices = null;
      refused = null;
      answerRefused = null;
      // Every wait reads the choices: a wait that no call names, such as without the relay of the agents plugin, may still show a list.
      if (wait !== null) void readChoices(key);
    }
    drawWait(waitCard, wait, choices, refused, answerRefused);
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
    drawWait(waitCard, waitOf(follower.view()), choices, refused, answerRefused);
  }

  function draw(view: SessionView): void {
    title.textContent = view.title ?? "에이전트 세션";
    state.textContent = programLabel(view);
    error.hidden = view.error === null;
    // The error line speaks to the person: a refused read says so, and a refusal of a command, such as a resume, has its own words.
    errorText.textContent = view.error === null ? "" : view.errorOf === "command" ? forPerson(view.error) : `세션을 읽지 못했다: ${forPerson(view.error)}`;
    const runs = agentRuns(view);
    pending.hidden = !(runs && view.pending === true);
    // A refused interrupt belongs to the agent that refused it: an agent that starts again in the tab shows the button again.
    if (!runs) stopRefused = false;
    ended.hidden = runs;
    endedText.textContent = !view.paired ? "창에 터미널 탭이 없다. 대화는 마지막으로 읽은 데까지 보인다." : "에이전트가 끝났다. 이 탭에서 다시 시작하거나 재개하면 이어서 따라간다.";
    resume.hidden = runs || resumeOf(view.meta) === null;
    input.disabled = !view.paired;
    stop.hidden = stopRefused || !runs || view.program?.state !== "working";
    observe(view);
    drawn.draw(view);
    markTerminal();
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

  // Whether agent-gui.stop interrupted the turn: the agent put the interrupted prompt back into its input line, so the first line after
  // it clears that line with agents.session.clear before its submit. The clear belongs to that line (clearing): each try of the line
  // clears first, and a refused clear is a refused submit of the line, which stops it as stuck after its tries; the lines after it, also
  // the same text sent again, submit without a clear.
  let interrupted = false;
  let clearing: object | null = null;
  const queue = createInputQueue({
    submit: async (text, line) => {
      if (interrupted) {
        interrupted = false;
        clearing = line;
      }
      if (clearing === line) {
        await port.call("agents.session.clear", { tab });
        clearing = null;
      }
      return port.call("agents.session.submit", { tab, text });
    },
    blocked: () => follower.view().program?.state === "blocked",
    changed: () => {
      drawChips();
      publish();
    },
  });
  const follower = createFollower({ port, tab, changed: draw });

  const stops = [
    port.watch("core.grid", (value) => follower.grid(value)),
    port.watch("agents.session.list", (value) => follower.rows(value)),
  ];

  // The question that the GUI shows, as the agents plugin read it from the screen; null while it read none.
  const expectOf = (): { title: string | null; question: string | null } | null => {
    const wait = follower.view().meta?.wait ?? null;
    return wait === null || wait === undefined || (wait.title === undefined && wait.question === undefined) ? null : { title: wait.title ?? null, question: wait.question ?? null };
  };
  // Runs an answer; a refusal is the line of the card for the person, and a question that changed or a choice that the screen does not show
  // reads the session and the choices again.
  async function answered(call: () => Promise<unknown>): Promise<null> {
    try {
      await call();
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : String(reason);
      answerRefused = refusalLine(text);
      if (/changed before the answer|has no choice \d+|choice \d+ of tab \S+ reads/u.test(text)) {
        choices = null;
        void readChoices(waitKey);
        void follower.refresh();
      }
      drawWait(waitCard, waitOf(follower.view()), choices, refused, answerRefused);
      throw reason;
    }
    answerRefused = null;
    // The screen may ask the next question of the same call; the choices are read again.
    choices = null;
    void readChoices(waitKey);
    return null;
  }

  return {
    commands: {
      // The terminal of the tab: the GUI hides itself over its tab, as the toggle of core does.
      "agent-gui.tui": () => showOverlay(port, tab, false),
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
        }
        return lines;
      },
      "agent-gui.queue.remove": async ({ index }) => queue.remove(index),
      // The warnings of a warning count, read through agents.session.warnings, which reads the warnings panel of the agent app in the
      // terminal tab; open false folds them again.
      "agent-gui.warnings": async ({ index, open }) => {
        const view = follower.view();
        const item = Number.isInteger(index) ? view.items[index - view.start] : undefined;
        if (item?.kind !== "system" || item.subtype !== "warning" || typeof item.data?.count !== "number") throw new Error(`item ${index} is no warning count`);
        let state: WarningsState;
        if (open === false) state = { phase: "idle" };
        else {
          try {
            const reply = await port.call("agents.session.warnings", { tab });
            state = { phase: "open", warnings: (Array.isArray(reply?.warnings) ? reply.warnings : []).map((warning: any) => ({ category: String(warning?.category ?? ""), text: String(warning?.text ?? "") })) };
          } catch (reason) {
            const text = reason instanceof Error ? reason.message : String(reason);
            state = { phase: "failed", reason: WARNING_REFUSALS.find(([pattern]) => pattern.test(text))?.[1] ?? forPerson(text) };
          }
        }
        warnings.set(index, state);
        return state;
      },
      "agent-gui.answer": async ({ index, text }) => {
        if (!Number.isInteger(index)) throw new Error("index must be the index of a choice");
        const screen = expectOf();
        // With the question that the agents plugin read from the screen, the answer names it, so a question that changed is refused.
        return answered(() => screen !== null
          ? port.call("agents.session.respond", { tab, action: "choose", index, ...(text === undefined ? {} : { text }), expect: screen })
          : port.call("agents.session.answer", text === undefined ? { tab, index } : { tab, index, text }));
      },
      "agent-gui.respond": async ({ action, index, text, key }) => {
        if (typeof action !== "string" || action === "") throw new Error("action must name an action of the question");
        const params: Record<string, unknown> = { tab, action };
        if (index !== undefined) params.index = index;
        if (text !== undefined) params.text = text;
        if (key !== undefined) params.key = key;
        const screen = expectOf();
        if (screen !== null) params.expect = screen;
        return answered(() => port.call("agents.session.respond", params));
      },
      "agent-gui.stop": async () => {
        try {
          await port.call("agents.session.interrupt", { tab });
        } catch (reason) {
          stopRefused = true;
          stop.hidden = true;
          throw reason;
        }
        stopRefused = false;
        interrupted = true;
        return null;
      },
      "agent-gui.resume": async () => {
        const target = resumeOf(follower.view().meta);
        try {
          if (target === null) throw new Error("the GUI read no kind, session, folder and home of a session to resume");
          // The agents plugin types the resume at the prompt of the shell of the tab and answers its card and the tab, where the agent
          // starts again; the GUI keeps following the tab and the end of its conversation.
          const reply = await port.call("agents.session.resume", { ...target, tab });
          if (reply?.tab !== tab) throw new Error(`agents.session.resume answered the tab ${JSON.stringify(reply?.tab ?? null)}, not ${tab}`);
          drawn.stick();
          return { card: typeof reply.card === "string" ? reply.card : null, tab };
        } catch (reason) {
          follower.fail(`재개하지 못했다: ${reason instanceof Error ? reason.message : String(reason)}`);
          throw reason;
        }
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
