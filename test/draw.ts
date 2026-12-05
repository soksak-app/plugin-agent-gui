// The components of agent-gui over the view component kit of core, for the tests that draw rows or a conversation without a page. The
// binder refuses a command that plugin.json does not declare and records each run.
import { createBinder } from "@soksak/plugin-api";
import { createUi } from "@soksak/plugin-api/ui";
import manifest from "../plugin.json";
import { createComponents } from "../src/components";
import { Styles } from "../src/components-style";
import { createConversation, type RowContext, type WarningsState } from "../src/conversation";
import type { SessionView } from "../src/follow";

const declared = new Set(manifest.exposes.commands.map((command) => command.name));

export function kit() {
  const runs: Array<{ name: string; params: Record<string, unknown> }> = [];
  const failures: unknown[] = [];
  const binder = createBinder((name, params) => { runs.push({ name, params }); return null; }, { check: (name) => { if (!declared.has(name)) throw new Error(`${name} is not declared`); } });
  const ui = createUi({ root: document, binder, report: (error) => failures.push(error) });
  return { ui, c: createComponents(ui), runs, failures };
}

/** The context of the rows: every fold at its default, no prompt typed in the terminal and no warnings read. */
export function context(extra: Partial<RowContext> = {}): RowContext & { folds: () => Map<string, boolean> } {
  const folds = new Map<string, boolean>();
  return { fold: (key, folded) => ({ key, folded: folds.get(key) ?? folded }), folds: () => folds, terminal: new Set(), warnings: () => ({ phase: "idle" }) as WarningsState, ...extra };
}

/** Draws the view in a conversation of its own and answers its rows. */
export function drawView(view: SessionView, extra: Partial<RowContext> = {}) {
  const { c, runs } = kit();
  const container = document.createElement("main");
  document.head.replaceChildren(Styles());
  document.body.replaceChildren(container);
  const column = document.createElement("div");
  container.append(column);
  const conversation = createConversation(c, container, column, context(extra));
  conversation.draw(view);
  return { container, conversation, runs, rows: [...container.querySelectorAll<HTMLElement>('[data-expose="agent-gui.row"]')] };
}
