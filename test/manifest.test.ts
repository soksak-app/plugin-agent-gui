// plugin.json and package.json (docs/spec/gui.md#manifest): the manifest passes the manifest reader of the plugin API release that
// package.json pins, names the plugin agent-gui, requires a terminal plugin, depends on the agents plugin for its session commands and
// declares the tab overlay GUI over the terminal tabs that run an agent app, the service and no tab of its own.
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

  it("is the plugin agent-gui of the package soksak-plugin-agent-gui for core 0.0.76 and the agents plugin that resumes in a tab", () => {
    expect(manifest.id).toBe("agent-gui");
    expect(pkg.name).toBe("soksak-plugin-agent-gui");
    expect(pkg.engines).toEqual({ soksak: "^0.0.76" });
    expect(manifest.requires).toEqual(["terminal"]);
    expect(manifest.dependencies).toEqual({ "@soksak/plugin-agents": ">=0.0.22" });
  });

  it("declares the tab overlay GUI over the terminal tabs of an agent app, drawn by the page ui/gui.html", () => {
    expect(manifest.tabOverlays).toEqual([{ id: "gui", label: "GUI", on: { category: "terminal", apps: ["claude-code", "codex"] }, state: { format: 2, maxBytes: 65536 }, composition: { kind: "view", page: "ui/gui.html" } }]);
    expect(manifest.tabOverlays[0].on.apps).toEqual(Object.keys(AGENT_APPS));
    expect(manifest.requires).toContain(manifest.tabOverlays[0].on.category);
  });

  it("declares no tab of its own, no tab action and no setting of a terminal plugin", () => {
    for (const member of ["surface", "tabActions", "preview", "sections", "sidebars"]) expect(manifest).not.toHaveProperty(member);
    const keys = manifest.settings.flatMap((page: { sections: { items: { key: string }[] }[] }) => page.sections.flatMap((section) => section.items.map((item) => item.key)));
    expect(keys).toEqual(["autoClaude", "autoCodex"]);
    const commands = manifest.exposes.commands.map((command: { name: string }) => command.name);
    for (const name of ["agent-gui.show", "agent-gui.resume.open"]) expect(commands).not.toContain(name);
    expect(manifest.exposes.element.map((element: { name: string }) => element.name)).not.toContain("agent-gui.tui");
  });

  it("refuses a tab action, which core removed for tab overlays", () => {
    expect(() => validateManifest({ ...manifest, tabActions: [{ id: "gui", label: "GUI", on: { category: "terminal" }, open: { params: {} } }] }))
      .toThrow("plugin agent-gui: tabActions is removed; a plugin declares tabOverlays");
  });

  it("declares the service ui/service.html and ships the pages and their bundles", () => {
    expect(manifest.service).toEqual({ page: "ui/service.html" });
    expect(pkg.files).toEqual(["plugin.json", "ui/gui.html", "ui/gui.js", "ui/service.html", "ui/service.js"]);
  });
});
