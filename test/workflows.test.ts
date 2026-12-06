// A person starts the release (gh workflow run release.yml --ref main); the release runs ci.yml as its checks and the release
// gate of the kit (core docs/spec/plugins.md). ci.yml runs only when the release calls it or a person starts it, and checks the
// commits since the previous release tag; a push or a pull request starts nothing (core docs/spec/installation.md#release-checks).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (file: string): string => readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), "utf8");

describe("workflows", () => {
  it("a person starts the release, and the release runs the checks", () => {
    const release = read("release.yml");
    expect(release, "release.yml must start only on workflow_dispatch").toMatch(/^on:\n {2}workflow_dispatch:\n(?! )/m);
    expect(release, "release.yml must not start on a push").not.toMatch(/^ {2}push:/m);
    expect(release, "release.yml must run ci.yml as its checks").toMatch(/^\s*uses: \.\/\.github\/workflows\/ci\.yml$/m);
    expect(release, "release.yml must run the release gate").toMatch(/sok-check release package\.json docs\/features\.md/);
  });

  it("ci.yml runs only when the release calls it or a person starts it, on the commits since the previous release tag (G81)", () => {
    const ci = read("ci.yml");
    expect(ci, "ci.yml must start only when release.yml calls it or a person starts it").toMatch(/^on:\n {2}workflow_call:\n {2}workflow_dispatch:\n(?! )/m);
    expect(ci, "no step of ci.yml may depend on the event that started it").not.toMatch(/github\.event/);
    expect(ci, "ci.yml must check the commits since the previous release tag").toMatch(/^ +run: make check-range RANGE="\$\(git describe --tags --abbrev=0\)\.\.HEAD"$/m);
  });

  it("no git hook runs at a push (G81)", () => {
    expect(existsSync(new URL("../.githooks/pre-push", import.meta.url)), "a pre-push hook runs checks at a push").toBe(false);
  });
});
