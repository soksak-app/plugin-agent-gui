// The tab overlay of the plugin (docs/spec/gui.md#tab-overlay): the GUI is the overlay agent-gui.gui over a terminal tab whose program is an
// agent app, which core offers on that tab, shows and hides with its toggle and core.tab.overlay, and keeps as long as the tab lives.
import type { Port } from "./port";

/** The overlay name of the GUI: the id of the plugin and the id of its entry of tabOverlays. */
export const OVERLAY = "agent-gui.gui";

/** Shows (shown true) or hides the GUI over the terminal tab with core.tab.overlay. */
export async function showOverlay(port: Port, tab: string, shown: boolean): Promise<null> {
  await port.call("core.tab.overlay", { tab, overlay: OVERLAY, shown });
  return null;
}
