// @vitest-environment jsdom
// The agent tabs, the auto GUI and the service that runs them (docs/spec/gui.md#service, docs/spec/gui.md#auto-gui), on the mock of the
// exposure boundary: the agent tabs of core.grid on which core offers the GUI, the GUI shown over a tab at a start of an agent with
// core.tab.overlay, and a service that serves no command and sends nothing to the terminal plugin.
import { describe, expect, it } from "vitest";
import { AGENT_APPS, agentTabs, createAutoGui } from "../src/auto-gui";
import { startService } from "../src/service";
import type { Grid, GridTab } from "../src/port";
import { createMockPort, settle } from "./mock-port";

// A tab of core.grid: core offers the overlay of the GUI on a tab of the category terminal whose program is an agent app.
const tabOf = (tab: string, app: string | null, shown: boolean | null = false): GridTab => ({
  tab, plugin: "term-x", title: `title ${tab}`, params: {}, program: app === null ? null : { state: "idle", pid: 1, app },
  overlays: shown === null ? [] : [{ overlay: "agent-gui.gui", label: "GUI", shown }],
});
const gridOf = (...tabs: GridTab[]): Grid => ({ cards: [{ id: "card", tabs }] });

function setup(settings: Record<string, unknown>) {
  const port = createMockPort({ settings });
  const shown: string[] = [];
  const failures: string[] = [];
  const auto = createAutoGui({ settings: () => port.settings(), show: async (tab) => { shown.push(tab); }, failed: (text) => failures.push(text) });
  return { port, auto, shown, failures };
}

describe("agent tabs", () => {
  it("lists the tabs that run an agent app and offer the GUI, with whether it is shown", () => {
    expect([...agentTabs(gridOf(tabOf("a", "claude-code"), tabOf("b", "codex", true), tabOf("c", "zsh"), tabOf("d", null), tabOf("e", "claude-code", null)))])
      .toEqual([["a", { app: "claude-code", shown: false }], ["b", { app: "codex", shown: true }]]);
  });
});

describe("auto GUI", () => {
  it("shows the GUI over a tab that starts the agent of a setting that is on, once for each start", async () => {
    const { auto, shown } = setup({ autoClaude: true, autoCodex: false });
    await auto.grid(gridOf(tabOf("a", "claude-code")));
    expect(shown).toEqual([]);
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(shown).toEqual(["b"]);
    // The agent exits to the shell and starts again in the tab: a new start.
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "zsh"), tabOf("c", "codex")));
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(shown).toEqual(["b", "b"]);
    expect(auto.tabs()).toEqual(["a", "b", "c"]);
  });

  it("shows nothing while the settings are off, over a tab that shows the GUI already or over a tab without the overlay", async () => {
    const { auto, shown } = setup({ autoClaude: true });
    await auto.grid(gridOf());
    await auto.grid(gridOf(tabOf("b", "claude-code", true), tabOf("c", "codex"), tabOf("d", "claude-code", null)));
    expect(shown).toEqual([]);
  });

  it("reports a refused show with its tab", async () => {
    const port = createMockPort({ settings: { autoCodex: true } });
    const failures: string[] = [];
    const auto = createAutoGui({ settings: () => port.settings(), show: async () => { throw new Error("tab overlay agent-gui.gui does not match tab c"); }, failed: (text) => failures.push(text) });
    await auto.grid(gridOf());
    await auto.grid(gridOf(tabOf("c", "codex")));
    expect(failures).toEqual(["auto GUI c: tab overlay agent-gui.gui does not match tab c"]);
  });

  it("declares a switch for each agent app in the settings page, off by default", async () => {
    const manifest = (await import("../plugin.json")).default as { settings: Array<{ sections: Array<{ id: string; items: Array<{ component: string; key: string; default?: unknown }> }> }> };
    const auto = manifest.settings[0].sections.find((section) => section.id === "auto")!;
    expect(auto.items.map((item) => [item.component, item.key, item.default])).toEqual([["Toggle", "autoClaude", false], ["Toggle", "autoCodex", false]]);
    expect(Object.values(AGENT_APPS).sort()).toEqual(auto.items.map((item) => item.key).sort());
  });
});

describe("service", () => {
  it("runs the auto GUI with core.tab.overlay, watches only core.grid and sends nothing to the terminal plugin", async () => {
    const port = createMockPort({ settings: { autoClaude: true } });
    const service = startService({ port });
    port.emit("core.grid", gridOf(tabOf("c", "zsh", null)));
    await settle();
    expect(port.calls).toEqual([]);
    expect(port.watched()).toEqual(["core.grid"]);
    port.emit("core.grid", gridOf(tabOf("a", "claude-code"), tabOf("c", "zsh", null)));
    await settle();
    expect(port.calls).toEqual([{ name: "core.tab.overlay", params: { tab: "a", overlay: "agent-gui.gui", shown: true } }]);
    service.dispose();
    expect(port.watched()).toEqual([]);
  });
});
