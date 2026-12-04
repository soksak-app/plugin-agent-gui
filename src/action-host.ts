// The [GUI] action on the agent terminal tabs (docs/spec/gui.md#tab-action), which the section agent-gui.actions runs. For each tab of
// core.grid of the terminal plugin of the setting terminalPlugin whose program is an agent app, it sets the action agent-gui.show with
// <plugin>.action.set on that tab and follows <plugin>.actions of the tab; each press of the action after the first value that it saw opens
// or selects the GUI tab of that tab. When the tab no longer runs an agent app, it clears the action with <plugin>.action.clear on the
// tab while the window still holds it. With the setting of the app on, a tab that starts an agent app opens its GUI tab once for that start.
import type { Grid, Port } from "./port";

export const ACTION = "agent-gui.show";
export const LABEL = "GUI";
export const OWNER = "agent-gui";

/** The apps that the terminal reports for the agent CLIs whose sessions the agents plugin follows, with the setting of their auto GUI. */
export const AGENT_APPS: Record<string, string> = { "claude-code": "autoClaude", codex: "autoCodex" };

/** A press of an action in the status of a terminal tab. */
export interface Press {
  tab: string;
  id: string;
  owner: string;
  seq: number;
  at: number;
}

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/** The value of <plugin>.actions: {actions, presses, sequence}; a value of another form gives no press and the sequence 0. */
export function actionsOf(value: unknown): { presses: Press[]; sequence: number } {
  if (!isObject(value)) return { presses: [], sequence: 0 };
  const presses = (Array.isArray(value.presses) ? value.presses : []).filter((press): press is Press =>
    isObject(press) && typeof press.tab === "string" && typeof press.id === "string" && typeof press.owner === "string" && typeof press.seq === "number");
  return { presses, sequence: typeof value.sequence === "number" ? value.sequence : presses.at(-1)?.seq ?? 0 };
}

/** The tabs of the grid of the plugin whose program is an agent app, with that app. */
export function agentTabs(grid: Grid | null, plugin: string): Map<string, string> {
  const tabs = new Map<string, string>();
  for (const card of grid?.cards ?? []) {
    for (const entry of card.tabs ?? []) {
      const app = entry.program?.app;
      if (entry.plugin === plugin && typeof app === "string" && Object.hasOwn(AGENT_APPS, app)) tabs.set(entry.tab, app);
    }
  }
  return tabs;
}

export interface ActionHost {
  /** Takes a value of core.grid; resolves when the sets and watches that it starts were sent. */
  grid(value: unknown): Promise<void>;
  /** The agent tabs that hold the action. */
  tabs(): string[];
  stop(): void;
}

interface Followed {
  app: string;
  stop: () => void;
  /** The last sequence that the host handled, or null before the first value. */
  handled: number | null;
}

export function createActionHost({ port, plugin, settings, show, open, failed }: {
  port: Port;
  /** The terminal plugin of the setting terminalPlugin. */
  plugin: () => Promise<string>;
  /** The settings of the plugin, for the auto GUI of each app. */
  settings: () => Promise<Record<string, unknown>>;
  /** Opens or selects the GUI tab of the terminal tab, as agent-gui.show. */
  show: (tab: string) => Promise<unknown>;
  /** Opens the GUI tab of the terminal tab for the auto GUI. */
  open: (tab: string) => Promise<unknown>;
  failed: (text: string) => void;
}): ActionHost {
  const followed = new Map<string, Followed>();
  // The agent tabs of the first grid value: a tab that runs an agent before the host starts opens no GUI tab by itself.
  let known: Set<string> | null = null;
  const opened = new Set<string>();
  let chain = Promise.resolve();
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

  function presses(tab: string, value: unknown): void {
    const entry = followed.get(tab);
    if (entry === undefined) return;
    const { presses: list, sequence } = actionsOf(value);
    if (entry.handled === null) {
      entry.handled = sequence;
      return;
    }
    for (const press of list) {
      if (press.seq <= entry.handled) continue;
      entry.handled = press.seq;
      if (press.id !== ACTION || press.owner !== OWNER) continue;
      show(press.tab).catch((error) => failed(`${ACTION} ${press.tab}: ${message(error)}`));
    }
    entry.handled = Math.max(entry.handled, sequence);
  }

  async function apply(value: unknown): Promise<void> {
    let name: string;
    try {
      name = await plugin();
    } catch (error) {
      failed(message(error));
      return;
    }
    const tabs = agentTabs(value as Grid | null, name);
    const held = new Set((value as Grid | null)?.cards?.flatMap((card) => (card.tabs ?? []).filter((entry) => entry.plugin === name).map((entry) => entry.tab)) ?? []);
    for (const [tab, entry] of followed) {
      if (tabs.has(tab)) continue;
      entry.stop();
      followed.delete(tab);
      // A tab that runs an agent again later is a new start of it.
      known?.delete(tab);
      opened.delete(tab);
      // The action of a tab whose agent ended opens nothing to follow; a closed tab took its actions with it.
      if (held.has(tab)) await port.call(`${name}.action.clear`, { tab, id: ACTION }, { surface: tab }).catch((error) => failed(`${name}.action.clear ${tab}: ${message(error)}`));
    }
    const first = known === null;
    if (first) known = new Set(tabs.keys());
    for (const [tab, app] of tabs) {
      if (followed.has(tab)) continue;
      const entry: Followed = { app, handled: null, stop: () => {} };
      followed.set(tab, entry);
      entry.stop = port.watch(`${name}.actions`, (actions) => presses(tab, actions), { surface: tab });
      try {
        await port.call(`${name}.action.set`, { tab, id: ACTION, label: LABEL, owner: OWNER }, { surface: tab });
      } catch (error) {
        entry.stop();
        followed.delete(tab);
        failed(`${name}.action.set ${tab}: ${message(error)}`);
        continue;
      }
      if (first || known!.has(tab) || opened.has(tab)) continue;
      opened.add(tab);
      const auto = (await settings())?.[AGENT_APPS[app]];
      if (auto === true) await open(tab).catch((error) => failed(`auto GUI ${tab}: ${message(error)}`));
    }
  }

  return {
    grid(value) {
      chain = chain.then(() => apply(value));
      return chain;
    },
    tabs: () => [...followed.keys()],
    stop() {
      for (const entry of followed.values()) entry.stop();
      followed.clear();
    },
  };
}
