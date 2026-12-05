// The resume of an ended agent from the GUI (docs/spec/gui.md#resume): the values of agents.session.resume from the last meta values that
// the GUI read. The agents plugin types the resume at the prompt of the shell of the terminal tab, so the GUI over that tab follows it.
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
