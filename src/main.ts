// The page of a GUI tab (ui/gui.html, the view surface of plugin.json). It starts the view bridge of the plugin API
// (core docs/spec/native-surfaces.md#view-surfaces), builds the page of src/page.ts over a port of the bridge, and registers the
// commands, the elements and the status that plugin.json declares. docs/spec/gui.md states what the page shows.
import { createExpose } from "@soksak/plugin-api";
import { createViewBridge, type ViewBridge } from "@soksak/plugin-api/view";
import manifest from "../plugin.json";
import { startPage } from "./page";
import type { Port } from "./port";

const where = "agent-gui";
const bridge: ViewBridge = createViewBridge({
  handler: window.webkit.messageHandlers["sok-view"],
  report: (event) => { if (event.kind !== "open-calls") void bridge.runtime.error("view calls", JSON.stringify(event)); },
});
const reportError = (text: string) => void bridge.runtime.error(where, text);

const start = window.sokSurface;
if (start === null || start === undefined) throw new Error("the GUI tab has no start values: window.sokSurface is missing");
const tab = (start.params as { tab?: unknown } | null)?.tab;
if (typeof tab !== "string" || tab === "") {
  reportError("the GUI tab has no parameter tab");
  document.body.textContent = "이 GUI 탭은 짝 지을 터미널 탭을 모른다.";
  throw new Error("the GUI tab has no parameter tab");
}

// The exposure port of the page: commands go through the command layer of the bridge, statuses and elements through its exposure.
const expose = createExpose({
  register: (kind, name) => (kind === "command" ? Promise.resolve() : bridge.exposure.register(kind, name).then(() => undefined)),
  onRequest: (answer) => bridge.runtime.native.on("exposure-request", answer),
  reply: bridge.exposure.reply,
  changed: bridge.exposure.changed,
  report: (text) => bridge.runtime.error(where, text),
}, () => start.declarations);

const port: Port = {
  call: (name, params) => bridge.calls.request(name, params),
  watch: (name, listener) => bridge.runtime.status.watch(name, listener),
  settings: async () => ((await bridge.runtime.settings.read()) ?? {}) as Record<string, unknown>,
};

const root = document.body;
const page = startPage({ port, root, tab, failed: reportError });
const failed = (error: unknown) => reportError(error instanceof Error ? error.message : String(error));

await Promise.all([
  ...Object.entries(page.commands).flatMap(([name, handler]) => [expose.command(name, handler), bridge.commands.register(name, handler)]),
  expose.status("agent-gui.view", page.status, page.subscribe),
  ...manifest.exposes.element.map(({ name }) => expose.element(name, () => [...root.querySelectorAll(`[data-expose="${name}"]`)])),
]);
await expose.delegate(root, { failed });
