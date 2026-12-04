// The mock of the exposure boundary of a GUI tab: the commands of the agents plugin answer from a look of the recorded session
// (test/replay.ts), as agents.session.read pages its items, and the core commands and the statuses are recorded and sent by the test.
import type { Grid, GridTab, Port } from "../src/port";
import type { Page } from "../src/session";
import type { Look } from "./replay";

export interface MockPort extends Port {
  calls: Array<{ name: string; params: Record<string, any>; surface?: string }>;
  /** Sends a value of a watched status to its listeners, of the surface when one is named. */
  emit(name: string, value: unknown, surface?: string): void;
  /** Answers the agents commands from the look. */
  show(look: Look | null): void;
  /** Answers a command with the reply of answer instead. */
  answer(name: string, reply: (params: Record<string, any>) => unknown): void;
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

export function createMockPort({ settings = { terminalPlugin: "terminal" } as Record<string, unknown>, look = null as Look | null } = {}): MockPort {
  const listeners = new Map<string, Set<(value: unknown) => void>>();
  const replies = new Map<string, (params: Record<string, any>) => unknown>();
  const calls: MockPort["calls"] = [];
  let current = look;
  // The tab state store of the surface: null before the first write.
  let tabState: unknown = null;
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
    "tab.state.read": () => tabState,
    "tab.state.write": (value) => {
      tabState = value;
      return null;
    },
    "tab.title": () => null,
    "core.layout.open": ({ card }) => ({ card, tab: "gui" }),
    "core.layout.select": ({ tab }) => ({ card: "card", tab }),
  };
  return {
    calls,
    async call(name, params, options) {
      calls.push(options?.surface === undefined ? { name, params } : { name, params, surface: options.surface });
      // The terminal plugin of the setting answers its action command, whatever its id.
      const reply = replies.get(name) ?? agents[name] ?? (name.endsWith(".action.set") || name.endsWith(".action.clear") ? () => null : undefined);
      if (reply === undefined) throw new Error(`the mock port serves no ${name}`);
      return structuredClone(await reply(params));
    },
    watch(name, listener, options) {
      const key = options?.surface === undefined ? name : `${name}@${options.surface}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(listener);
      return () => listeners.get(key)?.delete(listener);
    },
    settings: async () => settings,
    emit(name, value, surface) {
      for (const listener of listeners.get(surface === undefined ? name : `${name}@${surface}`) ?? []) listener(value);
    },
    show(next) {
      current = next;
    },
    answer(name, reply) {
      replies.set(name, reply);
    },
    watched: () => [...listeners.keys()].filter((name) => (listeners.get(name)?.size ?? 0) > 0),
  };
}

/** A core.grid value with one card that holds the terminal tab t of the terminal plugin with the program state, and the GUI tab. */
export function gridWith(program: GridTab["program"] = { state: "idle", pid: 1, app: "claude-code" }, extra: GridTab[] = []): Grid {
  return {
    cards: [{ id: "card", tabs: [{ tab: "t", plugin: "terminal", title: "claude", active: false, params: { session: "owned" }, program }, { tab: "gui", plugin: "agent-gui", active: true, params: { tab: "t" }, program: null }, ...extra] }],
  };
}

/** Waits until the reads that a change started have ended. */
export const settle = async () => {
  for (let index = 0; index < 5; index += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};
