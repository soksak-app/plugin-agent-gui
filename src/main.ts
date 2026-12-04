// The page of a GUI tab (ui/gui.html, the view surface of plugin.json): it builds the page of src/page.ts over the view bridge and
// registers its commands, its status and its elements. docs/spec/gui.md states what the page shows.
import { connect, register } from "./bridge";
import { startPage } from "./page";

const page = connect("agent-gui");
const tab = (page.start.params as { tab?: unknown } | null)?.tab;
if (typeof tab !== "string" || tab === "") {
  page.failed("the GUI tab has no parameter tab");
  document.body.textContent = "이 GUI 탭은 짝 지을 터미널 탭을 모른다.";
  throw new Error("the GUI tab has no parameter tab");
}
const root = document.body;
const gui = startPage({ port: page.port, root, tab, surface: page.start.surface, failed: page.failed });
await page.expose.status("agent-gui.view", gui.status, gui.subscribe);
await register(page, root, gui.commands, ["agent-gui.tui", "agent-gui.ended", "agent-gui.ended.terminal", "agent-gui.ended.resume", "agent-gui.reconnect", "agent-gui.conversation", "agent-gui.row", "agent-gui.older", "agent-gui.wait", "agent-gui.wait.choice", "agent-gui.wait.terminal", "agent-gui.panel", "agent-gui.panel.toggle", "agent-gui.status-line",
  "agent-gui.queue.chip", "agent-gui.queue.remove", "agent-gui.input", "agent-gui.stop", "agent-gui.send"]);
