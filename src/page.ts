// The page of a GUI tab (docs/spec/gui.md): the header with the title, the program state and [TUI], the conversation and the error line.
// It follows the session of its terminal tab and serves the commands of plugin.json that a GUI tab registers; main.ts registers them
// with the view bridge.
import { el, control } from "./dom";
import { createFollower, type SessionView } from "./follow";
import { selectTui, showGui, terminalPlugin } from "./pairing";
import { createTabActions } from "./tab-action";
import type { Grid, Port } from "./port";
import { CONVERSATION_CSS, createConversation } from "./conversation";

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
.conversation { flex: 1; overflow-y: auto; padding: 8px 12px; }
`;

export function startPage({ port, root, tab, failed = () => {} }: { port: Port; root: HTMLElement; tab: string; failed?: (text: string) => void }): GuiPage {
  const listeners = new Set<(value: ViewStatus) => void>();
  let grid: Grid | null = null;

  const title = el("span", { class: "title" });
  const state = el("span", { class: "state" });
  const tui = control(el("button", { type: "button", title: "터미널 탭으로" }, "TUI"), "agent-gui.tui", "agent-gui.tui");
  const error = el("div", { class: "error", hidden: true });
  const conversation = el("main", { class: "conversation", "data-expose": "agent-gui.conversation" });
  const drawn = createConversation(conversation);
  root.append(el("style", {}, PAGE_CSS + CONVERSATION_CSS), el("div", { class: "gui" }, el("header", { class: "head" }, title, state, tui), error, conversation));

  const status = (): ViewStatus => {
    const view = follower.view();
    return {
      tab, paired: view.paired, session: view.session, title: view.title, program: view.program?.state ?? null,
      from: view.start, total: view.total, queue: [], error: view.error,
    };
  };

  function draw(view: SessionView): void {
    title.textContent = view.title ?? "에이전트 세션";
    state.textContent = programLabel(view);
    error.hidden = view.error === null;
    error.textContent = view.error ?? "";
    drawn.draw(view);
    const value = status();
    for (const listener of listeners) listener(value);
  }

  const follower = createFollower({ port, tab, changed: draw });
  // The [GUI] action on the agent tabs of the agents plugin, whose press opens or selects the GUI tab of that tab.
  const tabActions = createTabActions({ port, plugin: () => terminalPlugin(port), show: (terminal) => showGui(port, grid, { tab: terminal }), failed });
  const started = tabActions.start().catch((error) => failed(error instanceof Error ? error.message : String(error)));
  const stops = [
    port.watch("core.grid", (value) => {
      grid = value as Grid | null;
      follower.grid(value);
    }),
    port.watch("agents.session.list", (value) => {
      follower.rows(value);
      const tabs = Array.isArray(value) ? value.map((row) => row?.tab).filter((entry): entry is string => typeof entry === "string") : [];
      void started.then(() => tabActions.sync(tabs)).catch((error) => failed(error instanceof Error ? error.message : String(error)));
    }),
    () => tabActions.stop(),
  ];

  return {
    commands: {
      "agent-gui.show": (params) => showGui(port, grid, params as { tab: string }),
      "agent-gui.tui": () => selectTui(port, grid, tab),
      "agent-gui.older": () => follower.older(),
    },
    status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    view: () => follower.view(),
    dispose() {
      for (const stop of stops) stop();
      listeners.clear();
    },
  };
}
