// The pairing of a GUI tab with a terminal tab (docs/spec/gui.md#pairing): agent-gui.show and agent-gui.tui against the mock of core.
import { describe, expect, it } from "vitest";
import { selectTui, showGui } from "../src/pairing";
import { createMockPort, gridWith } from "./mock-port";

describe("agent-gui.show", () => {
  it("opens the GUI tab of the terminal tab in the card of that tab with core.layout.open", async () => {
    const port = createMockPort();
    expect(await showGui(port, gridWith(), { tab: "t" })).toEqual({ tab: "gui" });
    expect(port.calls).toEqual([{ name: "core.layout.open", params: { card: "card", plugin: "agent-gui", params: { tab: "t" } } }]);
  });

  it("refuses a tab that the window does not hold, a tab of another plugin and a missing setting", async () => {
    await expect(showGui(createMockPort(), gridWith(), { tab: "x" })).rejects.toThrow("tab x is not in the window");
    await expect(showGui(createMockPort(), gridWith(), { tab: "gui" })).rejects.toThrow("tab gui is a tab of agent-gui, not of the terminal plugin terminal");
    await expect(showGui(createMockPort({ settings: {} }), gridWith(), { tab: "t" })).rejects.toThrow("setting terminalPlugin names no terminal plugin");
  });
});

describe("agent-gui.tui", () => {
  it("selects the terminal tab with core.layout.select", async () => {
    const port = createMockPort();
    await selectTui(port, gridWith(), "t");
    expect(port.calls).toEqual([{ name: "core.layout.select", params: { tab: "t" } }]);
  });

  it("refuses when the window no longer holds the terminal tab", async () => {
    await expect(selectTui(createMockPort(), { cards: [] }, "t")).rejects.toThrow("the terminal tab t is not in the window");
  });
});
