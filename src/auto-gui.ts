// The agent tabs of the window and the auto GUI (docs/spec/gui.md#auto-gui), which the section agent-gui.actions runs. An agent tab is a
// tab of core.grid of the terminal plugin of the setting terminalPlugin whose program is an agent app. With the setting of the app on, a
// tab that starts an agent app opens its GUI tab once for that start. The [GUI] button of the terminal tabs is the tab action of
// plugin.json, which core draws and runs (docs/spec/gui.md#tab-action).
import type { Grid } from "./port";

/** The apps that the terminal reports for the agent CLIs whose sessions the agents plugin follows, with the setting of their auto GUI. */
export const AGENT_APPS: Record<string, string> = { "claude-code": "autoClaude", codex: "autoCodex" };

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

export interface AutoGui {
  /** Takes a value of core.grid; resolves when the openings that it starts were sent. */
  grid(value: unknown): Promise<void>;
  /** The agent tabs of the last value. */
  tabs(): string[];
}

export function createAutoGui({ plugin, settings, open, failed }: {
  /** The terminal plugin of the setting terminalPlugin. */
  plugin: () => Promise<string>;
  /** The settings of the plugin, for the auto GUI of each app. */
  settings: () => Promise<Record<string, unknown>>;
  /** Opens the GUI tab of the terminal tab, as agent-gui.show. */
  open: (tab: string) => Promise<unknown>;
  failed: (text: string) => void;
}): AutoGui {
  // The agent tabs of the last value, or null before the first: a tab that runs an agent before the section starts opens no GUI tab.
  let running: Map<string, string> | null = null;
  let chain = Promise.resolve();
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

  async function apply(value: unknown): Promise<void> {
    let name: string;
    try {
      name = await plugin();
    } catch (error) {
      failed(message(error));
      return;
    }
    const tabs = agentTabs(value as Grid | null, name);
    const before = running;
    running = tabs;
    if (before === null) return;
    for (const [tab, app] of tabs) {
      // A tab that runs an agent again after it left the agent app is a new start of it.
      if (before.has(tab)) continue;
      const auto = (await settings())?.[AGENT_APPS[app]];
      if (auto === true) await open(tab).catch((error) => failed(`auto GUI ${tab}: ${message(error)}`));
    }
  }

  return {
    grid(value) {
      chain = chain.then(() => apply(value));
      return chain;
    },
    tabs: () => [...(running?.keys() ?? [])],
  };
}
