// The page bundle of agent-gui: esbuild writes one ESM file, ui/gui.js, from src/main.ts for the view page ui/gui.html.
import { build, context } from "esbuild";
const options = {
  entryPoints: ["src/main.ts"], bundle: true, format: "esm", platform: "browser", target: "es2022",
  // The host resolves the plugin API through the import map of the view (core docs/spec/plugins.md#view-surfaces).
  external: ["@soksak/plugin-api", "@soksak/plugin-api/*"],
  outfile: "ui/gui.js", minify: false, legalComments: "none", logLevel: "info",
};
if (process.argv.includes("--watch")) {
  const watcher = await context(options);
  await watcher.watch();
} else {
  await build(options);
}
