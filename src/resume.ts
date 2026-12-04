// The resume of an ended agent from the GUI tab (docs/spec/gui.md#resume): the values of agents.session.resume from the last meta values
// that the GUI read, and the terminal tab of core.grid that shows the owned session that the resume opened.
import type { Grid } from "./port";
import type { Meta } from "./session";

/** The params of agents.session.resume. */
export interface ResumeTarget {
  kind: string;
  session: string;
  cwd: string;
  home: string;
}

const text = (value: unknown): value is string => typeof value === "string" && value !== "";

/** The params of agents.session.resume of the meta values, or null while they lack the kind, the session, the folder or the home. */
export function resumeOf(meta: Meta | null): ResumeTarget | null {
  if (meta === null) return null;
  const { kind, session, cwd, home } = meta;
  if (!text(kind) || !text(session) || !text(cwd) || !text(home)) return null;
  return { kind, session, cwd, home };
}

/** The tab of the grid whose parameter session is the owned session, or null. */
export function tabShowing(grid: Grid | null, session: string): string | null {
  for (const card of grid?.cards ?? []) {
    for (const entry of card.tabs ?? []) if (entry.params?.session === session) return entry.tab;
  }
  return null;
}
