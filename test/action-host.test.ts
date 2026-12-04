// @vitest-environment jsdom
// The [GUI] action on the agent terminal tabs and the section that runs it (docs/spec/gui.md#tab-action, docs/spec/gui.md#section), on the
// mock of the terminal plugin of the setting: the set on each agent tab of core.grid, the presses of the status of each tab, and
// agent-gui.show served without a GUI tab.
import { describe, expect, it } from "vitest";
import { AGENT_APPS, actionsOf, agentTabs, createActionHost } from "../src/action-host";
import { terminalPlugin } from "../src/pairing";
import { startSection } from "../src/section";
import type { Grid } from "../src/port";
import { createMockPort, settle } from "./mock-port";

const PLUGIN = "term-x";
const tabOf = (tab: string, app: string | null, plugin = PLUGIN) => ({ tab, plugin, title: `title ${tab}`, params: {}, program: app === null ? null : { state: "idle", pid: 1, app } });
const gridOf = (...tabs: ReturnType<typeof tabOf>[]): Grid => ({ cards: [{ id: "card", tabs }] });
const press = (tab: string, seq: number, id = "agent-gui.show", owner = "agent-gui") => ({ tab, id, owner, seq, at: 1000 + seq });
const status = (...presses: ReturnType<typeof press>[]) => ({ actions: [{ id: "agent-gui.show", label: "GUI", owner: "agent-gui" }], presses, sequence: presses.at(-1)?.seq ?? 0 });

function setup(settings: Record<string, unknown> = { terminalPlugin: PLUGIN }) {
  const port = createMockPort({ settings });
  const shown: string[] = [];
  const opened: string[] = [];
  const failures: string[] = [];
  const host = createActionHost({
    port, plugin: () => terminalPlugin(port), settings: () => port.settings(),
    show: async (tab) => { shown.push(tab); }, open: async (tab) => { opened.push(tab); }, failed: (text) => failures.push(text),
  });
  return { port, host, shown, opened, failures };
}

describe("tab action", () => {
  it("lists the tabs of the terminal plugin of the setting that run an agent app", () => {
    expect([...agentTabs(gridOf(tabOf("a", "claude-code"), tabOf("b", "codex"), tabOf("c", "zsh"), tabOf("d", null), tabOf("e", "claude-code", "other")), PLUGIN)])
      .toEqual([["a", "claude-code"], ["b", "codex"]]);
  });

  it("sets the action once on each agent tab, on the surface of the tab, and follows the actions status of that tab", async () => {
    const { port, host } = setup();
    await host.grid(gridOf(tabOf("a", "claude-code"), tabOf("c", "zsh")));
    await host.grid(gridOf(tabOf("a", "claude-code"), tabOf("c", "zsh")));
    expect(port.calls).toEqual([{ name: "term-x.action.set", params: { tab: "a", id: "agent-gui.show", label: "GUI", owner: "agent-gui" }, surface: "a" }]);
    expect(port.watched()).toEqual(["term-x.actions@a"]);
  });

  it("opens the GUI tab of each press of its action after the first value, in order, and skips the presses of others", async () => {
    const { port, host, shown } = setup();
    await host.grid(gridOf(tabOf("a", "claude-code")));
    port.emit("term-x.actions", status(press("a", 1)), "a");
    expect(shown).toEqual([]);
    port.emit("term-x.actions", status(press("a", 1), press("a", 2), press("a", 3, "other.go", "other"), press("a", 4)), "a");
    port.emit("term-x.actions", status(press("a", 1), press("a", 2), press("a", 3, "other.go", "other"), press("a", 4)), "a");
    await settle();
    expect(shown).toEqual(["a", "a"]);
  });

  it("stops following a tab whose agent ended and sets the action again when it runs an agent again", async () => {
    const { port, host } = setup();
    await host.grid(gridOf(tabOf("a", "claude-code")));
    await host.grid(gridOf(tabOf("a", "zsh")));
    expect(port.watched()).toEqual([]);
    await host.grid(gridOf(tabOf("a", "claude-code")));
    expect(port.calls.filter((call) => call.name === "term-x.action.set")).toHaveLength(2);
  });

  it("clears the action of a tab whose agent ended, on the surface of the tab, and clears nothing on a closed tab", async () => {
    const { port, host, failures } = setup();
    await host.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "codex")));
    port.calls.length = 0;
    await host.grid(gridOf(tabOf("a", "zsh")));
    expect(port.calls).toEqual([{ name: "term-x.action.clear", params: { tab: "a", id: "agent-gui.show" }, surface: "a" }]);
    port.answer("term-x.action.clear", () => { throw new Error("tab a is closing"); });
    await host.grid(gridOf(tabOf("a", "claude-code")));
    await host.grid(gridOf(tabOf("a", null)));
    expect(failures).toEqual(["term-x.action.clear a: tab a is closing"]);
  });

  it("reports a refused set and tries again at the next grid value", async () => {
    const { port, host, failures } = setup();
    port.answer("term-x.action.set", () => { throw new Error("term-x.action.set: agent-gui is not a loaded plugin"); });
    await host.grid(gridOf(tabOf("a", "claude-code")));
    expect(failures).toEqual(["term-x.action.set a: term-x.action.set: agent-gui is not a loaded plugin"]);
    port.answer("term-x.action.set", () => null);
    await host.grid(gridOf(tabOf("a", "claude-code")));
    expect(host.tabs()).toEqual(["a"]);
  });

  it("reports a missing setting and sets nothing", async () => {
    const { port, host, failures } = setup({});
    await host.grid(gridOf(tabOf("a", "claude-code")));
    expect(port.calls).toEqual([]);
    expect(failures).toEqual(["setting terminalPlugin names no terminal plugin; choose one in the settings tab"]);
  });

  it("reads the actions status of the terminal", () => {
    expect(actionsOf({ actions: [], presses: [press("a", 2), { tab: "a" }], sequence: 2 })).toEqual({ presses: [press("a", 2)], sequence: 2 });
    expect(actionsOf(null)).toEqual({ presses: [], sequence: 0 });
  });
});

describe("auto GUI", () => {
  it("opens the GUI tab of a tab that starts the agent of a setting that is on, once for each start", async () => {
    const { host, opened } = setup({ terminalPlugin: PLUGIN, autoClaude: true, autoCodex: false });
    await host.grid(gridOf(tabOf("a", "claude-code")));
    expect(opened).toEqual([]);
    await host.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    await host.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(opened).toEqual(["b"]);
    await host.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "zsh"), tabOf("c", "codex")));
    await host.grid(gridOf(tabOf("a", "claude-code"), tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(opened).toEqual(["b", "b"]);
  });

  it("opens nothing while the settings are off", async () => {
    const { host, opened } = setup({ terminalPlugin: PLUGIN });
    await host.grid(gridOf());
    await host.grid(gridOf(tabOf("b", "claude-code"), tabOf("c", "codex")));
    expect(opened).toEqual([]);
  });

  it("declares a switch for each agent app in the settings page, off by default", async () => {
    const manifest = (await import("../plugin.json")).default as { settings: Array<{ sections: Array<{ id: string; items: Array<{ component: string; key: string; default?: unknown }> }> }> };
    const auto = manifest.settings[0].sections.find((section) => section.id === "auto")!;
    expect(auto.items.map((item) => [item.component, item.key, item.default])).toEqual([["Toggle", "autoClaude", false], ["Toggle", "autoCodex", false]]);
    expect(Object.values(AGENT_APPS).sort()).toEqual(auto.items.map((item) => item.key).sort());
  });
});

describe("section", () => {
  it("lists the agent tabs with a GUI button and serves agent-gui.show with no GUI tab", async () => {
    const port = createMockPort({ settings: { terminalPlugin: PLUGIN } });
    const root = document.createElement("div");
    const section = startSection({ port, root });
    port.emit("core.grid", gridOf(tabOf("a", "claude-code"), tabOf("c", "zsh")));
    await settle();
    const buttons = [...root.querySelectorAll<HTMLElement>('[data-expose="agent-gui.actions.open"]')];
    expect(buttons.map((button) => [button.dataset.command, button.dataset.params])).toEqual([["agent-gui.show", JSON.stringify({ tab: "a" })]]);
    expect(root.querySelector(".name")?.textContent).toBe("title a");
    expect(await section.commands["agent-gui.show"]({ tab: "a" })).toEqual({ tab: "gui" });
    expect(port.calls.at(-1)).toEqual({ name: "core.layout.open", params: { card: "card", plugin: "agent-gui", params: { tab: "a" } } });
    port.emit("term-x.actions", status(), "a");
    port.emit("term-x.actions", status(press("a", 1)), "a");
    await settle();
    expect(port.calls.filter((call) => call.name === "core.layout.open")).toHaveLength(2);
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
