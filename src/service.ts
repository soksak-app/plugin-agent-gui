// The service of agent-gui (docs/spec/gui.md#service): the view of the plugin without presentation that each window that loads the
// plugin runs, whatever its layout and sidebars. It runs the auto GUI (src/auto-gui.ts) on the values of core.grid, so the GUI shows over
// a tab that starts an agent with no page of the plugin open. It serves no command, draws nothing and sends nothing to the terminal plugin.
import { createAutoGui, type AutoGui } from "./auto-gui";
import { showOverlay } from "./overlay";
import type { Port } from "./port";

export interface Service {
  auto: AutoGui;
  dispose(): void;
}

export function startService({ port, failed = () => {} }: { port: Port; failed?: (text: string) => void }): Service {
  const auto = createAutoGui({
    settings: () => port.settings(),
    show: (tab) => showOverlay(port, tab, true),
    failed,
  });
  const stop = port.watch("core.grid", (value) => void auto.grid(value));
  return {
    auto,
    dispose() {
      stop();
    },
  };
}
