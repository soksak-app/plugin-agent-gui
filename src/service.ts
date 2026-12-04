// The service of agent-gui (docs/spec/gui.md#service): the view of the plugin without presentation that each window that loads the
// plugin runs, whatever its layout and sidebars. It serves agent-gui.show, so the command runs with no GUI tab open, and runs the auto GUI
// (src/auto-gui.ts) on the values of core.grid. It draws nothing and sends nothing to the terminal plugin.
import { createAutoGui, type AutoGui } from "./auto-gui";
import { showGui, terminalPlugin } from "./pairing";
import type { Grid, Port } from "./port";

export interface Service {
  commands: Record<string, (params: Record<string, any>) => Promise<unknown>>;
  auto: AutoGui;
  dispose(): void;
}

export function startService({ port, failed = () => {} }: { port: Port; failed?: (text: string) => void }): Service {
  let grid: Grid | null = null;
  const show = (tab: string) => showGui(port, grid, { tab });
  const auto = createAutoGui({
    plugin: () => terminalPlugin(port),
    settings: () => port.settings(),
    open: show,
    failed,
  });
  const stop = port.watch("core.grid", (value) => {
    grid = value as Grid | null;
    void auto.grid(value);
  });
  return {
    commands: { "agent-gui.show": (params) => show((params as { tab: string }).tab) },
    auto,
    dispose() {
      stop();
    },
  };
}
