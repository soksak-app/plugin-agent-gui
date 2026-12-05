// The tests of the plugin are the files test/*.test.ts; nothing outside test/ is a test of this repository. They import the plugin API of
// the core root of the local build of core (test/core-api.ts), the one that core serves to the view.
import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";
import { apiFile } from "./test/core-api.ts";

const require = createRequire(import.meta.url);

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@soksak\/plugin-api(\/.+)?$/u, replacement: "$&", customResolver: (source: string) => apiFile(source) },
      // The plugin API of the core root has no node_modules of its own: the test host imports jsdom of this repository.
      { find: /^jsdom$/u, replacement: require.resolve("jsdom") },
    ],
  },
  test: { include: ["test/**/*.test.ts"] },
});
