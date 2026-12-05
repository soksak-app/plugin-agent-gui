// The service page ui/service.js and the GUI page ui/gui.js on the view test host of the plugin API release that package.json pins
// (docs/spec/gui.md#service, docs/spec/gui.md#tab-overlay): the page builds its bridge as in the window, and each call of the page is answered
// as the window answers a view call. The service starts with the start values of serviceStart, presents nothing, serves no command, watches
// core.grid and runs the auto GUI with core.tab.overlay. The GUI starts with the start values of overlayStart over the terminal tab, makes
// none of the view calls that present a tab, which the host refuses to a tab overlay, and runs the session commands of the agents plugin
// without a surface, which core serves from the surface of the agents plugin that registered them.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { openView, overlayStart, serviceStart } from "@soksak/plugin-api/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import manifest from "../plugin.json";
import { apiFile } from "./core-api";
import { pageOf } from "./mock-port";
import { after } from "./replay";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = "term-x";
let folder: string;
let service: URL;
let gui: URL;

// The page bundles of the service and the GUI, built as build.mjs builds ui/service.js and ui/gui.js. The bundles hold the plugin API of the
// core root here, because the test loads them from a folder outside the plugin, where the import map of the window does not exist.
const coreApi = { name: "core-api", setup(b: any) { b.onResolve({ filter: /^@soksak\/plugin-api/ }, (args: any) => ({ path: apiFile(args.path)! })); } };
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "agent-gui-service-"));
  await build({ entryPoints: [join(root, "src/service-main.ts")], outfile: join(folder, "service.mjs"), bundle: true, format: "esm", platform: "browser", target: "es2022", logLevel: "silent", plugins: [coreApi] });
  await build({ entryPoints: [join(root, "src/main.ts")], outfile: join(folder, "gui.mjs"), bundle: true, format: "esm", platform: "browser", target: "es2022", logLevel: "silent", plugins: [coreApi] });
  service = pathToFileURL(join(folder, "service.mjs"));
  gui = pathToFileURL(join(folder, "gui.mjs"));
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const SURFACE = "service/main/agent-gui";
const tabOf = (tab: string, app: string) => ({
  tab, plugin: PLUGIN, title: `title ${tab}`, params: {}, program: { state: "idle", pid: 1, app },
  overlays: app === "zsh" ? [] : [{ overlay: "agent-gui.gui", label: "GUI", shown: false }],
});
const gridOf = (...tabs: ReturnType<typeof tabOf>[]) => ({ cards: [{ id: "card", tabs }] });
async function openService(settings: Record<string, unknown>) {
  const view = await openView("agent-gui", {
    start: serviceStart("agent-gui"),
    page: "ui/service.html",
    declarations: manifest.exposes,
    host: {
      declarations: manifest.exposes,
      settings,
      dependencies: { "@soksak/plugin-agents": { plugin: "agents", status: [], commands: [] } },
      surfaces: [{ surface: SURFACE, plugin: "agent-gui" }, ...["a", "b", "c"].map((surface) => ({ surface, plugin: PLUGIN }))],
      statuses: { "core.grid": gridOf(tabOf("c", "zsh")) },
      commands: { "core.tab.overlay": ({ tab, overlay, shown }: { tab: string; overlay: string; shown: boolean }) => ({ tab, overlay, shown, surface: `overlay/${tab}/${overlay}` }) },
    },
  });
  await view.load(service);
  await view.settled();
  return view;
}

describe("service view", () => {
  it("starts on the service surface, registers no command and no element, and watches only core.grid", async () => {
    const view = await openService({});
    try {
      expect(serviceStart("agent-gui").surface).toBe(SURFACE);
      expect(view.calls.filter(({ command }) => command === "runtime.command.register")).toEqual([]);
      expect(view.registered("element")).toEqual([]);
      expect(view.registered("status")).toEqual([]);
      const watches = view.calls.filter(({ command }) => command === "runtime.status.watch").map(({ params }) => params);
      expect(watches).toEqual([{ name: "core.grid" }]);
      expect(view.observed.errors).toEqual([]);
    } finally {
      await view.close();
    }
  });

  it("shows the GUI over a tab that starts an agent whose auto GUI is on, and sends nothing to the terminal plugin", async () => {
    const view = await openService({ autoCodex: true });
    try {
      view.change.status("core.grid", gridOf(tabOf("a", "claude-code"), tabOf("b", "codex"), tabOf("c", "zsh")));
      await view.settled();
      const shows = view.observed.commands.filter(({ name }) => name === "core.tab.overlay");
      expect(shows.map(({ params }) => params)).toEqual([{ tab: "b", overlay: "agent-gui.gui", shown: true }]);
      expect(view.observed.commands.filter(({ name }) => name.startsWith(`${PLUGIN}.`) || name.startsWith("core.layout."))).toEqual([]);
      expect(view.observed.errors).toEqual([]);
    } finally {
      await view.close();
    }
  });
});

describe("GUI view", () => {
  it("starts as the tab overlay over its terminal tab and runs the session commands of the agents plugin by name, without a surface", async () => {
    const look = after("Use the Bash tool");
    const terminal = { ...tabOf("t", "claude-code"), overlays: [{ overlay: "agent-gui.gui", label: "GUI", shown: true }] };
    const start = overlayStart("agent-gui", "gui", "t");
    expect(start).toMatchObject({ surface: "overlay/t/agent-gui.gui", params: { tab: "t" } });
    const view = await openView("agent-gui", {
      start,
      page: "ui/gui.html",
      declarations: manifest.exposes,
      host: {
        declarations: manifest.exposes,
        dependencies: { "@soksak/plugin-agents": { plugin: "agents", status: [{ name: "agents.session.list" }], commands: ["read", "meta", "choices"].map((name) => ({ name: `agents.session.${name}` })) } },
        surfaces: [{ surface: start.surface, plugin: "agent-gui" }, { surface: "t", plugin: PLUGIN }],
        statuses: { "core.grid": { cards: [{ id: "card", tabs: [terminal] }] }, "agents.session.list": [] },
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
      expect(view.calls.filter(({ command }) => command === "runtime.command.run" || command.startsWith("tab."))).toEqual([]);
      expect(view.registered("status")).toEqual(["agent-gui.view"]);
      expect(view.observed.errors).toEqual([]);
    } finally {
      await view.close();
    }
  });
});
