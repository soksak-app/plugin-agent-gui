// The page of the GUI (ui/gui.html, the page of the tab overlay agent-gui.gui of plugin.json): it builds the page of src/page.ts over the
// view bridge for the terminal tab of its start values and registers its commands, its status and its elements. docs/spec/gui.md states
// what the page shows.
import { connect, register } from "./bridge";
import { createUi } from "@soksak/plugin-api/ui";
import { startPage } from "./page";

const page = connect("agent-gui");
const tab = (page.start.params as { tab?: unknown } | null)?.tab;
if (typeof tab !== "string" || tab === "") {
  page.failed("the GUI has no terminal tab in its start values");
  document.body.textContent = "이 GUI 는 따라갈 터미널 탭을 모른다.";
  throw new Error("the GUI has no terminal tab in its start values");
}
const root = document.body;
// The kit of core draws every control; each one runs its command through the binder of the exposure of the view, which also delegates the
// presses of the elements that name a command, so a press runs its command once.
const ui = createUi({ root: document, binder: { bind: page.expose.bind }, report: (error) => page.failed(error instanceof Error ? error.message : String(error)) });
const gui = startPage({ port: page.port, ui, root, tab });
await page.expose.status("agent-gui.view", gui.status, gui.subscribe);
await register(page, root, gui.commands, ["agent-gui.ended", "agent-gui.ended.terminal", "agent-gui.ended.resume", "agent-gui.screen-error", "agent-gui.screen-error.terminal", "agent-gui.reconnect", "agent-gui.conversation", "agent-gui.row", "agent-gui.older", "agent-gui.wait", "agent-gui.wait.choice", "agent-gui.wait.terminal", "agent-gui.panel", "agent-gui.panel.toggle", "agent-gui.status-line",
  "agent-gui.queue.chip", "agent-gui.queue.remove", "agent-gui.input", "agent-gui.stop", "agent-gui.send", "agent-gui.fold", "agent-gui.warnings", "agent-gui.wait.field", "agent-gui.wait.action", "agent-gui.wait.link", "agent-gui.wait.form", "agent-gui.wait.form.field"]);
