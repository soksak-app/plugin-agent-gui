// The follower of the session of a terminal tab (docs/spec/gui.md#following). It reads the conversation with agents.session.read and the
// meta values with agents.session.meta, and reads again when the agents plugin or the window reports a change: the row of the tab in the
// status agents.session.list, or the program state and the presence of the tab in core.grid. A read again starts at the end of the
// loaded items, or at the first loaded call that was still running, so a call that ended is drawn again. A large session is loaded from
// its last window of items, and agent-gui.older loads the pages before it.
import { parseMeta, parsePage, type Item, type Meta, type Tool } from "./session";
import { findTab, type Grid, type Port, type Program } from "./port";
import { AGENT_APPS } from "./auto-gui";

/** The items that the first read loads at most, from the end of the session. */
export const WINDOW = 200;
/** The items of a page that agent-gui.older loads. */
export const OLDER = 200;
/** The largest count of one read that agents.session.read takes. */
const READ_MAX = 1000;

export interface SessionView {
  tab: string;
  /** Whether the window holds the terminal tab. */
  paired: boolean;
  program: Program | null;
  kind: string | null;
  session: string | null;
  title: string | null;
  total: number;
  /** The index of the first loaded item; items[i] is the item start + i. */
  start: number;
  items: Item[];
  tools: Record<string, Tool>;
  meta: Meta | null;
  error: string | null;
}

export interface Follower {
  view(): SessionView;
  /** Reads the session again; a call while a read runs makes one more read after it. */
  refresh(): Promise<void>;
  /** Loads the page before the first loaded item. */
  older(): Promise<{ from: number; total: number }>;
  /** Takes a value of core.grid. */
  grid(value: unknown): void;
  /** Takes a value of agents.session.list. */
  rows(value: unknown): void;
  /** Follows another terminal tab from its start; the next value of core.grid reads it. Keeps the meta values until the first read. */
  pair(tab: string): void;
  /** Shows the text as the error of the view until the next read. */
  fail(text: string): void;
}

/** The end of a read that a new pairing made stale. */
class Stale extends Error {
  constructor() {
    super("the GUI tab follows another terminal tab; the GUI reads it again");
  }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createFollower({ port, tab: first, changed, window = WINDOW }: { port: Port; tab: string; changed: (view: SessionView) => void; window?: number }): Follower {
  let tab = first;
  // The count of pairings; a read of an earlier pairing is dropped.
  let pairing = 0;
  const view: SessionView = {
    tab, paired: false, program: null, kind: null, session: null, title: null, total: 0, start: 0, items: [], tools: {}, meta: null, error: null,
  };
  let loaded = false;
  let running: Promise<void> | null = null;
  let again = false;
  let lastProgram = "";
  let lastRow = "";

  // A call of the session of the tab, refused as stale when the GUI tab paired with another tab while it ran.
  const ask = async (name: string, params: Record<string, unknown>) => {
    const at = pairing;
    const value = await port.call(name, { tab, ...params });
    if (at !== pairing) throw new Stale();
    return value;
  };
  const read = async (from: number, count: number) => parsePage(await ask("agents.session.read", { from, count }));

  // Places the items of a page at their indexes and takes its calls.
  const place = (from: number, items: Item[], tools: Record<string, Tool>) => {
    for (const [offset, item] of items.entries()) view.items[from + offset - view.start] = item;
    Object.assign(view.tools, tools);
  };

  // The index to read again from: the end of the loaded items, or the first loaded call that was still running.
  const resume = (): number => {
    const end = view.start + view.items.length;
    for (const [offset, item] of view.items.entries()) {
      if (item.kind !== "tool") continue;
      const state = view.tools[item.id]?.state;
      if (state === "running" || state === "waiting") return view.start + offset;
    }
    return end;
  };

  // Whether the terminal tab runs an agent app, whose session the agents plugin reads.
  const runs = () => view.paired && typeof view.program?.app === "string" && Object.hasOwn(AGENT_APPS, view.program.app);

  const reset = (session: string | null, total: number) => {
    view.session = session;
    view.total = total;
    view.start = Math.max(0, total - window);
    view.items = [];
    view.tools = {};
  };

  async function readAll(): Promise<void> {
    if (!loaded) {
      const head = await read(0, 1);
      reset(head.session, head.total);
      loaded = true;
    }
    let from = resume();
    for (;;) {
      const page = await read(from, READ_MAX);
      // A new session of the tab, such as after a clear, or a session that is shorter than the loaded items starts over.
      if (page.session !== view.session || page.total < view.start + view.items.length) {
        reset(page.session, page.total);
        from = view.start;
        continue;
      }
      view.kind = page.kind;
      view.title = page.title;
      view.total = page.total;
      place(page.from, page.items, page.tools);
      if (page.items.length === 0 || page.next >= page.total) break;
      from = page.next;
    }
    view.meta = parseMeta(await ask("agents.session.meta", {}));
  }

  async function run(): Promise<void> {
    do {
      again = false;
      try {
        await readAll();
        view.error = null;
      } catch (error) {
        if (error instanceof Stale) {
          again = true;
          continue;
        }
        // After the agent of the tab ended, the agents plugin refuses the read of the tab; the ended line says it, and the conversation
        // stays as it was read last.
        view.error = runs() ? message(error) : null;
      }
      changed(view);
    } while (again);
  }

  function refresh(): Promise<void> {
    if (running !== null) {
      again = true;
      return running;
    }
    running = run().finally(() => { running = null; });
    return running;
  }

  return {
    view: () => view,
    refresh,
    async older() {
      if (running !== null) await running;
      if (view.start === 0) return { from: 0, total: view.total };
      const from = Math.max(0, view.start - OLDER);
      const page = await read(from, view.start - from);
      if (page.session !== view.session) throw new Error("the session of the tab changed; the GUI reads it again");
      view.items = [...page.items, ...view.items];
      view.start = from;
      Object.assign(view.tools, page.tools);
      changed(view);
      return { from: view.start, total: view.total };
    },
    grid(value) {
      const found = findTab(value as Grid | null, tab);
      const paired = found !== null;
      const program = found?.entry.program ?? null;
      const key = JSON.stringify(program);
      const moved = paired !== view.paired || key !== lastProgram;
      view.paired = paired;
      view.program = program;
      lastProgram = key;
      if (!moved) return;
      if (!runs()) view.error = null;
      changed(view);
      if (runs()) void refresh();
    },
    rows(value) {
      const row = Array.isArray(value) ? value.find((entry) => entry?.tab === tab) ?? null : null;
      const key = JSON.stringify(row);
      if (key === lastRow) return;
      lastRow = key;
      if (row !== null) void refresh();
    },
    pair(next) {
      if (next === tab) return;
      tab = next;
      pairing += 1;
      loaded = false;
      lastProgram = "";
      lastRow = "";
      Object.assign(view, { tab, paired: false, program: null, kind: null, session: null, title: null, total: 0, start: 0, items: [], tools: {}, error: null });
    },
    fail(text) {
      view.error = text;
      changed(view);
    },
  };
}
