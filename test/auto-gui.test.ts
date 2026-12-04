// @vitest-environment jsdom
// The agent tabs, the auto GUI and the section that runs them (docs/spec/gui.md#section, docs/spec/gui.md#auto-gui), on the mock of the
// exposure boundary: the agent tabs of core.grid of the terminal plugin of the setting, the GUI tab opened at a start of an agent, and
// agent-gui.show served without a GUI tab. The section sends nothing to the terminal plugin: the [GUI] button is the tab action of plugin.json.
import { describe, expect, it } from "vitest";
import { AGENT_APPS, agentTabs, createAutoGui } from "../src/auto-gui";
import { terminalPlugin } from "../src/pairing";
import { startSection } from "../src/section";
import type { Grid } from "../src/port";
import { createMockPort, settle } from "./mock-port";

const PLUGIN = "term-x";
const tabOf = (tab: string, app: string | null, plugin = PLUGIN) => ({ tab, plugin, title: `title ${tab}`, params: {}, program: app === null ? null : { state: "idle", pid: 1, app } });
const gridOf = (...tabs: ReturnType<typeof tabOf>[]): Grid => ({ cards: [{ id: "card", tabs }] });

function setup(settings: Record<string, unknown> = { terminalPlugin: PLUGIN }) {
  const port = createMockPort({ settings });
  const opened: string[] = [];
  const failures: string[] = [];
  const auto = createAutoGui({
    plugin: () => terminalPlugin(port), settings: () => port.settings(),
    open: async (tab) => { opened.push(tab); }, failed: (text) => failures.push(text),
  });
  return { port, auto, opened, failures };
}

describe("agent tabs", () => {
  it("lists the tabs of the terminal plugin of the setting that run an agent app", () => {
    expect([...agentTabs(gridOf(tabOf("a", "claude-code"), tabOf("b", "codex"), tabOf("c", "zsh"), tabOf("d", null), tabOf("e", "claude-code", "other")), PLUGIN)])
      .toEqual([["a", "claude-code"], ["b", "codex"]]);
  });

  it("reports a missing setting and opens nothing", async () => {
    const { port, auto, opened, failures } = setup({ autoClaude: true });
    await auto.grid(gridOf());
    await auto.grid(gridOf(tabOf("a", "claude-code")));
    expect(port.calls).toEqual([]);
    expect(opened).toEqual([]);
    expect(failures).toEqual(["setting terminalPlugin names no terminal plugin; choose one in the settings tab", "setting terminalPlugin names no terminal plugin; choose one in the settings tab"]);
  });
});

describe("auto GUI", () => {
  it("opens the GUI tab of a tab that starts the agent of a setting that is on, once for each start", async () => {
    const { auto, opened } = setup({ terminalPlugin: PLUGIN, autoClaude: true, autoCodex: false });
    await auto.grid(gridOf(tabOf("a", "claude-code")));
    expect(opened).toEqual([]);
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(opened).toEqual(["b"]);
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "zsh"), tabOf("c", "codex")));
    await auto.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(opened).toEqual(["b", "b"]);
    expect(auto.tabs()).toEqual(["a", "b", "c"]);
  });

  it("opens nothing while the settings are off", async () => {
    const { auto, opened } = setup({ terminalPlugin: PLUGIN });
    await auto.grid(gridOf());
    await auto.grid(gridOf(tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(opened).toEqual([]);
  });

  it("reports a refused opening with its tab", async () => {
    const port = createMockPort({ settings: { terminalPlugin: PLUGIN, autoCodex: true } });
    const failures: string[] = [];
    const auto = createAutoGui({ plugin: () => terminalPlugin(port), settings: () => port.settings(), open: async () => { throw new Error("card is gone"); }, failed: (text) => failures.push(text) });
    await auto.grid(gridOf());
    await auto.grid(gridOf(tabOf("c", "codex")));
    expect(failures).toEqual(["auto GUI c: card is gone"]);
  });

  it("declares a switch for each agent app in the settings page, off by default", async () => {
    const manifest = (await import("../plugin.json")).default as { settings: Array<{ sections: Array<{ id: string; items: Array<{ component: string; key: string; default?: unknown }> }> }> };
    const auto = manifest.settings[0].sections.find((section) => section.id === "auto")!;
    expect(auto.items.map((item) => [item.component, item.key, item.default])).toEqual([["Toggle", "autoClaude", false], ["Toggle", "autoCodex", false]]);
    expect(Object.values(AGENT_APPS).sort()).toEqual(auto.items.map((item) => item.key).sort());
  });
});

describe("section", () => {
  it("lists the agent tabs with a GUI button, serves agent-gui.show with no GUI tab and sends nothing to the terminal plugin", async () => {
    const port = createMockPort({ settings: { terminalPlugin: PLUGIN } });
    const root = document.createElement("div");
    const section = startSection({ port, root });
    port.emit("core.grid", gridOf(tabOf("a", "claude-code"), tabOf("c", "zsh")));
    await settle();
    const buttons = [...root.querySelectorAll<HTMLElement>('[data-expose="agent-gui.actions.open"]')];
    expect(buttons.map((button) => [button.dataset.command, button.dataset.params])).toEqual([["agent-gui.show", JSON.stringify({ tab: "a" })]]);
    expect(root.querySelector(".name")?.textContent).toBe("title a");
    expect(port.calls).toEqual([]);
    expect(port.watched()).toEqual(["core.grid"]);
    expect(await section.commands["agent-gui.show"]({ tab: "a" })).toEqual({ tab: "gui" });
    expect(port.calls).toEqual([{ name: "core.layout.open", params: { card: "card", plugin: "agent-gui", params: { tab: "a" } } }]);
  });

  it("states that the setting names no terminal plugin", async () => {
    const port = createMockPort({ settings: {} });
    const root = document.createElement("div");
    startSection({ port, root });
    port.emit("core.grid", gridOf());
    await settle();
    expect(root.querySelector(".empty")?.textContent).toBe("설정 terminalPlugin 이 터미널 플러그인을 정하지 않았다.");
  });
});
