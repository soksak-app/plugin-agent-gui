// The component set of agent-gui (docs/spec/gui.md#components). Every control, label, badge, path, value, fold and field is a component of
// the view component kit of core (@soksak/plugin-api/ui, core docs/spec/plugins.md#view-component-kit); this module holds only the shapes
// that the kit does not have, the frame, the bubbles, the call line, the code block, the sub line, the system row, the turn rule, the wait
// card, the panel and the footer, and composes the kit inside them. The page and the conversation pick and compose these components and
// create no element of their own (scripts/check-components.mjs).
import type { Kit, Tone } from "@soksak/plugin-api/ui";
import { el } from "./components-base";
import { Markdown } from "./components-markdown";
import type { DiffRow } from "./summaries";

type Child = Node | string | null | undefined | false;

/** The badge of a state: its words and its tone. */
export interface Mark {
  text: string;
  tone: Tone;
}

/** A fold of a section: its key, which agent-gui.fold names, and whether it is folded now. */
export interface FoldState {
  key: string;
  folded: boolean;
}

/** The target of a call line: a path, which elides its front, or a caption, which ends in an ellipsis. */
export type Target = { kind: "path"; text: string } | { kind: "caption"; text: string } | null;

/** What the card of a wait shows (src/wait.ts). */
export interface WaitCardView {
  kind: string;
  title: string;
  /** The kind of a permission request, such as 셸 명령, beside the title. */
  request: string | null;
  description: string | null;
  /** What the call acts on, such as its command, in a code block. */
  subject: string | null;
  plan: string | null;
  question: string | null;
  /** The choices, each with the field of its text when it takes one (amend). */
  choices: Array<{ index: number; text: string; current: boolean; amend: { placeholder: string; text: string } | null }>;
  /** The text field of the question, outside the choices, such as the field of a sign-in box. */
  field: { action: "text"; index: number | null; label: string; placeholder: string; text: string } | null;
  /** The addresses that the box shows, each whole. */
  links: string[];
  /** The form of an MCP server: its fields with the value of each, as the person set it or as the screen shows it, and the place of the field. */
  form: { fields: Array<{ label: string; required: boolean; kind: "text" | "choice" | "toggle" | null; value: string | boolean | null; options: string[] | null; description: string | null }>; place: string | null } | null;
  actions: Array<{ action: string; key: string; label: string }>;
  /** The button that shows the terminal of the tab, for a wait that the GUI cannot answer. */
  terminal: boolean;
  note: string | null;
}

/** A card of the panel (src/panel.ts). */
export interface PanelCardView {
  key: string;
  title: string;
  count: { text: string; tone: Tone } | null;
  summary: string | null;
  rows: Array<{ label: string; value: string; kind: "value" | "path" | "mono"; badge?: Mark | null }>;
  text: string | null;
}

/** The parts of the status line (src/status-line.ts) as the footer shows them. */
export interface StatusView {
  state: Mark;
  parts: Array<{ key: string; text: string; title: string | null }>;
}

/** The parts of the frame that the page fills. */
export interface FrameParts {
  root: HTMLElement;
  head: HTMLElement;
  lines: HTMLElement;
  conversation: HTMLElement;
  column: HTMLElement;
  panel: HTMLElement;
  foot: HTMLElement;
}

/** The composer: its element, its text field and the buttons that the page reads and sets. */
export interface ComposerParts {
  node: HTMLElement;
  input: HTMLTextAreaElement;
  send: HTMLButtonElement;
  stop: HTMLButtonElement;
  /** Sets the height of the field to its text, such as after the page set its text. */
  fit(): void;
  /** Whether the person is in the field now. */
  focused(): boolean;
  /** Shows a line under the field, such as a refused draft, or none. */
  note(text: string | null): void;
}

/** Creates the components of agent-gui over the kit of the view. */
export function createComponents(ui: Kit) {
  const text = (value: string, cls = "g-text") => el("p", { class: cls }, value);
  const caption = (value: string) => (value === "" ? null : ui.Caption({ text: value }));
  const badge = (mark: Mark, title: string | null = null) => ui.Badge({ text: mark.text, tone: mark.tone, title });
  // Names a part of a component by a class of its own, which the tests and the element descriptions read.
  const mark = <E extends HTMLElement>(node: E, name: string): E => { node.classList.add(name); return node; };

  /** A row of the conversation: the element name agent-gui.row, its kind and its attributes. */
  function Row(kind: string, attributes: Record<string, string | null>, ...children: Child[]): HTMLElement {
    return el("div", { class: `g-row g-row--${kind} row ${kind}`, "data-expose": "agent-gui.row", "data-kind": kind, ...attributes }, ...children);
  }

  /**
   * Fold: a folded Section of the kit with its label, its end and its summary, whose head runs agent-gui.fold with its key; the box holds
   * the card. The page keeps the fold state and sets it in place.
   */
  function Fold(fold: FoldState, label: string, card: Node, { end = [], summary = null }: { end?: Node[]; summary?: string | null } = {}): HTMLElement {
    const section = ui.Section({ label, card, fold: { folded: fold.folded, command: "agent-gui.fold", params: { key: fold.key }, expose: "agent-gui.fold", end, summary: summary === null ? null : ui.Caption({ text: summary }) } });
    section.dataset.fold = fold.key;
    return section;
  }

  /** A block of mono text, such as a command, an output or a diff, that keeps its lines and scrolls sideways. */
  function CodeBlock(lines: Array<string | Node>, cls = ""): HTMLElement {
    return el("div", { class: `g-code-block ${cls}`.trim() }, el("pre", { class: "g-mono" }, ...lines.flatMap((line, at) => (at === 0 ? [line] : ["\n", line]))));
  }

  return {
    Row,
    Fold,
    CodeBlock,

    /** Frame: the header of 40, the lines under it, the conversation with its column and the panel beside it, and the footer, in a Surface. */
    Frame(): FrameParts {
      const head = el("header", { class: "g-head head" });
      const lines = el("div", { class: "g-lines" });
      const column = el("div", { class: "g-column" });
      const conversation = el("main", { class: "g-conv", "data-expose": "agent-gui.conversation" }, column);
      const panel = el("aside", { class: "g-panel", "data-expose": "agent-gui.panel" });
      const foot = el("footer", { class: "g-foot" });
      const surface = ui.Surface({ children: [el("div", { class: "g-frame" }, head, lines, el("div", { class: "g-body" }, conversation, panel), foot)] });
      const root = el("div", { class: "g-surface" }, surface);
      return { root, head, lines, conversation, column, panel, foot };
    },

    /** Head: the title of the session, cut with an ellipsis, the state Badge, and the ghost Button 패널 while the panel has cards. */
    Head({ title, state, panel }: { title: string; state: Mark; panel: { open: boolean } | null }): Node[] {
      return [
        el("div", { class: "g-head__title title", title }, title),
        mark(badge(state), "state"),
        ...(panel === null ? [] : [ui.Button({ label: "패널", variant: panel.open ? "secondary" : "ghost", size: "sm", command: "agent-gui.panel", params: { open: !panel.open }, expose: "agent-gui.panel.toggle" })]),
      ];
    },

    /** ErrorLine: a refused read or command, with its label, its text and 다시 읽기. */
    ErrorLine(label: string, words: string): HTMLElement {
      return el("div", { class: "g-sys read-error" }, mark(badge({ text: label, tone: "err" }), "label"), text(words, "g-text text"),
        ui.Button({ label: "다시 읽기", variant: "ghost", size: "sm", command: "agent-gui.reconnect", expose: "agent-gui.reconnect" }));
    },

    /** ScreenLine: a screen of the tab that the agents plugin cannot read, with 터미널 보기, which shows the tab. */
    ScreenLine(words: string): HTMLElement {
      return el("div", { class: "g-sys screen-error", "data-expose": "agent-gui.screen-error" }, mark(badge({ text: "화면", tone: "warn" }), "label"), text(words, "g-text text"),
        ui.Button({ label: "터미널 보기", variant: "ghost", size: "sm", command: "agent-gui.tui", expose: "agent-gui.screen-error.terminal" }));
    },

    /** PendingLine: the session of an agent that has not written its records yet. */
    PendingLine(): HTMLElement {
      return el("div", { class: "g-sys pending" }, mark(badge({ text: "대기", tone: "neutral" }), "label"), text("에이전트가 아직 세션을 기록하지 않았다. 기록이 생기면 대화를 보인다.", "g-text text"));
    },

    /** EndedLine: the end of the agent of the tab, with 재개 when the session can be resumed and 터미널 보기. */
    EndedLine(words: string, resumable: boolean): HTMLElement {
      return el("div", { class: "g-sys ended", "data-expose": "agent-gui.ended" }, mark(badge({ text: "끝남", tone: "neutral" }), "label"), text(words, "g-text text"),
        resumable ? ui.Button({ label: "재개", variant: "primary", size: "sm", command: "agent-gui.resume", expose: "agent-gui.ended.resume" }) : null,
        ui.Button({ label: "터미널 보기", variant: "ghost", size: "sm", command: "agent-gui.tui", expose: "agent-gui.ended.terminal" }));
    },

    /** Older: the ghost Button that loads the items before the first loaded item. */
    Older(label: string): HTMLElement {
      const button = ui.Button({ label, variant: "ghost", size: "sm", command: "agent-gui.older", expose: "agent-gui.older" });
      button.classList.add("g-older");
      return button;
    },

    /** Empty: one muted line in the middle of an empty conversation. */
    Empty(words: string): HTMLElement {
      return el("div", { class: "g-empty" }, ui.Caption({ text: words }));
    },

    /** PromptBubble: a line of the person on the right; a command as a Badge with its arguments, a shell line in mono, the mark of a line typed in the terminal tab. */
    PromptBubble({ text: words, command, images, terminal }: { text: string; command: string | null; images: number; terminal: boolean }): HTMLElement {
      let bubble: HTMLElement;
      if (command === "!") bubble = el("div", { class: "g-bubble g-bubble--person" }, el("pre", { class: "g-mono shell" }, `! ${words}`));
      else if (command !== null) {
        const [name, ...rest] = words.split(" ");
        bubble = el("div", { class: "g-bubble g-bubble--person" }, el("div", { class: "g-call" }, mark(badge({ text: name, tone: "acc" }), "chip"), rest.length === 0 ? null : text(rest.join(" "), "g-text args")));
      } else bubble = el("div", { class: "g-bubble g-bubble--person" }, text(words, "g-text prompt"));
      const notes = [terminal ? mark(ui.Caption({ text: "터미널에서 입력" }), "source") : null, images > 0 ? mark(ui.Caption({ text: `이미지 ${images}개` }), "images") : null].filter((note): note is HTMLElement => note !== null);
      return Row("user", { "data-command-kind": command === "!" ? "shell" : command !== null ? "slash" : null, "data-source": terminal ? "terminal" : null },
        bubble, notes.length === 0 ? null : el("div", { class: "g-bubble__source" }, ...notes));
    },

    /** AnswerBubble: an answer of the agent on the left, drawn as markdown. */
    AnswerBubble(words: string): HTMLElement {
      return Row("text", {}, el("div", { class: "g-bubble g-bubble--agent" }, Markdown(words)));
    },

    /** ThinkingFold: the folded Section `생각 · <time>` with the thinking, or its empty words. */
    ThinkingFold(fold: FoldState, label: string, words: string): HTMLElement {
      return Row("thinking", {}, Fold(fold, label, text(words.trim() === "" ? "(내용 없음)" : words, "g-text thought")));
    },

    /**
     * CallLine: the Badge of the kind of the call, its target (a Path or a caption) cut on one line, the Badge of its state, its short
     * result and its time; under 360 points the time hides, under 260 the result.
     */
    CallLine({ kind, target, state, result, time }: { kind: string; target: Target; state: Mark; result: string | null; time: string | null }): HTMLElement {
      const object = target === null ? null : target.kind === "path" ? ui.Path({ text: target.text }) : ui.Caption({ text: target.text });
      if (object !== null && target?.kind === "caption") object.title = target.text;
      return el("div", { class: "g-call line" }, mark(badge({ text: kind, tone: "acc" }), "kind"), el("div", { class: "g-call__target target" }, object), mark(badge(state), "state"),
        result === null || result === "" ? null : el("span", { class: "g-call__result result" }, ui.Caption({ text: result })),
        time === null ? null : el("span", { class: "g-call__time time" }, ui.Caption({ text: time })));
    },

    /** The row of a call: its line and its bodies. */
    CallRow(attributes: Record<string, string | null>, line: HTMLElement, ...bodies: Child[]): HTMLElement {
      return Row("tool", attributes, line, ...bodies);
    },

    /** CommandBlock: the command of a shell call after `$`. */
    CommandBlock(command: string): HTMLElement {
      return CodeBlock([`$ ${command}`], "command");
    },

    /** OutputBlock: an output in a code block; past `max` lines the rest folds under `N줄 더`. */
    OutputBlock(output: string, max: number, fold: FoldState): HTMLElement {
      const lines = output.replace(/\n+$/u, "").split("\n");
      if (lines.length <= max) return CodeBlock(lines, "output");
      return el("div", { class: "g-rows output" }, CodeBlock(lines.slice(0, max)), Fold(fold, `${lines.length - max}줄 더`, CodeBlock(lines.slice(max))));
    },

    /** DiffBlock: the path of a write and its diff, the added and removed lines in the tones of the theme. */
    DiffBlock(path: string, hunks: DiffRow[][]): HTMLElement {
      const lines: Node[] = [];
      hunks.forEach((rows, at) => {
        if (at > 0) lines.push(el("span", { class: "g-diff__note" }, "⋯"));
        for (const row of rows) {
          const mark = row.type === "add" ? "+" : row.type === "del" ? "−" : row.type === "note" ? "\\" : " ";
          lines.push(el("span", { class: `g-diff__${row.type}`, "data-line": row.type, "data-old": row.old === null ? null : String(row.old), "data-new": row.new === null ? null : String(row.new) }, `${mark} ${row.text}`));
        }
      });
      return el("div", { class: "g-rows diff" }, el("div", { class: "g-sub" }, ui.Path({ text: path })), lines.length === 0 ? null : CodeBlock(lines));
    },

    /** PathLine: the path that a call reads. */
    PathLine(path: string): HTMLElement {
      return el("div", { class: "g-sub path" }, ui.Path({ text: path }));
    },

    /** SubCaption: a muted line under a call, such as the refusal of the person or the facts of a subagent. */
    SubCaption(words: string, cls = ""): HTMLElement {
      return el("div", { class: `g-sub ${cls}`.trim() }, ui.Caption({ text: words }));
    },

    /** SubError: the error text of a call that failed or stopped, in the text font. */
    SubError(words: string): HTMLElement {
      return el("div", { class: "g-sub g-sub--err error" }, text(words));
    },

    /** SubMarkdown: a markdown body under a call, such as a plan. */
    SubMarkdown(words: string, cls = ""): HTMLElement {
      return el("div", { class: `g-sub ${cls}`.trim() }, Markdown(words));
    },

    /** TodoList: the todos of a todo call, each a Row with the Badge of its state. */
    TodoList(todos: Array<{ status: string; content: string }>): HTMLElement {
      const marks: Record<string, Mark> = { completed: { text: "완료", tone: "ok" }, in_progress: { text: "진행 중", tone: "acc" }, pending: { text: "대기", tone: "neutral" } };
      return el("div", { class: "g-sub todos" }, ...todos.map((todo) => el("div", { class: "g-sys todo", "data-status": todo.status }, mark(badge(marks[todo.status] ?? { text: todo.status, tone: "neutral" }), "label"), text(todo.content, "g-text text"))));
    },

    /** QuestionList: the questions of a question call with their options, and the answer of the person. */
    QuestionList(questions: Array<{ header: string; question: string; options: Array<{ label: string; description: string }> }>, answer: string | null): HTMLElement {
      return el("div", { class: "g-sub question" },
        ...questions.map((question) => ui.Section({ label: question.header === "" ? null : question.header, description: question.question,
          rows: question.options.map((option) => mark(ui.Row({ label: option.label, description: option.description === "" ? null : option.description }), "option")) })),
        answer === null ? null : el("div", { class: "g-sys answer" }, badge({ text: "답", tone: "ok" }), text(answer, "g-text text")));
    },

    /** FoldBody: a folded body under a call, such as the input or the result of a tool, with a card of mono text or of markdown. */
    FoldBody(fold: FoldState, label: string, body: string, kind: "mono" | "markdown" | "text"): HTMLElement {
      const card = kind === "mono" ? CodeBlock(body.split("\n")) : kind === "markdown" ? Markdown(body) : text(body);
      return el("div", { class: "g-sub" }, Fold(fold, label, card));
    },

    /** SentMessage: the recipient and the text of a message that the session sent. */
    SentMessage(to: string, words: string): HTMLElement {
      return el("div", { class: "g-sub message" }, el("div", { class: "g-sys" }, mark(badge({ text: `→ ${to}`, tone: "acc" }), "to"), text(words, "g-text text")));
    },

    /** GroupFold: consecutive reads and searches that ended well, folded into one Section with their call lines inside. */
    GroupFold(fold: FoldState, label: string, lines: HTMLElement[], count: number): HTMLElement {
      return Row("group", { "data-count": String(count) }, Fold(fold, label, el("div", { class: "g-rows calls" }, ...lines)));
    },

    /** SystemRow: a row of the agent or of the program, its label as a Badge of its tone and its text, or a markdown body, or a code block. */
    SystemRow(kind: string, attributes: Record<string, string | null>, label: Mark, body: { text: string } | { markdown: string } | { code: string } | null, action: HTMLElement | null = null): HTMLElement {
      const content = body === null ? null : "text" in body ? (body.text === "" ? null : text(body.text)) : "markdown" in body ? Markdown(body.markdown) : null;
      return Row(kind, attributes, el("div", { class: "g-sys" }, mark(badge(label), "label"), content === null ? null : mark(content, "text"), action), body !== null && "code" in body ? CodeBlock(body.code.split("\n"), "output") : null);
    },

    /** NoticeGroup: consecutive notices, such as the output of the hooks of the person, folded as `훅 알림 N · <source>`, each line wrapping. */
    NoticeGroup(fold: FoldState, label: string, lines: string[]): HTMLElement {
      return Row("notices", { "data-count": String(lines.length) }, Fold(fold, label, el("div", { class: "g-rows" }, ...lines.map((line) => text(line))), { summary: "설정된 훅이 보낸 알림" }));
    },

    /** TurnRule: the rule at the end of a turn with its words. */
    TurnRule(end: string, words: string): HTMLElement {
      return Row("turn", { "data-end": end }, el("div", { class: "g-turn" }, ui.Caption({ text: words })));
    },

    /** MessageRow: a message of another session: its sender as a Badge, its text and the message that it answers. */
    MessageRow(attributes: Record<string, string | null>, from: string, words: string, answers: string | null): HTMLElement {
      return Row("message", attributes, el("div", { class: "g-sys" }, mark(badge({ text: from, tone: "acc" }), "from"), text(words, "g-text text")), answers === null ? null : el("div", { class: "g-sub" }, mark(ui.Caption({ text: answers }), "answers")));
    },

    /** MissingCall: an item of a call whose call the page does not hold. */
    MissingCall(id: string): HTMLElement {
      return Row("tool", { "data-state": "missing", "data-id": id }, el("div", { class: "g-call line" }, ui.Caption({ text: "호출 정보 없음" })));
    },

    /**
     * WarningRow: a warning that the agent app showed only on its screen. A count of warnings has the Button 경고 보기, which reads them with
     * agent-gui.warnings; read, they are Rows under it with 접기; refused, the reason and 다시 시도.
     */
    WarningRow(index: number, words: string, count: number | null, state: { phase: "idle" } | { phase: "open"; warnings: Array<{ category: string; text: string }> } | { phase: "failed"; reason: string }): HTMLElement {
      const label = { text: count === null ? "경고" : `경고 ${count}개`, tone: "warn" as Tone };
      const head = (words: string, ...rest: Child[]) => el("div", { class: "g-sys" }, mark(badge(label), "label"), text(words, "g-text text"), ...rest);
      if (count === null) return Row("warning", { "data-subtype": "warning" }, head(words));
      const button = (caption: string, open: boolean) => ui.Button({ label: caption, variant: "secondary", size: "sm", command: "agent-gui.warnings", params: { index, open }, expose: "agent-gui.warnings" });
      if (state.phase === "open") {
        return Row("warning", { "data-subtype": "warning", "data-phase": "open" }, head("에이전트가 화면에 알린 경고다.", button("접기", false)),
          el("div", { class: "g-sub g-rows warnings" }, ...state.warnings.map((warning) => el("div", { class: "g-sys warning" }, mark(badge({ text: warning.category === "" ? "경고" : warning.category, tone: "neutral" }), "category"), text(warning.text, "g-text text")))));
      }
      if (state.phase === "failed") {
        return Row("warning", { "data-subtype": "warning", "data-phase": "failed" }, head(`읽지 못했다: ${state.reason}`, button("다시 시도", true)));
      }
      return Row("warning", { "data-subtype": "warning", "data-phase": "idle" }, head(`에이전트가 경고 ${count}개를 알렸다.`, button("경고 보기", true)));
    },

    /**
     * WaitCard: what the agent waits for, as a Section: its title and question, the code block of its subject, a Row with the Button 선택
     * for each choice (primary for the choice at the cursor), the text field of an amend or of a question, and a ghost Button for each other
     * action of the keys row.
     */
    WaitCard(view: WaitCardView): HTMLElement {
      const before = [
        view.request === null ? null : el("div", { class: "g-call" }, mark(badge({ text: view.request, tone: "acc" }), "request")),
        view.subject === null ? null : CodeBlock(view.subject.split("\n"), "subject"),
        view.plan === null ? null : el("div", { class: "g-sub plan" }, Markdown(view.plan)),
      ].filter((node): node is HTMLElement => node !== null);
      // A choice is a row of the box with its text, which wraps and is never cut, because the person reads it to answer, and the Button 선택;
      // the kit has no row whose label wraps, so the row is a shape of agent-gui in the box of the Section.
      // A choice that takes a text (amend) has its own field under its text, which answers the choice with that text.
      const rows: HTMLElement[] = view.choices.map((choice) => el("div", { class: "g-choice", "data-choice": String(choice.index) },
        el("div", { class: "g-choice__body" }, el("p", { class: "g-choice__text" }, choice.text),
          choice.amend === null ? null : ui.Text({ now: choice.amend.text, label: `${choice.text} · 덧붙여 답하기`, placeholder: choice.amend.placeholder, command: "agent-gui.respond", params: { action: "amend", index: choice.index }, valueName: "text", expose: "agent-gui.wait.field" })),
        ui.Button({ label: "선택", title: choice.text, variant: choice.current ? "primary" : "secondary", size: "sm", command: "agent-gui.answer", params: { index: choice.index, text: choice.text }, expose: "agent-gui.wait.choice" })));
      // The fields of a form: a Toggle for a toggle, a Select for a choice whose options the screen shows, else a Text.
      if (view.form !== null) {
        for (const field of view.form.fields) {
          const params = { label: field.label };
          const control = field.kind === "toggle"
            ? ui.Toggle({ now: field.value === true, label: field.label, command: "agent-gui.form.value", params, expose: "agent-gui.wait.form.field" })
            : field.options !== null && field.options.length > 0
              ? ui.Select({ options: [["", "선택 안 함"], ...field.options.map((option) => [option, option] as [string, string])], now: typeof field.value === "string" && field.options.includes(field.value) ? field.value : "", label: field.label, command: "agent-gui.form.value", params, expose: "agent-gui.wait.form.field" })
              : ui.Text({ now: typeof field.value === "string" ? field.value : "", label: field.label, placeholder: "글 입력", command: "agent-gui.form.value", params, expose: "agent-gui.wait.form.field" });
          const row = ui.Row({ label: `${field.label}${field.required ? " *" : ""}`, description: field.description, control });
          row.dataset.field = field.label;
          rows.push(row);
        }
      }
      const after: HTMLElement[] = [];
      if (view.form?.place) after.push(el("div", { class: "g-sub" }, ui.Caption({ text: view.form.place })));
      if (view.field !== null) {
        const params: Record<string, unknown> = { action: view.field.action };
        if (view.field.index !== null) params.index = view.field.index;
        after.push(ui.Text({ now: view.field.text, label: view.field.label, placeholder: view.field.placeholder, command: "agent-gui.respond", params, valueName: "text", expose: "agent-gui.wait.field" }));
      }
      const formButtons = view.form === null ? [] : [["accept", "보내기", "primary"], ["decline", "거절", "ghost"]].map(([submit, label, variant]) => {
        const button = ui.Button({ label, variant: variant as "primary" | "ghost", size: "sm", command: "agent-gui.respond", params: { action: "form", submit }, expose: "agent-gui.wait.form" });
        button.dataset.submit = submit;
        return button;
      });
      const actions = [...formButtons, ...view.actions.map((action) => ui.Button({ label: action.label, variant: "ghost", size: "sm", command: "agent-gui.respond",
        params: action.action === "key" ? { action: "key", key: action.key } : { action: action.action }, expose: "agent-gui.wait.action" }))];
      if (view.terminal) actions.push(ui.Button({ label: "터미널에서 답하기", variant: "ghost", size: "sm", command: "agent-gui.tui", expose: "agent-gui.wait.terminal" }));
      if (actions.length > 0) after.push(el("div", { class: "g-actions" }, ...actions));
      if (view.note !== null) after.push(el("div", { class: "g-sub g-sub--err note" }, text(view.note)));
      if (view.question !== null) before.push(el("p", { class: "g-text question" }, view.question));
      // Each address of the box, whole as its title, with the Button that copies it.
      for (const link of view.links) {
        const value = ui.Value({ text: link, mono: true });
        value.dataset.part = "link";
        value.title = link;
        before.push(el("div", { class: "g-link" }, value, ui.Button({ label: "주소 복사", variant: "secondary", size: "sm", command: "agent-gui.copy", params: { text: link }, expose: "agent-gui.wait.link" })));
      }
      const section = ui.Section({ label: view.title, description: view.description, before, rows, after });
      section.querySelector(".set-group__name")?.classList.add("wait-title");
      section.querySelector(".set-group__desc")?.classList.add("description");
      return el("div", { class: "g-wait", "data-expose": "agent-gui.wait", "data-kind": view.kind }, section);
    },

    /** PanelCard: a card of the session panel as a folded Section: a Row with a Value, a Path or a Badge for each value, or its text. */
    PanelCard(card: PanelCardView, fold: FoldState): HTMLElement {
      const rows = card.rows.map((row) => ui.Row({ label: row.label,
        control: row.badge ? badge(row.badge) : row.kind === "path" ? ui.Path({ text: row.value }) : ui.Value({ text: row.value, mono: row.kind === "mono" }) }));
      const body = card.text !== null ? text(card.text) : el("div", { class: "set-rows" }, ...rows);
      const section = ui.Section({ label: card.title, ...(card.text !== null ? { card: body } : { rows }),
        fold: { folded: fold.folded, command: "agent-gui.fold", params: { key: fold.key }, expose: "agent-gui.fold", end: card.count === null ? [] : [badge(card.count)], summary: card.summary === null ? null : ui.Caption({ text: card.summary }) } });
      section.dataset.fold = fold.key;
      section.dataset.card = card.key;
      return section;
    },

    /** StatusLine: the state Badge and the captions of the context, the mode, the model, the effort, the usage and the background tasks. */
    StatusLine(view: StatusView): HTMLElement {
      return el("div", { class: "g-status status-line", "data-expose": "agent-gui.status-line" }, mark(badge(view.state), "state"),
        ...view.parts.map((part) => {
          const node = mark(ui.Caption({ text: part.text }), part.key);
          node.dataset.part = part.key;
          if (part.title !== null) node.title = part.title;
          return node;
        }));
    },

    /** QueueChips: a Chip for each line of the input queue, with its remove × while it is held or stuck. */
    QueueChips(chips: Array<{ text: string; state: string; index: number | null; title: string }>): HTMLElement {
      return el("div", { class: "g-chips", hidden: chips.length === 0 }, ...chips.map((chip) => {
        const node = ui.Chip({ text: chip.text, remove: chip.index === null ? null : { label: "지우기", command: "agent-gui.queue.remove", params: { index: chip.index }, expose: "agent-gui.queue.remove" } });
        node.dataset.expose = "agent-gui.queue.chip";
        node.dataset.state = chip.state;
        node.title = chip.title;
        return node;
      }));
    },

    /**
     * Composer: the Text of several lines, which keeps the draft with agent-gui.draft, Enter to send and Shift+Enter for a new line, the
     * danger Button 중지 while the agent works and the primary Button 보내기, which sends the text of the field with agent-gui.send.
     * typed(text) receives each change of the text.
     */
    Composer({ draft, typed }: { draft: string; typed: (text: string) => void }): ComposerParts {
      const field = ui.Text({ now: draft, multiline: true, rows: 2, label: "메시지", placeholder: "메시지 입력 · Enter 로 보내기, Shift+Enter 줄바꿈", command: "agent-gui.draft", valueName: "text", expose: "agent-gui.input" });
      const input = field.querySelector("textarea")!;
      const stop = ui.Button({ label: "중지", variant: "danger", command: "agent-gui.stop", expose: "agent-gui.stop" });
      const send = ui.Button({ label: "보내기", variant: "primary", command: "agent-gui.send", expose: "agent-gui.send" });
      // The field takes the height of its text, which its largest height bounds.
      const fit = () => {
        const style = getComputedStyle(input);
        const borders = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
        input.style.height = "";
        if (input.scrollHeight > input.clientHeight) input.style.height = `${input.scrollHeight + borders}px`;
      };
      input.addEventListener("input", () => {
        fit();
        typed(input.value);
      });
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        if (input.value.trim() !== "") send.click();
      });
      const line = el("div", { class: "g-compose__note", hidden: true });
      const note = (text: string | null) => {
        line.hidden = text === null;
        line.replaceChildren(...(text === null ? [] : [mark(ui.Caption({ text }), "draft-note")]));
        line.firstElementChild?.setAttribute("data-part", "draft-note");
      };
      return { node: el("div", { class: "g-composer" }, el("div", { class: "g-compose" }, field, stop, send), line), input, send, stop, fit, note,
        focused: () => input.ownerDocument.activeElement === input };
    },
  };
}

export type Components = ReturnType<typeof createComponents>;
