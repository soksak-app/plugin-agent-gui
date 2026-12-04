// The port of a GUI tab to the window: the commands it runs (core, the agents plugin), the statuses it watches and the settings of the
// plugin. main.ts makes it from the view bridge; the tests answer it as the exposure answers.

export interface Port {
  /**
   * Runs a command of core, of a plugin of dependencies or of the terminal plugin of the setting terminalPlugin and resolves with its result;
   * surface names the surface that answers, such as the terminal tab of an action.
   */
  call(name: string, params: Record<string, unknown>, options?: { surface?: string }): Promise<any>;
  /**
   * Watches a status of core or of one of those plugins, on the surface that the options name; the listener gets each value. Returns the
   * function that ends the watch.
   */
  watch(name: string, listener: (value: unknown) => void, options?: { surface?: string }): () => void;
  /** The settings of the plugin. */
  settings(): Promise<Record<string, unknown>>;
}

/** The program state of a tab, as core.grid reports it. */
export interface Program {
  state: string;
  pid?: number | null;
  app?: string | null;
  kind?: string | null;
  message?: string | null;
}

/** A tab of a card of core.grid. */
export interface GridTab {
  tab: string;
  plugin: string;
  title?: string;
  active?: boolean;
  params?: Record<string, unknown> | null;
  program?: Program | null;
}

/** The members of core.grid that the GUI reads: the content cards with their tabs. */
export interface Grid {
  cards: Array<{ id: string; tabs: GridTab[] }>;
}

/** The card and the entry of a tab of the grid, or null. */
export function findTab(grid: Grid | null, tab: string): { card: string; entry: GridTab } | null {
  for (const card of grid?.cards ?? []) {
    for (const entry of card.tabs ?? []) if (entry.tab === tab) return { card: card.id, entry };
  }
  return null;
}
