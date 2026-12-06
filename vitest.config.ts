// The tests of the plugin are the files test/*.test.ts; nothing outside test/ is a test of this repository. They import the plugin API of
// the version of core that package.json declares (test/core-api.ts), the one that core serves to the view, and run the pages on the test
// host of test/host.ts.
import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";
import { apiFile } from "./test/core-api.ts";

const require = createRequire(import.meta.url);

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@soksak\/plugin-api(\/.+)?$/u, replacement: "$&", customResolver: (source: string) => apiFile(source) },
      // The test host imports jsdom of this repository, also from a plugin API outside node_modules.
      { find: /^jsdom$/u, replacement: require.resolve("jsdom") },
    ],
  },
  test: { include: ["test/**/*.test.ts"], setupFiles: ["test/host.ts"] },
});
