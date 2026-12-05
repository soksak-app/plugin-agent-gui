// The agent tabs of the window and the auto GUI (docs/spec/gui.md#auto-gui), which the service of the plugin runs. An agent tab is a tab
// of core.grid whose program is an agent app and on which core offers the overlay of the GUI. With the setting of the app on, a tab that
// starts an agent app shows its GUI once for that start, with core.tab.overlay.
import { OVERLAY } from "./overlay";
import type { Grid } from "./port";

/** The apps that the terminal reports for the agent CLIs whose sessions the agents plugin follows, with the setting of their auto GUI. */
export const AGENT_APPS: Record<string, string> = { "claude-code": "autoClaude", codex: "autoCodex" };

/** The tabs of the grid whose program is an agent app and that offer the overlay of the GUI, with that app and whether the GUI is shown. */
export function agentTabs(grid: Grid | null): Map<string, { app: string; shown: boolean }> {
  const tabs = new Map<string, { app: string; shown: boolean }>();
  for (const card of grid?.cards ?? []) {
    for (const entry of card.tabs ?? []) {
      const app = entry.program?.app;
      const overlay = entry.overlays?.find((each) => each.overlay === OVERLAY);
      if (typeof app === "string" && Object.hasOwn(AGENT_APPS, app) && overlay !== undefined) tabs.set(entry.tab, { app, shown: overlay.shown === true });
    }
  }
  return tabs;
}

export interface AutoGui {
  /** Takes a value of core.grid; resolves when the shows that it starts were sent. */
  grid(value: unknown): Promise<void>;
  /** The agent tabs of the last value. */
  tabs(): string[];
}

export function createAutoGui({ settings, show, failed }: {
  /** The settings of the plugin, for the auto GUI of each app. */
  settings: () => Promise<Record<string, unknown>>;
  /** Shows the GUI over the terminal tab. */
  show: (tab: string) => Promise<unknown>;
  failed: (text: string) => void;
}): AutoGui {
  // The agent tabs of the last value, or null before the first: a tab that runs an agent before the service starts shows no GUI, and a
  // reload of the window shows again only the GUI that the tab stored as shown.
  let running: Map<string, { app: string; shown: boolean }> | null = null;
  let chain = Promise.resolve();
  const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

  async function apply(value: unknown): Promise<void> {
    const tabs = agentTabs(value as Grid | null);
    const before = running;
    running = tabs;
    if (before === null) return;
    for (const [tab, { app, shown }] of tabs) {
      // A tab that runs an agent again after it left the agent app is a new start of it.
      if (before.has(tab) || shown) continue;
      let auto: unknown;
      try {
        auto = (await settings())?.[AGENT_APPS[app]];
      } catch (error) {
        failed(`auto GUI ${tab}: ${message(error)}`);
        continue;
      }
      if (auto === true) await show(tab).catch((error) => failed(`auto GUI ${tab}: ${message(error)}`));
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
