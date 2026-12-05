// The plugin API that the tests import (docs/development/local.md#tests-and-type-checks): the core root of the local build of core, which
// core serves to the view as @soksak/plugin-api, /view and /ui. A missing file fails the tests; they never skip.
import { existsSync } from "node:fs";
import { join } from "node:path";

export const CORE_API = "/private/tmp/claude-501/s/163735795732/scratchpad/stack/out/core-root/modules/@soksak/plugin-api";

for (const file of ["index.js", "ui.js", "view.js", "testing.js"]) {
  if (!existsSync(join(CORE_API, file))) throw new Error(`the plugin API of the core root is missing: ${join(CORE_API, file)}; build core with the local stack (docs/development/local.md)`);
}

/** The file of a specifier of the plugin API: @soksak/plugin-api is index.js, @soksak/plugin-api/<module> is <module>.js. */
export const apiFile = (specifier: string): string | null => {
  const match = /^@soksak\/plugin-api(?:\/(.+?))?(?:\.js)?$/u.exec(specifier);
  return match === null ? null : join(CORE_API, `${match[1] ?? "index"}.js`);
};
