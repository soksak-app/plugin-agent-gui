// The section page ui/actions.js and the GUI tab page ui/gui.js on the view test host of the plugin API release that package.json pins (docs/spec/gui.md#section): the
// page builds its bridge as in the window, and each call of the page is answered as the window answers a view call, with the terminal
// plugin of the setting terminalPlugin as the plugin of a category setting. The section watches core.grid and runs nothing of the terminal
// plugin, because the [GUI] button is the tab action of plugin.json, and serves agent-gui.show on its surface. The GUI tab runs the session
// commands of the agents plugin without a surface, which core serves from the section of the agents plugin that registered them.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { openView } from "@soksak/plugin-api/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import manifest from "../plugin.json";
import { pageOf } from "./mock-port";
import { after } from "./replay";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = "term-x";
let folder: string;
let page: URL;
let gui: URL;

// The page bundle of the section, built from src/section-main.ts as build.mjs builds ui/actions.js. The bundle holds the plugin API here,
// because the test loads it from a folder outside the plugin, where the import map of the window does not exist.
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "agent-gui-section-"));
  await build({ entryPoints: [join(root, "src/section-main.ts")], outfile: join(folder, "actions.mjs"), bundle: true, format: "esm", platform: "browser", target: "es2022", logLevel: "silent" });
  await build({ entryPoints: [join(root, "src/main.ts")], outfile: join(folder, "gui.mjs"), bundle: true, format: "esm", platform: "browser", target: "es2022", logLevel: "silent" });
  page = pathToFileURL(join(folder, "actions.mjs"));
  gui = pathToFileURL(join(folder, "gui.mjs"));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const tabOf = (tab: string, app: string) => ({ tab, plugin: PLUGIN, title: `title ${tab}`, params: {}, program: { state: "idle", pid: 1, app } });
const grid = { cards: [{ id: "card", tabs: [tabOf("a", "claude-code"), tabOf("b", "codex"), tabOf("c", "zsh")] }] };
async function openSection(commands: Record<string, (params: any) => unknown>) {
  const view = await openView("agent-gui", {
    start: { surface: "section", params: null },
    page: "ui/actions.html",
    declarations: manifest.exposes,
    host: {
      surface: "section",
      declarations: manifest.exposes,
      settings: { terminalPlugin: PLUGIN },
      dependencies: { "@soksak/plugin-agents": { plugin: "agents", status: [], commands: [] } },
      chosen: { terminalPlugin: { plugin: PLUGIN, status: [], commands: [] } },
      surfaces: [{ surface: "section", plugin: "agent-gui" }, ...["a", "b", "c"].map((surface) => ({ surface, plugin: PLUGIN }))],
      statuses: { "core.grid": grid },
      commands,
    },
  });
  await view.load(page);
  await view.settled();
  return view;
}

describe("section view", () => {
  it("watches only core.grid, runs nothing of the terminal plugin and serves agent-gui.show on its surface", async () => {
    const view = await openSection({ "core.layout.open": ({ card }: { card: string }) => ({ card, tab: "gui-a" }) });
    try {
      const watches = view.calls.filter(({ command }) => command === "runtime.status.watch").map(({ params }) => params);
      expect(watches).toEqual([{ name: "core.grid" }]);
      expect(view.observed.commands.filter(({ name }) => name.startsWith(`${PLUGIN}.`))).toEqual([]);
      expect(await view.request("agent-gui.show", { tab: "a" })).toEqual({ tab: "gui-a" });
      const opens = view.observed.commands.filter(({ name }) => name === "core.layout.open");
      expect(opens.map(({ params }) => params)).toEqual([{ card: "card", plugin: "agent-gui", params: { tab: "a" } }]);
      expect(view.observed.errors).toEqual([]);
    } finally {
      await view.close();
    }
  });
});

describe("GUI tab view", () => {
  it("runs the session commands of the agents plugin by name, without a surface", async () => {
    const look = after("Use the Bash tool");
    const terminal = { tab: "t", plugin: PLUGIN, title: "claude", params: {}, program: { state: "idle", pid: 1, app: "claude-code" } };
    const view = await openView("agent-gui", {
      start: { surface: "gui", params: { tab: "t" } },
      page: "ui/gui.html",
      declarations: manifest.exposes,
      host: {
        surface: "gui",
        declarations: manifest.exposes,
        settings: { terminalPlugin: PLUGIN },
        dependencies: { "@soksak/plugin-agents": { plugin: "agents", status: [{ name: "agents.session.list" }], commands: ["read", "meta", "choices"].map((name) => ({ name: `agents.session.${name}` })) } },
        chosen: { terminalPlugin: { plugin: PLUGIN, status: [], commands: [] } },
        surfaces: [{ surface: "gui", plugin: "agent-gui" }, { surface: "t", plugin: PLUGIN }],
        statuses: { "core.grid": { cards: [{ id: "card", tabs: [terminal, { tab: "gui", plugin: "agent-gui", params: { tab: "t" }, program: null }] }] }, "agents.session.list": [] },
        state: { read: () => null, write: () => null },
        commands: {
          "agents.session.read": ({ from = 0, count = 300 }: { from?: number; count?: number }) => pageOf(look.page!, from, count),
          "agents.session.meta": () => look.meta,
        },
      },
    });
    try {
      await view.load(gui);
      await view.settled();
      const sessions = view.calls.filter(({ command }) => command.startsWith("agents.session."));
      expect(new Set(sessions.map(({ command }) => command))).toEqual(new Set(["agents.session.read", "agents.session.meta"]));
      expect(sessions.every(({ params }) => params.tab === "t")).toBe(true);
      expect(view.calls.filter(({ command }) => command === "runtime.command.run")).toEqual([]);
      // The tab report of the window shows the title of the session in the tab.
      expect(view.observed.tab.title).toBe(after("Use the Bash tool").page!.title);
      expect(view.observed.errors).toEqual([]);
    } finally {
      await view.close();
    }
  });
});
