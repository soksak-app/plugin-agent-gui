// The tests of the plugin are the files test/*.test.ts; nothing outside test/ is a test of this repository.
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
