// Opens the page of the GUI over the terminal tab t on the mock of the exposure boundary, with a binder that runs its controls through their declared commands.
import { createBinder } from "@soksak/plugin-api";
import manifest from "../plugin.json";
import { startPage } from "../src/page";
import { createMockPort } from "./mock-port";
import { after, type Look } from "./replay";

const declared = new Set(manifest.exposes.commands.map((command) => command.name));

export function open(text = "Use the Bash tool") {
  return openLook(after(text));
}

/** Opens the page with the agents commands answering from the look. */
export function openLook(look: Look | null) {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const port = createMockPort({ look });
  const page = startPage({ port, root, tab: "t" });
  // The binder of the page runs a control through the command of its data-command, as expose.delegate does in the window.
  const binder = createBinder((name, params) => page.commands[name](params), { check: (name) => { if (!declared.has(name)) throw new Error(`${name} is not declared`); } });
  binder.delegate(root);
  return { port, page, binder, root };
}

