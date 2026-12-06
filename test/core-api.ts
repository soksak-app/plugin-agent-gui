// The plugin API that the tests import (docs/development/local.md#tests-and-type-checks): the package @soksak/plugin-api of the version of
// core that engines.soksak of package.json declares, which core serves to the view as @soksak/plugin-api, /view and /ui. The folder of the
// package is the one that SOKSAK_PLUGIN_API names, or else the installed @soksak/plugin-api. No folder, a folder of another package, a
// version outside engines.soksak or a missing module fails the tests with its reason; they never skip.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

export const PLUGIN_API_VARIABLE = "SOKSAK_PLUGIN_API";
const NAME = "@soksak/plugin-api";
const MODULES = ["index.js", "ui.js", "view.js", "testing.js"];

/** Whether `version` satisfies the caret range `range` (^X.Y.Z), the form of engines.soksak. */
const satisfies = (version: string, range: string): boolean => {
  const want = /^\^(\d+)\.(\d+)\.(\d+)$/u.exec(range);
  const have = /^(\d+)\.(\d+)\.(\d+)$/u.exec(version);
  if (want === null || have === null) return false;
  const [w, h] = [want.slice(1).map(Number), have.slice(1).map(Number)];
  const fixed = w[0] > 0 ? 1 : w[1] > 0 ? 2 : 3;
  for (let i = 0; i < fixed; i += 1) if (h[i] !== w[i]) return false;
  for (let i = fixed; i < 3; i += 1) if (h[i] !== w[i]) return h[i] > w[i];
  return true;
};

/** The folder of the plugin API for the repository at `root`, from the variable of `env` or the installed package. */
export const pluginApiFolder = (env: Record<string, string | undefined>, root: string): string => {
  const range = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).engines?.soksak as string;
  let folder = env[PLUGIN_API_VARIABLE];
  if (folder !== undefined && folder !== "") {
    if (!isAbsolute(folder)) throw new Error(`${PLUGIN_API_VARIABLE} must name an absolute folder: ${folder}`);
  } else {
    try {
      folder = dirname(createRequire(join(root, "package.json")).resolve(`${NAME}/package.json`));
    } catch {
      throw new Error(`no plugin API ${NAME} ${range}: set ${PLUGIN_API_VARIABLE} to the folder of the package, or install it (docs/development/local.md)`);
    }
  }
  const manifest = join(folder, "package.json");
  if (!existsSync(manifest)) throw new Error(`the plugin API has no package.json: ${manifest}`);
  const { name, version } = JSON.parse(readFileSync(manifest, "utf8"));
  if (name !== NAME) throw new Error(`the folder ${folder} holds ${name}, not ${NAME}`);
  if (!satisfies(version, range)) throw new Error(`the plugin API ${version} of ${folder} is outside engines.soksak ${range}`);
  for (const file of MODULES) if (!existsSync(join(folder, file))) throw new Error(`the plugin API is missing ${join(folder, file)}`);
  return folder;
};

let folder: string | undefined;

/** The file of a specifier of the plugin API: @soksak/plugin-api is index.js, @soksak/plugin-api/<module> is <module>.js. */
export const apiFile = (specifier: string): string | null => {
  const match = /^@soksak\/plugin-api(?:\/(.+?))?(?:\.js)?$/u.exec(specifier);
  if (match === null) return null;
  folder ??= pluginApiFolder(process.env, join(dirname(fileURLToPath(import.meta.url)), ".."));
  return join(folder, `${match[1] ?? "index"}.js`);
};
