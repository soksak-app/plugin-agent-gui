// Opens the page of the GUI over the terminal tab t on the mock of the exposure boundary, with a binder that runs its controls through their declared commands.
import { createBinder } from "@soksak/plugin-api";
import { createUi } from "@soksak/plugin-api/ui";
import manifest from "../plugin.json";
import { startPage } from "../src/page";
import { createMockPort } from "./mock-port";
import { after, type Look } from "./replay";

const declared = new Set(manifest.exposes.commands.map((command) => command.name));

// The view starts at the time 0 unless a test names its time, so the recorded prompts are after its start.
export function open(text = "Use the Bash tool") {
  return openLook(after(text));
}

/** Opens the page with the agents commands answering from the look. */
export function openLook(look: Look | null, { state = null as unknown, wide = true, now = (): number => 0 } = {}) {
  const root = document.body;
  root.replaceChildren();
  const port = createMockPort({ look, state });
  // The binder of the view runs each control of the kit through its declared command, as the exposure of the view does in the window.
  const failures: unknown[] = [];
  const binder = createBinder((name, params) => page.commands[name](params), { check: (name) => { if (!declared.has(name)) throw new Error(`${name} is not declared`); } });
  const ui = createUi({ root: document, binder, report: (error) => failures.push(error) });
  const page = startPage({ port, ui, root, tab: "t", wide: () => wide, now });
  return { port, page, binder, root, failures };
}


/** Whether the element of the selector is hidden: absent from the page, or with the attribute hidden. */
export function hiddenOf(root: ParentNode, selector: string): boolean {
  const element = root.querySelector<HTMLElement>(selector);
  return element === null || element.hidden;
}
