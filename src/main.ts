// The page of a GUI tab (ui/gui.html, the view surface of plugin.json). It starts the view bridge of the plugin API
// (core docs/spec/native-surfaces.md#view-surfaces) and draws the frame of the tab; docs/spec/gui.md states what it shows.
import { createViewBridge, type ViewBridge } from "@soksak/plugin-api/view";

const bridge: ViewBridge = createViewBridge({
  handler: window.webkit.messageHandlers["sok-view"],
  report: (event) => { if (event.kind !== "open-calls") void bridge.runtime.error("view calls", JSON.stringify(event)); },
});
const params = window.sokSurface?.params as { tab?: unknown } | null | undefined;
if (typeof params?.tab !== "string") void bridge.runtime.error("agent-gui", "the GUI tab has no parameter tab");
