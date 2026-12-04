// The section agent-gui.actions (docs/spec/gui.md#section): a view of the plugin in a sidebar that keeps running while the sidebar holds it,
// also while it is hidden. It lists the agent tabs of the window, each with a button that opens its GUI tab, serves agent-gui.show and runs
// the [GUI] action of the terminal tabs (src/action-host.ts).
import { control, el } from "./dom";
import { agentTabs, createActionHost } from "./action-host";
import { showGui, terminalPlugin } from "./pairing";
import type { Grid, Port } from "./port";

export const SECTION_CSS = `
html, body { margin: 0; }
body { font: 12px/1.5 -apple-system, BlinkMacSystemFont, sans-serif; color: var(--fg, CanvasText); background: transparent; }
.agents { list-style: none; margin: 0; padding: 4px 8px; }
.agents li { display: flex; gap: 6px; align-items: center; padding: 2px 0; }
.agents .name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agents button { font: inherit; font-size: 11px; padding: 0 6px; }
.empty { padding: 4px 8px; opacity: .6; }
`;

export interface ActionsSection {
  commands: Record<string, (params: Record<string, any>) => Promise<unknown>>;
  host: ReturnType<typeof createActionHost>;
  dispose(): void;
}

export function startSection({ port, root, failed = () => {} }: { port: Port; root: HTMLElement; failed?: (text: string) => void }): ActionsSection {
  let grid: Grid | null = null;
  const list = el("ul", { class: "agents" });
  const empty = el("div", { class: "empty" }, "창에 에이전트 탭이 없다.");
  root.append(el("style", {}, SECTION_CSS), list, empty);

  const show = (tab: string) => showGui(port, grid, { tab });
  const host = createActionHost({
    port,
    plugin: () => terminalPlugin(port),
    settings: () => port.settings(),
    show,
    // The auto GUI adds the GUI tab beside the terminal tab and keeps the terminal tab shown, where the person started the agent.
    open: async (tab) => {
      await show(tab);
      await port.call("core.layout.select", { tab });
    },
    failed,
  });

  async function draw(): Promise<void> {
    let plugin: string;
    try {
      plugin = await terminalPlugin(port);
    } catch {
      list.replaceChildren();
      empty.hidden = false;
      empty.textContent = "설정 terminalPlugin 이 터미널 플러그인을 정하지 않았다.";
      return;
    }
    const tabs = agentTabs(grid, plugin);
    const titles = new Map(grid?.cards.flatMap((card) => card.tabs.map((entry) => [entry.tab, entry.title ?? entry.tab] as const)) ?? []);
    list.replaceChildren(...[...tabs].map(([tab, app]) => el("li", { "data-tab": tab },
      el("span", { class: "name", title: app }, titles.get(tab) ?? tab),
      control(el("button", { type: "button" }, "GUI"), "agent-gui.show", "agent-gui.actions.open", { tab }))));
    empty.hidden = tabs.size > 0;
    empty.textContent = "창에 에이전트 탭이 없다.";
  }

  const stop = port.watch("core.grid", (value) => {
    grid = value as Grid | null;
    void draw();
    void host.grid(value);
  });

  return {
    commands: { "agent-gui.show": (params) => show((params as { tab: string }).tab) },
    host,
    dispose() {
      stop();
      host.stop();
    },
  };
}
