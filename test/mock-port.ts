// The mock of the exposure boundary of a GUI tab: the commands of the agents plugin answer from a look of the recorded session
// (test/replay.ts), as agents.session.read pages its items, and the core commands and the statuses are recorded and sent by the test.
import type { Grid, GridTab, Port } from "../src/port";
import type { Page } from "../src/session";
import type { Look } from "./replay";

export interface MockPort extends Port {
  calls: Array<{ name: string; params: Record<string, any> }>;
  /** Sends a value of a watched status to its listeners. */
  emit(name: string, value: unknown): void;
  /** Answers the agents commands from the look. */
  show(look: Look | null): void;
  /** Answers a command with the reply of answer instead. */
  answer(name: string, reply: (params: Record<string, any>) => unknown): void;
  /** The overlay state that the page wrote last. */
  stored(): unknown;
  watched(): string[];
}

/** The page of agents.session.read of a full page from the item index from: the items of the page, their calls and every running call. */
export function pageOf(full: Page, from = 0, count = 300): Page {
  const items = full.items.slice(from, from + count);
  const tools: Page["tools"] = {};
  for (const item of items) if (item.kind === "tool" && full.tools[item.id] !== undefined) tools[item.id] = full.tools[item.id];
  for (const tool of Object.values(full.tools)) if (tool.state === "running") tools[tool.id] = tool;
  return { ...full, total: full.items.length, from, next: from + items.length, items, tools };
}

export function createMockPort({ settings = {} as Record<string, unknown>, look = null as Look | null, state = null as unknown } = {}): MockPort {
  // The overlay state of the GUI, as core keeps it for the overlay surface (core docs/spec/plugins.md#overlay-state).
  let stored = structuredClone(state);
  const listeners = new Map<string, Set<(value: unknown) => void>>();
  const replies = new Map<string, (params: Record<string, any>) => unknown>();
  const calls: MockPort["calls"] = [];
  let current = look;
  const agents: Record<string, (params: Record<string, any>) => unknown> = {
    "agents.session.read": ({ from = 0, count = 300 }) => {
      if (current?.page == null) throw new Error("the session of tab t is not read yet");
      return pageOf(current.page, from, count);
    },
    "agents.session.meta": () => {
      if (current?.meta == null) throw new Error("the session of tab t is not read yet");
      return current.meta;
    },
    "agents.session.submit": () => null,
    "core.tab.overlay": ({ tab, overlay, shown }) => ({ tab, overlay, shown, surface: `overlay/${tab}/${overlay}` }),
    "overlay.state.read": () => stored,
    "overlay.state.write": (value) => {
      stored = structuredClone(value);
      return null;
    },
  };
  return {
    calls,
    async call(name, params: any) {
      calls.push({ name, params });
      const reply = replies.get(name) ?? agents[name];
      if (reply === undefined) throw new Error(`the mock port serves no ${name}`);
      return structuredClone(await reply(params));
    },
    watch(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(listener);
      return () => listeners.get(name)?.delete(listener);
    },
    settings: async () => settings,
    emit(name, value) {
      for (const listener of listeners.get(name) ?? []) listener(value);
    },
    show(next) {
      current = next;
    },
    answer(name, reply) {
      replies.set(name, reply);
    },
    stored: () => structuredClone(stored),
    watched: () => [...listeners.keys()].filter((name) => (listeners.get(name)?.size ?? 0) > 0),
  };
}

/**
 * A core.grid value with one card that holds the terminal tab t of the terminal plugin with the program state, the shown tab of its card,
 * whose GUI core reports in its overlays while the program is an agent app; an ended agent keeps the GUI that is open over the tab.
 */
export function gridWith(program: GridTab["program"] = { state: "idle", pid: 1, app: "claude-code" }, extra: GridTab[] = []): Grid {
  return {
    cards: [{ id: "card", tabs: [{ tab: "t", plugin: "terminal", title: "claude", active: true, params: { session: "owned" }, program, overlays: [{ overlay: "agent-gui.gui", label: "GUI", shown: true }] }, ...extra] }],
  };
}

/** Waits until the reads that a change started have ended. */
export const settle = async () => {
  for (let index = 0; index < 5; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};
