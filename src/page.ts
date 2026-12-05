// The page of the GUI over a terminal tab (docs/spec/gui.md): it composes the components of src/components.ts, which draw with the view
// component kit of core, into the frame, follows the session of its terminal tab, the tab of its start values, for as long as the overlay
// lives, keeps its overlay state (the draft, the queue, the panel and the folds) and serves the commands of plugin.json; main.ts registers
// them with the view bridge. The page creates no element of its own.
import type { Kit, Tone } from "@soksak/plugin-api/ui";
import { createComponents, type ComposerParts, type Mark, type StatusView } from "./components";
import { Styles } from "./components-style";
import { createConversation, type WarningsState } from "./conversation";
import { createFollower, type SessionView } from "./follow";
import { createInputQueue, joins, normalize, type Line } from "./input-queue";
import { showOverlay } from "./overlay";
import { OPEN_CARDS, panelCards } from "./panel";
import { forPerson } from "./person";
import type { Port } from "./port";
import { resumeOf } from "./resume";
import { statusLine, type StatusLine } from "./status-line";
import { AGENT_APPS } from "./auto-gui";
import { refusalLine, waitOf, waitView, type Choice, type WaitKind } from "./wait";
import { tokens } from "./verbs";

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

/**
 * The overlay state of the GUI (docs/spec/gui.md#overlay-state), format 2: what a reloaded view shows again. Format 1 recorded marks of
 * prompts typed in the terminal that a reloaded view gave its history; core refuses a state of it, and the GUI drops it.
 */
export interface SavedState {
  draft: string;
  queue: Line[];
  panel: boolean | null;
  folds: Array<[string, boolean]>;
  terminal: string[];
}

export interface GuiPage {
  commands: Record<string, (params: Record<string, any>) => Promise<unknown>>;
  status(): ViewStatus;
  subscribe(listener: (value: ViewStatus) => void): () => void;
  view(): SessionView;
  /** Resolves when the overlay state was read and applied. */
  ready: Promise<void>;
  dispose(): void;
}

/** Whether the terminal tab runs an agent app: false after the agent ended, when the shell or no program runs there. */
export function agentRuns(view: SessionView): boolean {
  return view.paired && typeof view.program?.app === "string" && Object.hasOwn(AGENT_APPS, view.program.app);
}

/** The Badge of the program state of the terminal tab. */
export function programMark(view: SessionView): Mark {
  if (!view.paired) return { text: "터미널 탭 없음", tone: "neutral" };
  if (!agentRuns(view)) return { text: "에이전트 끝남", tone: "neutral" };
  switch (view.program?.state) {
    case "working": return { text: "작업 중", tone: "acc" };
    case "blocked": return { text: "응답 필요", tone: "warn" };
    case "error": return { text: "오류", tone: "err" };
    default: return { text: "대기", tone: "neutral" };
  }
}

/** The name of the agent of the view, as the person types it: claude or codex. */
// The refusal of the read of the screen of the tab (agents A155-2, meta.screenError) as the person reads it: a tab that its card has not
// shown since the window loaded has no mounted terminal, which showing the tab mounts.
function screenLine(error: string | null): string | null {
  if (typeof error !== "string" || error === "") return null;
  if (/ is not mounted\b/u.test(error)) return "창을 다시 불러온 뒤 이 터미널 탭이 아직 보이지 않아 화면을 읽지 못했다. 터미널 탭을 한 번 보이면 읽는다.";
  return `화면을 읽지 못했다: ${forPerson(error)}`;
}

function agentName(view: SessionView): string {
  return view.program?.app === "codex" || view.kind === "codex" ? "codex" : "claude";
}

// The refusals of agents.session.warnings as the person reads them; another refusal is shown with this tab for its identifier.
const WARNING_REFUSALS: Array<[RegExp, string]> = [
  [/ works; /u, "에이전트가 작업 중이다. 끝나면 다시 시도한다."],
  [/ waits for an answer/u, "에이전트가 답을 기다린다. 답한 뒤 다시 시도한다."],
  [/shows no input line/u, "화면에 입력 줄이 없다. 입력 줄이 보이면 다시 시도한다."],
  [/it shows no warning/u, "보일 경고가 없다."],
  [/screen changed/u, "화면이 바뀌었다. 다시 시도한다."],
  [/has no warnings panel/u, "이 에이전트는 경고 목록이 없다."],
];

// The reasons of the input queue as the person reads them; a refused submit is shown with this tab for the identifier of the tab.
const LINE_REASONS: Record<string, string> = {
  "the agent did not take the line": "에이전트가 받지 않았다",
  "the view ended while the line was typed": "보내는 중에 GUI 가 다시 열렸다",
};
const reasonOf = (reason: string | null) => (reason === null ? "" : LINE_REASONS[reason] ?? forPerson(reason));

/** The Korean label of a line of the input queue. */
export function lineLabel(line: Line): string {
  switch (line.state) {
    case "held": return line.reason === "blocked" ? "응답 대기 중 보류" : line.reason === null ? "보류" : `다시 시도: ${reasonOf(line.reason)}`;
    case "injecting": return "입력 중";
    case "awaiting": return "대기열";
    case "stuck": return `멈춤: ${reasonOf(line.reason)}`;
  }
}

/** The parts of the status line as the footer shows them. */
export function statusView(line: StatusLine): StatusView {
  const tones: Record<StatusLine["state"], Tone> = { working: "acc", blocked: "warn", idle: "neutral", none: "neutral" };
  const parts: StatusView["parts"] = [];
  if (line.tokens !== null) {
    parts.push({ key: "context", text: `${tokens(line.tokens)} · ${line.percent}%`, title: `${line.tokens.toLocaleString("en-US")} / ${line.window.toLocaleString("en-US")} 토큰${line.assumed ? " (창 크기를 알리지 않아 200k 기준)" : ""}` });
  }
  if (line.mode !== null) parts.push({ key: "mode", text: line.mode, title: line.modeId });
  if (line.model !== null) parts.push({ key: "model", text: line.model, title: null });
  if (line.effort !== null) parts.push({ key: "effort", text: `추론 ${line.effort}`, title: "추론 노력" });
  if (line.usage !== null) {
    const text = [...line.usage.windows.map((entry) => `${entry.label} ${entry.left}% 남음`), ...(line.usage.plan === null ? [] : [line.usage.plan])].join(" · ");
    const title = line.usage.windows.filter((entry) => entry.resets !== null).map((entry) => `${entry.label} 초기화 ${entry.resets}`).join(", ");
    parts.push({ key: "usage", text, title: title === "" ? null : title });
  }
  if (line.tasks > 0) parts.push({ key: "tasks", text: `백그라운드 ${line.tasks}`, title: null });
  return { state: { text: line.elapsed === null ? line.label : `${line.label} · ${line.elapsed}`, tone: tones[line.state] }, parts };
}

/** The milliseconds after the last change of the draft before the overlay state is written. */
const DRAFT_DELAY = 300;
/** The milliseconds after the last edit of the field before the draft replaces the input line of the terminal. */
const DRAFT_SHARE = 400;

// The refusals of agents.session.draft as the person reads them; another refusal is shown with this tab for the identifier of the tab.
function draftRefusal(text: string): string {
  if (/ shows a question; answer it before the draft$/u.test(text)) return "질문에 먼저 답해야 초안을 터미널에 넣는다.";
  const changed = / changed: it reads (".*")$/u.exec(text);
  if (changed !== null) return `터미널의 입력 줄이 바뀌었다: ${JSON.parse(changed[1]) as string}`;
  if (/, not the draft$/u.test(text)) return "터미널이 초안을 받지 않았다.";
  if (/codex works, and Ctrl\+C would stop its turn$/u.test(text)) return "codex 가 일하는 동안에는 입력 줄을 바꾸지 않는다.";
  return forPerson(text);
}

export function startPage({ port, ui, root, tab, now = () => Date.now(), wide = () => (typeof window === "undefined" ? true : window.innerWidth >= 720) }: {
  /** The terminal tab that the GUI covers, the tab of its start values. */
  port: Port; ui: Kit; root: HTMLElement; tab: string; now?: () => number;
  /** Whether the view is wide enough to show the panel beside the conversation at the start. */
  wide?: () => boolean;
}): GuiPage {
  const c = createComponents(ui);
  const listeners = new Set<(value: ViewStatus) => void>();
  // The warnings of each warning count, by the index of its item.
  const warnings = new Map<number, WarningsState>();
  // The fold state that the person set, by the key of the fold; a fold that the person has not touched has its default.
  const folds = new Map<string, boolean>();
  // The user items of prompts typed in the terminal tab while the GUI followed it.
  const terminal = new Set<string>();
  // The stop button while the agent works. A refused agents.session.interrupt hides it until an interrupt succeeds.
  let stopRefused = false;
  // Whether the person showed or hid the panel; null while the width of the view decides it.
  let panelChoice: boolean | null = null;
  const panelShown = () => panelChoice ?? wide();
  let draft = "";

  const frame = c.Frame();
  (root.ownerDocument.head ?? root).append(Styles());
  root.append(frame.root);
  const composer: ComposerParts = c.Composer({ draft, typed: (text) => { draft = text; save(); shareDraft(); } });
  const footChips = { key: "", node: c.QueueChips([]) };
  const footLine = { key: "", node: c.StatusLine({ state: { text: "대기", tone: "neutral" }, parts: [] }) };
  frame.foot.append(footLine.node, footChips.node, composer.node);
  const conversation = createConversation(c, frame.conversation, frame.column, {
    fold: (key, folded) => ({ key, folded: folds.get(key) ?? folded }),
    folds: () => folds,
    terminal,
    warnings: (index) => warnings.get(index) ?? { phase: "idle" },
  });

  // The parts that are drawn again only when what they show changed, so a control that stays keeps its element.
  const memo = new Map<string, { key: string; node: Node[] }>();
  function once(slot: string, key: unknown, build: () => Node[]): Node[] {
    const text = JSON.stringify(key);
    const entry = memo.get(slot);
    if (entry !== undefined && entry.key === text) return entry.node;
    const node = build();
    memo.set(slot, { key: text, node });
    return node;
  }
  const setChildren = (parent: Element, nodes: Node[]) => {
    const current = [...parent.childNodes];
    if (current.length !== nodes.length || current.some((child, index) => child !== nodes[index])) parent.replaceChildren(...nodes);
  };

  const status = (): ViewStatus => {
    const view = follower.view();
    return {
      tab, paired: view.paired, session: view.session, title: view.title, program: view.program?.state ?? null,
      from: view.start, total: view.total, queue: queue.lines(), wait: waitOf(view)?.kind ?? null, panel: panelShown() && panelCards(view.meta).length > 0, error: view.error,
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
    const short = (text: string) => (text.length > 40 ? `${text.slice(0, 39)}…` : text);
    const chips = [
      ...lines.map((entry, index) => ({ text: `${short(entry.text)} · ${lineLabel(entry)}`, state: entry.state, index: entry.state === "held" || entry.state === "stuck" ? index : null, title: entry.text })),
      ...queued.map((text) => ({ text: `${short(text)} · 에이전트 대기열`, state: "agent", index: null, title: text })),
    ];
    const key = JSON.stringify(chips);
    if (key === footChips.key) return;
    const node = c.QueueChips(chips);
    footChips.node.replaceWith(node);
    Object.assign(footChips, { key, node });
  }

  let ticker: ReturnType<typeof setInterval> | null = null;
  function drawLine(): void {
    const value = statusLine(follower.view(), now());
    const view = statusView(value);
    const key = JSON.stringify(view);
    if (key !== footLine.key) {
      const node = c.StatusLine(view);
      footLine.node.replaceWith(node);
      Object.assign(footLine, { key, node });
    }
    // The elapsed time of a working turn advances each second; the program state ends the ticker.
    // timer: time input since the program state working: the elapsed time of the turn is the time itself, which no event announces.
    if (value.state === "working" && ticker === null) ticker = setInterval(drawLine, 1000);
    if (value.state !== "working" && ticker !== null) {
      clearInterval(ticker);
      ticker = null;
    }
  }

  // The end of the items that the queue has seen; the prompts after it are new. An agent that ends forgets it, so the first read of the
  // agent that starts again in the tab, also of the same session, is history.
  let seen: { session: string | null; end: number } | null = null;
  // The user items that the GUI has drawn: a prompt that it drew before is no prompt typed now, also when the agents plugin reads its session
  // again after a resume, empty first and then with its history.
  const known = new Set<string>();
  // The time at which the view started: a prompt written before it, such as the history that a reloaded view reads, was not typed now.
  const started = now();
  // Whether the agent ran at the last draw, so its end is taken once.
  let ran = false;
  function observe(view: SessionView): void {
    if (!agentRuns(view)) {
      // The agent ended: the lines that were typed before its end reached it.
      if (ran) queue.ended();
      ran = false;
      seen = null;
      return;
    }
    ran = true;
    const end = view.start + view.items.length;
    // The first read of a session is history: also a session of another identifier, such as the one that a resume writes with the prompts of
    // the session that it resumes, whose prompts the person did not type now.
    const from = seen === null || seen.session !== view.session ? end : seen.end;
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
        else if (item.command === null && !known.has(item.id) && !terminal.has(item.id) && !(Date.parse(item.time) < started)) {
          terminal.add(item.id);
          save(true);
        }
      }
    }
    for (const item of view.items) if (item?.kind === "user") known.add(item.id);
    seen = { session: view.session, end };
    // The screen decides whether the agent passed a typed line by: the program state of the tab, the box of the screen and the input line,
    // which the agents plugin reads after each change of the screen.
    const screen = { working: view.program?.state === "working", box: view.program?.state === "blocked" || waitOf(view) !== null, input: view.meta?.input?.text ?? null };
    queue.observe({ prompts, queued: view.meta?.queue ?? [], screen });
  }

  function drawPanel(view: SessionView): boolean {
    const cards = panelCards(view.meta);
    const shown = panelShown() && cards.length > 0;
    frame.panel.hidden = !shown;
    if (shown) {
      const keys = cards.map((card) => `panel:${card.key}`);
      setChildren(frame.panel, once("panel", [cards, keys.map((key) => folds.get(key))], () =>
        cards.map((card) => c.PanelCard(card, { key: `panel:${card.key}`, folded: folds.get(`panel:${card.key}`) ?? !OPEN_CARDS.has(card.key) }))));
    }
    return cards.length > 0;
  }

  // The choices of the wait, read again when the wait changes: another call, another kind, another question or new items.
  let waitKey: string | null = null;
  let choices: Choice[] | null = null;
  let refused: string | null = null;
  // The line of a refused answer, until the next answer or the next wait.
  let answerRefused: string | null = null;
  // The values of the fields of a form that the person set, by label, until the next wait.
  const formValues = new Map<string, string | boolean>();
  function waitNode(view: SessionView): HTMLElement | null {
    const wait = waitOf(view);
    const key = wait === null ? null : `${wait.kind}:${wait.tool?.id ?? ""}:${view.total}:${wait.relayed?.title ?? ""}:${wait.relayed?.question ?? ""}`;
    // A wait before the first read of the session names no call yet; the choices are read once the session is read, or once the agents
    // plugin answered that it has no session to read yet, such as for a question that the agent app asks before it writes its session.
    if (key !== waitKey && (wait === null || view.session !== null || view.pending === true)) {
      waitKey = key;
      choices = null;
      refused = null;
      answerRefused = null;
      formValues.clear();
      // Every wait reads the choices: a wait that no call names may still show a list.
      if (wait !== null) void readChoices(key);
    }
    if (wait === null) return null;
    const card = waitView(wait, choices, refused, answerRefused, formValues);
    return once("wait", card, () => [c.WaitCard(card)])[0] as HTMLElement;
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
    draw(follower.view());
  }

  function draw(view: SessionView): void {
    const runs = agentRuns(view);
    // A refused interrupt belongs to the agent that refused it: an agent that starts again in the tab shows the button again.
    if (!runs) stopRefused = false;
    const hasPanel = drawPanel(view);
    const title = view.title ?? agentName(view);
    setChildren(frame.head, once("head", [title, programMark(view), hasPanel ? panelShown() : null], () => c.Head({ title, state: programMark(view), panel: hasPanel ? { open: panelShown() } : null })));
    // The lines under the header: a refused read or command, a session not written yet, an ended agent.
    const errorWords = view.error === null ? null : view.errorOf === "command" ? forPerson(view.error) : `세션을 읽지 못했다: ${forPerson(view.error)}`;
    const wait = waitOf(view);
    // A session that the agents plugin has not read yet, or a tab that it does not follow yet, such as right after a reload of the window
    // while the agent runs on: the pending line, unless the agents plugin read a question of the screen, which the card shows.
    const pending = runs && view.pending === true && !(typeof wait?.relayed?.title === "string" && wait.relayed.title !== "");
    const ended = runs ? null : view.paired ? "에이전트가 끝났다. 이 탭에서 다시 시작하거나 재개하면 이어서 따라간다." : "창에 터미널 탭이 없다. 대화는 마지막으로 읽은 데까지 보인다.";
    const resumable = !runs && resumeOf(view.meta) !== null;
    const screenWords = runs ? screenLine(view.meta?.screenError ?? null) : null;
    setChildren(frame.lines, once("lines", [errorWords, view.errorOf, pending, ended, resumable, screenWords], () => [
      ...(errorWords === null ? [] : [c.ErrorLine(view.errorOf === "command" ? "실패" : "읽기 실패", errorWords)]),
      ...(screenWords === null ? [] : [c.ScreenLine(screenWords)]),
      ...(pending ? [c.PendingLine()] : []),
      ...(ended === null ? [] : [c.EndedLine(ended, resumable)]),
    ]));
    composer.input.disabled = !view.paired;
    composer.send.disabled = !view.paired;
    composer.stop.hidden = stopRefused || !runs || view.program?.state !== "working";
    observe(view);
    takeLine(view);
    // The empty state states only what the GUI knows: a question of the screen before the session, or a session that the agents plugin read
    // and that holds no item.
    // A menu or a form of an MCP server is no start question: its card speaks for itself.
    const startQuestion = wait !== null && wait.relayed?.kind !== "mcp" && wait.relayed?.kind !== "elicitation";
    // A screen that the agents plugin cannot read may show a question: no empty state claims what it shows.
    const screenKnown = typeof view.meta?.screenError !== "string" || view.meta.screenError === "";
    const empty = view.items.length === 0 && view.start === 0 && runs && screenKnown && (startQuestion || (wait === null && view.session !== null && view.pending !== true && view.error === null))
      ? once("empty", [agentName(view), wait !== null], () => [c.Empty(wait !== null ? `${agentName(view)}가 시작 질문에 답을 기다린다.` : `${agentName(view)}가 첫 입력을 기다린다.`)])[0] as HTMLElement
      : null;
    conversation.draw(view, [empty, waitNode(view)]);
    queue.tick();
    drawLine();
    drawChips();
    // The lines under the conversation may have changed its room after the rows were drawn.
    conversation.follow();
    publish();
  }

  // The draft shared with the input line of the terminal (agents A154): seen_line is the text of the input line that the GUI read last, null
  // while the terminal shows a question or no input line; an edit of the field replaces the input line DRAFT_SHARE after the last one.
  let seen_line: string | null = null;
  let shareTimer: ReturnType<typeof setTimeout> | null = null;
  let sharing = false;
  const flat = (text: string) => text.replace(/\s+/gu, " ").trim();
  function shareDraft(): void {
    if (shareTimer !== null) clearTimeout(shareTimer);
    // timer: coalesce after the input event of the field: one replacement of the input line for a burst of keys, not one per key.
    shareTimer = setTimeout(() => { shareTimer = null; void sendDraft(); }, DRAFT_SHARE);
  }
  async function sendDraft(): Promise<void> {
    if (!agentRuns(follower.view()) || seen_line === null || flat(draft) === flat(seen_line)) return;
    sharing = true;
    try {
      const reply = await port.call("agents.session.draft", { tab, text: draft, expect: { text: seen_line } });
      seen_line = typeof reply?.text === "string" ? reply.text : draft;
      composer.note(null);
    } catch (reason) {
      const text = reason instanceof Error ? reason.message : String(reason);
      const changed = / changed: it reads (".*")$/u.exec(text);
      if (changed !== null) seen_line = JSON.parse(changed[1]) as string;
      composer.note(draftRefusal(text));
    } finally {
      sharing = false;
    }
  }
  // Shows the input line of the terminal in the field while the person is not in it; a draft of several lines of the GUI, which the screen
  // reads with spaces, stays.
  function takeLine(view: SessionView): void {
    const line = agentRuns(view) ? view.meta?.input : undefined;
    if (line === undefined) return;
    if (line === null) {
      seen_line = null;
      // A box that stands in place of the input line, such as the menu that /mcp opens, took the command line.
      if (waitOf(view)?.relayed != null) queue.commandsTaken();
      return;
    }
    seen_line = line.text;
    if (line.text === "") queue.commandsTaken();
    if (composer.focused() || shareTimer !== null || sharing || !restored || flat(composer.input.value) === flat(line.text)) return;
    composer.input.value = line.text;
    composer.fit();
    draft = line.text;
    save();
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
      // The input line holds the draft that the GUI shared, or that the person typed in the terminal: it is cleared before the submit.
      if (seen_line !== null && seen_line !== "") clearing = line;
      if (clearing === line) {
        await port.call("agents.session.clear", { tab });
        clearing = null;
        seen_line = "";
      }
      return port.call("agents.session.submit", { tab, text });
    },
    // A box of the screen holds the lines also while the program state stays idle, as claude keeps it under the menus of /mcp.
    blocked: () => follower.view().program?.state === "blocked" || waitOf(follower.view()) !== null,
    changed: () => {
      drawChips();
      publish();
      save(true);
    },
  });
  const follower = createFollower({ port, tab, changed: draw });

  // The overlay state: read once at the start, written after each change. A change of the draft, which comes in bursts, is written
  // DRAFT_DELAY after the last one; every other change at once with the pending ones, because a reload of the view ends the page without a
  // warning.
  let restored = false;
  let disposed = false;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const current = (): SavedState => ({ draft, queue: queue.lines(), panel: panelChoice, folds: [...folds], terminal: [...terminal].slice(-200) });
  const write = () => {
    port.call("overlay.state.write", current()).catch((reason) => void port.call("runtime.error", { where: "overlay state", text: reason instanceof Error ? reason.message : String(reason) }).catch(() => {}));
  };
  function save(now = false): void {
    if (disposed || !restored) return;
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = null;
    if (now) write();
    // timer: coalesce after the input event of the field: one write of the overlay state for a burst of draft changes.
    else saveTimer = setTimeout(() => { saveTimer = null; write(); }, DRAFT_DELAY);
  }
  const ready = port.call("overlay.state.read", null).then((value) => {
    if (value === null || typeof value !== "object") return;
    const state = value as Partial<SavedState>;
    if (typeof state.draft === "string" && composer.input.value === "") {
      draft = state.draft;
      composer.input.value = state.draft;
      composer.fit();
    }
    if (typeof state.panel === "boolean") panelChoice = state.panel;
    if (Array.isArray(state.folds)) for (const entry of state.folds) if (Array.isArray(entry) && typeof entry[0] === "string" && typeof entry[1] === "boolean") folds.set(entry[0], entry[1]);
    if (Array.isArray(state.terminal)) for (const id of state.terminal) if (typeof id === "string") terminal.add(id);
    if (Array.isArray(state.queue)) queue.restore(state.queue);
    draw(follower.view());
  }).catch((reason) => {
    const text = reason instanceof Error ? reason.message : String(reason);
    // A state of an older format may hold marks that its build recorded wrongly: it is dropped, and the next change writes the state anew.
    if (/ state format \S+ is not \S+$/u.test(text)) return;
    follower.fail(`보관한 상태를 읽지 못했다: ${forPerson(text)}`);
  }).finally(() => { restored = true; });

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
      draw(follower.view());
      throw reason;
    }
    answerRefused = null;
    // The session, its wait and the choices are read again; a box that the screen draws later, such as the sign-in box after the menu of
    // /mcp, changes the wait of the row of agents.session.list, which reads them again.
    choices = null;
    void readChoices(waitKey);
    void follower.refresh();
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
      // Sends the text, or the text of the input without one, as a line of the input queue.
      "agent-gui.send": async ({ text }) => {
        const line = text === undefined ? composer.input.value : text;
        if (typeof line !== "string") throw new Error("text must be a text");
        if (line.trim() === "") throw new Error("the input holds no text to send");
        const lines = queue.enqueue(line);
        // A send of the text of the input empties it; a send from elsewhere keeps the draft of the person.
        if (normalize(composer.input.value) === normalize(line)) {
          if (shareTimer !== null) clearTimeout(shareTimer);
          shareTimer = null;
          composer.input.value = "";
          composer.fit();
          draft = "";
          save(true);
        }
        return lines;
      },
      // Keeps the text of the input as the draft of the overlay state.
      "agent-gui.draft": async ({ text }) => {
        if (typeof text !== "string") throw new Error("text must be a text");
        draft = text;
        save(true);
        return null;
      },
      "agent-gui.queue.remove": async ({ index }) => queue.remove(index),
      // Copies a text, such as an address of a wait, to the clipboard.
      "agent-gui.copy": async ({ text }) => {
        if (typeof text !== "string" || text === "") throw new Error("text must be a text");
        await port.call("runtime.clipboard.writeText", text);
        return null;
      },
      // Keeps the value of a field of the form of the wait; agent-gui.respond {action: "form"} sends the values.
      "agent-gui.form.value": async ({ label, value }) => {
        if (typeof label !== "string" || label === "") throw new Error("label must name a field");
        if (typeof value !== "string" && typeof value !== "boolean") throw new Error("value must be a text or a boolean");
        if (value === "") formValues.delete(label);
        else formValues.set(label, value);
        draw(follower.view());
        return { label, value };
      },
      // Folds or unfolds a fold of the conversation or of the panel, and keeps its state.
      "agent-gui.fold": async ({ key, folded }) => {
        if (typeof key !== "string" || key === "") throw new Error("key must name a fold");
        if (typeof folded !== "boolean") throw new Error("folded must be true or false");
        folds.set(key, folded);
        for (const section of root.querySelectorAll<HTMLElement>("[data-fold]")) if (section.dataset.fold === key) ui.setFolded(section, folded);
        save(true);
        return { key, folded };
      },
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
        draw(follower.view());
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
      "agent-gui.respond": async ({ action, index, text, key, submit }) => {
        if (typeof action !== "string" || action === "") throw new Error("action must name an action of the question");
        const params: Record<string, unknown> = { tab, action };
        if (index !== undefined) params.index = index;
        if (text !== undefined) params.text = text;
        if (key !== undefined) params.key = key;
        // A form sends the values that the person set in its fields.
        if (action === "form") {
          if (submit !== "accept" && submit !== "decline") throw new Error("submit must be accept or decline");
          params.values = Object.fromEntries(formValues);
          params.submit = submit;
        }
        const screen = expectOf();
        if (screen !== null) params.expect = screen;
        return answered(() => port.call("agents.session.respond", params));
      },
      "agent-gui.stop": async () => {
        try {
          await port.call("agents.session.interrupt", { tab });
        } catch (reason) {
          stopRefused = true;
          composer.stop.hidden = true;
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
          conversation.stick();
          return { card: typeof reply.card === "string" ? reply.card : null, tab };
        } catch (reason) {
          follower.fail(`재개하지 못했다: ${reason instanceof Error ? reason.message : String(reason)}`);
          throw reason;
        }
      },
      "agent-gui.panel": async ({ open }) => {
        if (open !== undefined && typeof open !== "boolean") throw new Error("open must be true or false");
        panelChoice = open ?? !panelShown();
        draw(follower.view());
        save(true);
        return { open: panelChoice };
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
      disposed = true;
      if (ticker !== null) clearInterval(ticker);
      if (saveTimer !== null) clearTimeout(saveTimer);
      if (shareTimer !== null) clearTimeout(shareTimer);
      queue.dispose();
      for (const stop of stops) stop();
      listeners.clear();
    },
  };
}
