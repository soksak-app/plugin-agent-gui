// plugin.json and package.json (docs/spec/gui.md#manifest): the manifest passes the manifest reader of the plugin API release that
// package.json pins, names the plugin agent-gui, requires a terminal plugin, depends on the agents plugin for its session commands and
// declares the setting terminalPlugin of the category terminal and the tab action [GUI] on the terminal tabs that run an agent app.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateManifest } from "@soksak/plugin-api";
import { AGENT_APPS } from "../src/auto-gui";

const read = (path: string) => JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", path), "utf8"));
const manifest = read("plugin.json");
const pkg = read("package.json");

describe("plugin.json", () => {
  it("passes validateManifest of the plugin API", () => {
    expect(() => validateManifest(manifest)).not.toThrow();
  });

  it("is the plugin agent-gui of the package soksak-plugin-agent-gui", () => {
    expect(manifest.id).toBe("agent-gui");
    expect(pkg.name).toBe("soksak-plugin-agent-gui");
  });

  it("requires a terminal plugin, depends on the agents plugin and declares the setting terminalPlugin of the category terminal", () => {
    expect(manifest.requires).toEqual(["terminal"]);
    expect(Object.keys(manifest.dependencies)).toEqual(["@soksak/plugin-agents"]);
    const items = manifest.settings.flatMap((page: { sections: { items: { key: string; category?: string }[] }[] }) => page.sections.flatMap((section) => section.items));
    expect(items.find((item: { key: string }) => item.key === "terminalPlugin")).toMatchObject({ component: "Select", category: "terminal" });
  });

  it("opens a tab with the parameter tab, the terminal tab that it pairs with", () => {
    expect(manifest.surface.composition).toEqual({ kind: "view", page: "ui/gui.html" });
    expect(manifest.surface.params).toEqual({ type: "object", properties: { tab: { type: "string" } }, required: ["tab"] });
  });

  it("declares the section agent-gui.actions and a default window sidebar set that holds it", () => {
    expect(manifest.sections).toEqual([{ id: "agent-gui.actions", name: "에이전트 GUI", composition: { kind: "view", page: "ui/actions.html" }, height: 120 }]);
    expect(manifest.sidebars).toEqual({ sets: [{ id: "agents", title: "에이전트 GUI", sections: ["agent-gui.actions"], layout: "list" }], window: { right: "agents" } });
  });

  it("declares the tab action GUI on the terminal tabs of an agent app, which opens the GUI tab of that tab", () => {
    expect(manifest.tabActions).toEqual([{ id: "gui", label: "GUI", on: { category: "terminal", apps: ["claude-code", "codex"] }, open: { params: { tab: "$tab" } } }]);
    expect(manifest.tabActions[0].on.apps).toEqual(Object.keys(AGENT_APPS));
    expect(manifest.requires).toContain(manifest.tabActions[0].on.category);
  });

  it("refuses a tab action whose param names no string property of the surface params", () => {
    const action = { ...manifest.tabActions[0], open: { params: { card: "$tab" } } };
    expect(() => validateManifest({ ...manifest, tabActions: [action] })).toThrow("plugin agent-gui: tab action gui open param card must name a string property of surface params");
  });

  it("ships the pages and their bundles", () => {
    expect(pkg.files).toEqual(["plugin.json", "ui/gui.html", "ui/gui.js", "ui/actions.html", "ui/actions.js"]);
  });
});
