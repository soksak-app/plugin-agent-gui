// The pairing of a GUI tab with a terminal tab (docs/spec/gui.md#pairing). A GUI tab names its terminal tab in its parameter tab and
// stands in the card of that tab; agent-gui.show opens or selects it there, and agent-gui.tui selects the terminal tab.
import { findTab, type Grid, type Port } from "./port";

export const PLUGIN = "agent-gui";

/** The terminal plugin of the setting terminalPlugin; refused while the setting names none. */
export async function terminalPlugin(port: Port): Promise<string> {
  const value = (await port.settings())?.terminalPlugin;
  if (typeof value !== "string" || value === "") throw new Error("setting terminalPlugin names no terminal plugin; choose one in the settings tab");
  return value;
}

/**
 * The command agent-gui.show {tab}: opens the GUI tab of the terminal tab in the card of that tab, or selects it when the window has it,
 * with core.layout.open, which selects the tab of the plugin with the same params. Returns {tab} of the GUI tab.
 */
export async function showGui(port: Port, grid: Grid | null, { tab }: { tab: string }): Promise<{ tab: string | null }> {
  if (typeof tab !== "string" || tab === "") throw new Error("tab must be the identifier of a terminal tab");
  const plugin = await terminalPlugin(port);
  const found = findTab(grid, tab);
  if (found === null) throw new Error(`tab ${tab} is not in the window`);
  if (found.entry.plugin !== plugin) throw new Error(`tab ${tab} is a tab of ${found.entry.plugin}, not of the terminal plugin ${plugin}`);
  const result = await port.call("core.layout.open", { card: found.card, plugin: PLUGIN, params: { tab } });
  return { tab: typeof result?.tab === "string" ? result.tab : null };
}

/** The command agent-gui.tui: selects the terminal tab of the GUI tab. */
export async function selectTui(port: Port, grid: Grid | null, tab: string): Promise<null> {
  if (findTab(grid, tab) === null) throw new Error(`the terminal tab ${tab} is not in the window`);
  await port.call("core.layout.select", { tab });
  return null;
}
