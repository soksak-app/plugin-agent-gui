// The [GUI] action on the agent terminal tabs (docs/spec/gui.md#tab-action). A GUI tab sets the action agent-gui.show on each agent tab
// that the agents plugin follows, through the terminal plugin of the setting terminalPlugin, and watches the status <plugin>.actions of
// that plugin: a new press of the action, a sequence above the one the page saw first, opens or selects the GUI tab of that terminal tab.
// The plugin id comes from the setting, never a fixed name.
import type { Port } from "./port";

export const ACTION = "agent-gui.show";
export const LABEL = "GUI";
export const OWNER = "agent-gui";

/** One press record of the status of the terminal: the tab, the action, its owner and the sequence of its last press. */
export interface Press {
  tab: string;
  id: string;
  owner: string | null;
  sequence: number;
}

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * The press records of a value of <plugin>.actions: a list of action records, or an object whose actions member is one, or an object of
 * tab to its list. A record without a numeric sequence has not been pressed: its sequence is 0.
 */
export function pressesOf(value: unknown): Press[] {
  const records: Array<Record<string, unknown>> = [];
  const take = (list: unknown, tab?: string) => {
    if (!Array.isArray(list)) return;
    for (const entry of list) if (isObject(entry)) records.push(tab === undefined ? entry : { tab, ...entry });
  };
  if (Array.isArray(value)) take(value);
  else if (isObject(value)) {
    if (Array.isArray(value.actions)) take(value.actions);
    else if (isObject(value.tabs)) for (const [tab, list] of Object.entries(value.tabs)) take(list, tab);
  }
  const presses: Press[] = [];
  for (const record of records) {
    const sequence = typeof record.sequence === "number" ? record.sequence : typeof record.presses === "number" ? record.presses : 0;
    if (typeof record.tab !== "string" || typeof record.id !== "string") continue;
    presses.push({ tab: record.tab, id: record.id, owner: typeof record.owner === "string" ? record.owner : null, sequence });
  }
  return presses;
}

export interface TabActions {
  /** Sets the action on each tab of the list that does not hold it yet. */
  sync(tabs: string[]): Promise<void>;
  /** Takes a value of the status <plugin>.actions. */
  actions(value: unknown): void;
  /** Starts the watch of <plugin>.actions; resolves with the plugin, or rejects while the setting names none. */
  start(): Promise<string>;
  stop(): void;
}

export function createTabActions({ port, plugin, show, failed }: {
  port: Port;
  plugin: () => Promise<string>;
  show: (tab: string) => Promise<unknown>;
  failed: (text: string) => void;
}): TabActions {
  const set = new Set<string>();
  // The sequence of each tab that the page saw first; a press before the page started opens nothing.
  const seen = new Map<string, number>();
  let stopWatch: (() => void) | null = null;
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

  const self: TabActions = {
    async sync(tabs) {
      const name = await plugin();
      for (const tab of set) if (!tabs.includes(tab)) set.delete(tab);
      for (const tab of tabs) {
        if (set.has(tab)) continue;
        set.add(tab);
        try {
          await port.call(`${name}.action.set`, { tab, id: ACTION, label: LABEL, owner: OWNER });
        } catch (error) {
          set.delete(tab);
          failed(`${name}.action.set ${tab}: ${message(error)}`);
        }
      }
    },
    actions(value) {
      for (const press of pressesOf(value)) {
        if (press.id !== ACTION || (press.owner !== null && press.owner !== OWNER)) continue;
        const before = seen.get(press.tab);
        seen.set(press.tab, press.sequence);
        if (before === undefined || press.sequence <= before) continue;
        show(press.tab).catch((error) => failed(`${ACTION} ${press.tab}: ${message(error)}`));
      }
    },
    async start() {
      const name = await plugin();
      stopWatch?.();
      stopWatch = port.watch(`${name}.actions`, (value) => self.actions(value));
      return name;
    },
    stop() {
      stopWatch?.();
      stopWatch = null;
    },
  };
  return self;
}
