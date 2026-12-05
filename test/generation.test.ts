// The generation of a page (docs/spec/gui.md#following) on the recorded answers of the agents exposure for the timeline
// claude-interrupt-early.jsonl: the items of a session only grow while its generation stays, so the GUI reads on from the end of its loaded
// items; when the records of a turn take back the interrupt that the tracker gave it, the generation changes and the GUI reads from 0.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createFollower } from "../src/follow";
import { createMockPort, gridWith, settle } from "./mock-port";
import type { Look } from "./replay";

const { looks } = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures", "generation-claude.json"), "utf8")) as { looks: Look[] };
const reads = (port: ReturnType<typeof createMockPort>) => port.calls.filter((call) => call.name === "agents.session.read").map((call) => [call.params.from, call.params.count]);

async function follow(first: Look) {
  const port = createMockPort({ look: first });
  const follower = createFollower({ port, tab: "t", changed: () => {} });
  port.watch("core.grid", follower.grid);
  port.watch("agents.session.list", follower.rows);
  port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
  port.emit("agents.session.list", [{ ...first.row, tab: "t" }]);
  await settle();
  expect(follower.view().items).toEqual(first.page!.items);
  return { port, follower };
}

async function next(port: ReturnType<typeof createMockPort>, look: Look, mark: string) {
  port.show(look);
  port.calls.length = 0;
  port.emit("agents.session.list", [{ ...look.row, tab: "t", last: mark }]);
  await settle();
  await settle();
}

describe("generation", () => {
  it("reads on from the end of the loaded items while the generation stays", async () => {
    const [, after, grown] = looks;
    expect([after.page!.generation, grown.page!.generation]).toEqual([1, 1]);
    const { port, follower } = await follow(after);
    await next(port, grown, "grown");
    expect(reads(port)).toEqual([[after.page!.total, 1000]]);
    expect(follower.view().items).toEqual(grown.page!.items);
  });

  it("reads the items again from 0 when the generation changes", async () => {
    const [before, after] = looks;
    expect([before.page!.generation, after.page!.generation]).toEqual([0, 1]);
    expect(before.page!.total).toBe(after.page!.total);
    const { port, follower } = await follow(before);
    await next(port, after, "taken back");
    // The read again starts at the call that still ran, and names the new generation, so the GUI starts over from 0.
    const running = before.page!.items.findIndex((item) => item.kind === "tool" && before.page!.tools[item.id]?.state === "running");
    expect(running).toBeGreaterThan(0);
    expect(reads(port)).toEqual([[running, 1000], [0, 1000]]);
    expect(follower.view().items).toEqual(after.page!.items);
  });
});
