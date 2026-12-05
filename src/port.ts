// The port of the GUI to the window: the commands it runs (core, the agents plugin), the statuses it watches and the settings of the
// plugin. main.ts makes it from the view bridge; the tests answer it as the exposure answers.

export interface Port {
  /** Runs a command of core or of a plugin of dependencies and resolves with its result. */
  call(name: string, params: Record<string, unknown>): Promise<any>;
  /** Watches a status of core or of a plugin of dependencies; the listener gets each value. Returns the function that ends the watch. */
  watch(name: string, listener: (value: unknown) => void): () => void;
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
  /** The tab overlays of the tab, which core offers on it, and whether each is shown. */
  overlays?: Array<{ overlay: string; label?: string; shown: boolean }>;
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
