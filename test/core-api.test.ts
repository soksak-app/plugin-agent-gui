// The plugin API that the tests import comes from the dependency on core that package.json declares (test/core-api.ts,
// docs/development/local.md#tests-and-type-checks): the folder that SOKSAK_PLUGIN_API names, or else the installed @soksak/plugin-api.
// A folder of another package, of a version outside engines.soksak or without a module of the API fails, and so does no folder.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PLUGIN_API_VARIABLE, pluginApiFolder } from "./core-api";

const folders: string[] = [];
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }); });

/** A repository root whose package.json declares engines.soksak `range`. */
const repository = (range = "^0.0.76"): string => {
  const root = mkdtempSync(join(tmpdir(), "agent-gui-root-"));
  folders.push(root);
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "plugin", engines: { soksak: range } }));
  return root;
};

/** A package folder of the plugin API at `version`, with the modules `files`. */
const api = (folder: string, version = "0.0.76", files = ["index.js", "ui.js", "view.js", "testing.js"], name = "@soksak/plugin-api"): string => {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), JSON.stringify({ name, version, exports: { "./package.json": "./package.json" } }));
  for (const file of files) writeFileSync(join(folder, file), "export {};\n");
  return folder;
};

const outside = (): string => {
  const folder = mkdtempSync(join(tmpdir(), "agent-gui-api-"));
  folders.push(folder);
  return folder;
};

describe("the plugin API of the tests", () => {
  it("is the folder that the variable names", () => {
    const folder = api(join(outside(), "plugin-api"));
    expect(pluginApiFolder({ [PLUGIN_API_VARIABLE]: folder }, repository())).toBe(folder);
  });

  it("is the installed package when no variable is set", () => {
    const root = repository();
    const folder = api(join(root, "node_modules", "@soksak", "plugin-api"));
    expect(pluginApiFolder({}, root)).toBe(realpathSync(folder));
  });

  it("fails without a variable and without an installed package, naming the variable", () => {
    expect(() => pluginApiFolder({}, repository())).toThrow(PLUGIN_API_VARIABLE);
  });

  it("fails at a version outside engines.soksak", () => {
    const folder = api(join(outside(), "plugin-api"), "0.0.75");
    expect(() => pluginApiFolder({ [PLUGIN_API_VARIABLE]: folder }, repository())).toThrow(/0\.0\.75.*\^0\.0\.76/u);
  });

  it("fails at a folder of another package", () => {
    const folder = api(join(outside(), "other"), "0.0.76", undefined, "other");
    expect(() => pluginApiFolder({ [PLUGIN_API_VARIABLE]: folder }, repository())).toThrow("@soksak/plugin-api");
  });

  it("fails at a missing module, naming its file", () => {
    const folder = api(join(outside(), "plugin-api"), "0.0.76", ["index.js", "view.js", "testing.js"]);
    expect(() => pluginApiFolder({ [PLUGIN_API_VARIABLE]: folder }, repository())).toThrow(join(folder, "ui.js"));
  });

  it("fails at a relative folder", () => {
    expect(() => pluginApiFolder({ [PLUGIN_API_VARIABLE]: "plugin-api" }, repository())).toThrow("absolute");
  });
});
