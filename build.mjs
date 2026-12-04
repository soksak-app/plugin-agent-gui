// The page bundles of agent-gui: esbuild writes one ESM file for each page, ui/gui.js of the GUI tab from src/main.ts and ui/service.js of
// the service from src/service-main.ts.
import { build, context } from "esbuild";
const common = {
  bundle: true, format: "esm", platform: "browser", target: "es2022",
  // The host resolves the plugin API through the import map of the view (core docs/spec/plugins.md#view-surfaces).
  external: ["@soksak/plugin-api", "@soksak/plugin-api/*"],
  minify: false, legalComments: "none", logLevel: "info",
};
const pages = [
  { ...common, entryPoints: ["src/main.ts"], outfile: "ui/gui.js" },
  { ...common, entryPoints: ["src/service-main.ts"], outfile: "ui/service.js" },
];
if (process.argv.includes("--watch")) {
  for (const options of pages) await (await context(options)).watch();
} else {
  for (const options of pages) await build(options);
}
