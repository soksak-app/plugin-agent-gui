// @vitest-environment jsdom
// The [GUI] action on the agent terminal tabs (docs/spec/gui.md#tab-action), on the mock of the terminal plugin of the setting: the set of
// the action on each followed agent tab, and the opening of the GUI tab at a new press that the status of the terminal reports.
import { describe, expect, it } from "vitest";
import { createTabActions, pressesOf } from "../src/tab-action";
import { terminalPlugin } from "../src/pairing";
import { startPage } from "../src/page";
import { createMockPort, gridWith, settle } from "./mock-port";

function setup() {
  const port = createMockPort({ settings: { terminalPlugin: "term-x" } });
  const shown: string[] = [];
  const failures: string[] = [];
  const actions = createTabActions({ port, plugin: () => terminalPlugin(port), show: async (tab) => { shown.push(tab); }, failed: (text) => failures.push(text) });
  return { port, actions, shown, failures };
}

describe("tab action", () => {
  it("sets the action once on each tab through the terminal plugin of the setting", async () => {
    const { port, actions } = setup();
    await actions.sync(["t", "u"]);
    await actions.sync(["t", "u"]);
    expect(port.calls).toEqual([
      { name: "term-x.action.set", params: { tab: "t", id: "agent-gui.show", label: "GUI", owner: "agent-gui" } },
      { name: "term-x.action.set", params: { tab: "u", id: "agent-gui.show", label: "GUI", owner: "agent-gui" } },
    ]);
  });

  it("sets the action again on a tab that came back, and reports a refused set and tries it at the next sync", async () => {
    const { port, actions, failures } = setup();
    port.answer("term-x.action.set", () => { throw new Error("tab t is not the tab of this terminal"); });
    await actions.sync(["t"]);
    expect(failures).toEqual(["term-x.action.set t: tab t is not the tab of this terminal"]);
    port.answer("term-x.action.set", () => null);
    await actions.sync(["t"]);
    await actions.sync([]);
    await actions.sync(["t"]);
    expect(port.calls.filter((call) => call.name === "term-x.action.set")).toHaveLength(3);
  });

  it("watches the status of the terminal plugin of the setting and opens the GUI tab at a new press of its own action", async () => {
    const { port, actions, shown } = setup();
    expect(await actions.start()).toBe("term-x");
    expect(port.watched()).toEqual(["term-x.actions"]);
    port.emit("term-x.actions", [{ tab: "t", id: "agent-gui.show", owner: "agent-gui", sequence: 2 }, { tab: "u", id: "agent-gui.show", owner: "agent-gui" }]);
    expect(shown).toEqual([]);
    port.emit("term-x.actions", [{ tab: "t", id: "agent-gui.show", owner: "agent-gui", sequence: 2 }, { tab: "u", id: "agent-gui.show", owner: "agent-gui", sequence: 1 }]);
    port.emit("term-x.actions", [{ tab: "t", id: "agent-gui.show", owner: "agent-gui", sequence: 3 }, { tab: "u", id: "other.go", owner: "other", sequence: 9 }]);
    await settle();
    expect(shown).toEqual(["u", "t"]);
  });

  it("reads the press records of a list, of an actions member and of tabs", () => {
    const record = { id: "agent-gui.show", owner: "agent-gui", sequence: 1 };
    expect(pressesOf({ actions: [{ tab: "t", ...record }] })).toEqual([{ tab: "t", ...record }]);
    expect(pressesOf({ tabs: { t: [record] } })).toEqual([{ tab: "t", ...record }]);
    expect(pressesOf(null)).toEqual([]);
  });

  it("is started by the page, which sets the action on the agent tabs of agents.session.list and opens the GUI tab of a pressed one", async () => {
    const port = createMockPort({ settings: { terminalPlugin: "term-x" } });
    const grid = gridWith();
    grid.cards[0].tabs[0].plugin = "term-x";
    grid.cards[0].tabs.push({ tab: "u", plugin: "term-x", params: {}, program: { state: "idle", pid: 2, app: "claude-code" } });
    startPage({ port, root: document.createElement("div"), tab: "t" });
    await settle();
    port.emit("core.grid", grid);
    port.emit("agents.session.list", [{ tab: "t" }, { tab: "u" }]);
    await settle();
    expect(port.calls.filter((call) => call.name === "term-x.action.set").map((call) => call.params.tab)).toEqual(["t", "u"]);
    port.emit("term-x.actions", [{ tab: "u", id: "agent-gui.show", owner: "agent-gui", sequence: 0 }]);
    port.emit("term-x.actions", [{ tab: "u", id: "agent-gui.show", owner: "agent-gui", sequence: 1 }]);
    await settle();
    expect(port.calls.at(-1)).toEqual({ name: "core.layout.open", params: { card: "card", plugin: "agent-gui", params: { tab: "u" } } });
  });
});
