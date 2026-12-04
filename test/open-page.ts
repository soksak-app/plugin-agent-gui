// Opens the page of a GUI tab on the mock of the exposure boundary, with a binder that runs its controls through their declared commands.
import { createBinder } from "@soksak/plugin-api";
import manifest from "../plugin.json";
import { startPage } from "../src/page";
import { createMockPort } from "./mock-port";
import { after } from "./replay";

const declared = new Set(manifest.exposes.commands.map((command) => command.name));

export function open(text = "Use the Bash tool", { failed }: { failed?: (text: string) => void } = {}) {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const port = createMockPort({ look: after(text) });
  const page = startPage({ port, root, tab: "t", surface: "gui", failed });
  // The binder of the page runs a control through the command of its data-command, as expose.delegate does in the window.
  const binder = createBinder((name, params) => page.commands[name](params), { check: (name) => { if (!declared.has(name)) throw new Error(`${name} is not declared`); } });
  binder.delegate(root);
  return { port, page, binder, root };
}

