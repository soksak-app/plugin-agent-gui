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
  /** The generation of the items that the agents plugin names, or null for an agents plugin that names none. */
  generation?: number | null;
  error: string | null;
  /** Whether the error is a refused read of the session, or the failure of a command that fail() stated. */
  errorOf?: "read" | "command";
  /** Whether the agents plugin has not read the session of the tab yet, which is no error: the GUI reads it once its row names it. */
  pending?: boolean;
}

/**
 * Whether two items are the same item of a session: the same kind with the same identifier, or for an item without one, such as a notice
 * or the end of a turn, the same content, because two notices may have the same time.
 */
function sameItem(a: Item | undefined, b: Item | undefined): boolean {
  if (a === undefined || b === undefined || a.kind !== b.kind) return false;
  if ("id" in a && "id" in b) return a.id === b.id;
  return JSON.stringify(a) === JSON.stringify(b);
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
  /** Shows the text as the error of the view until the next read. */
  fail(text: string): void;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

// The refusals of the agents plugin for a session that it has not read yet: a tab that it does not follow yet, such as right after the
// agent started, and a tab whose session it has not located yet, such as Codex that asks a question before it writes its session. The row
// of the tab in agents.session.list changes when the session is read, and that change reads it again.
const PENDING = [/^tab \S+ runs no agent of a known kind$/u, /^the session of tab \S+ is not read yet$/u];
export const notReadYet = (text: string): boolean => PENDING.some((pattern) => pattern.test(text));

export function createFollower({ port, tab, changed, window = WINDOW }: { port: Port; tab: string; changed: (view: SessionView) => void; window?: number }): Follower {
  const view: SessionView = {
    tab, paired: false, program: null, kind: null, session: null, title: null, total: 0, start: 0, items: [], tools: {}, meta: null, error: null,
  };
  let loaded = false;
  let running: Promise<void> | null = null;
  let again = false;
  let lastProgram = "";
  let lastRow = "";

  // A call of the session of the tab.
  const ask = (name: string, params: Record<string, unknown>) => port.call(name, { tab, ...params });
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
      view.generation = typeof head.generation === "number" ? head.generation : null;
      loaded = true;
    }
    let from = resume();
    // The items of a session only grow while the generation that the agents plugin names stays, so the read goes on from the end. An
    // agents plugin that names no generation is checked by the last loaded item before from, which the read takes again.
    let check = (view.generation ?? null) === null && from > view.start ? from - 1 : null;
    for (;;) {
      const page = await read(check ?? from, READ_MAX);
      // A new session of the tab, such as after a clear, a session that is shorter than the loaded items, or a session whose item before
      // the read is not the loaded one, such as one whose reader placed a notice among its earlier records, starts over.
      const kept = check === null || (page.from === check && sameItem(page.items[0], view.items[check - view.start]));
      const generation = typeof page.generation === "number" ? page.generation : null;
      if (page.session !== view.session || page.total < view.start + view.items.length || !kept || generation !== (view.generation ?? null)) {
        view.generation = generation;
        reset(page.session, page.total);
        from = view.start;
        check = null;
        continue;
      }
      view.kind = page.kind;
      view.title = page.title;
      view.total = page.total;
      place(page.from, page.items, page.tools);
      check = null;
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
        view.pending = false;
      } catch (error) {
        // After the agent of the tab ended, the agents plugin refuses the read of the tab; the ended line says it, and the conversation
        // stays as it was read last. A session that the agents plugin has not read yet is no error.
        const text = message(error);
        view.pending = runs() && notReadYet(text);
        view.error = runs() && !view.pending ? text : null;
        view.errorOf = "read";
        // A session not read yet still has meta values, such as the question that the agent app asks before it writes its session, which
        // the agents plugin reads from the screen; a refusal of them keeps the pending line.
        if (view.pending) view.meta = await ask("agents.session.meta", {}).then(parseMeta, () => view.meta);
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
      if (page.session !== view.session || (typeof page.generation === "number" && page.generation !== (view.generation ?? null))) {
        void refresh();
        throw new Error("the session of the tab changed; the GUI reads it again");
      }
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
      if (!runs()) {
        view.error = null;
        view.pending = false;
      }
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
    fail(text) {
      view.error = text;
      view.errorOf = "command";
      changed(view);
    },
  };
}
