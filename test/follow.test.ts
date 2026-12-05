// The following of the session of the terminal tab (docs/spec/gui.md#following), on the answers of the agents exposure for the recorded
// session: a change of the row or of the program state reads again from the end, a running call is read again, a new session starts over.
import { describe, expect, it } from "vitest";
import { createFollower } from "../src/follow";
import { createMockPort, gridWith, pageOf, settle } from "./mock-port";
import { REPLAY, after } from "./replay";

const reads = (port: ReturnType<typeof createMockPort>) => port.calls.filter((call) => call.name === "agents.session.read").map((call) => [call.params.from, call.params.count]);
const row = (look: ReturnType<typeof after>) => [{ ...look.row, tab: "t" }];

function setup(text: string, window?: number) {
  const port = createMockPort({ look: after(text) });
  let changes = 0;
  const follower = createFollower({ port, tab: "t", window, changed: () => { changes += 1; } });
  port.watch("core.grid", follower.grid);
  port.watch("agents.session.list", follower.rows);
  return { port, follower, changes: () => changes };
}

describe("following", () => {
  it("reads the whole session of a paired tab when core.grid holds the tab, with its meta values", async () => {
    const { port, follower } = setup("Use the Bash tool");
    port.emit("core.grid", gridWith());
    await settle();
    const view = follower.view();
    expect(reads(port)).toEqual([[0, 1], [0, 1000]]);
    expect(view).toMatchObject({ paired: true, total: 14, start: 0, title: "Notes.txt file operations", error: null });
    expect(view.items).toHaveLength(14);
    expect(view.meta?.model).toBe("claude-haiku-5-5");
  });

  it("reads again from the last loaded item when the row of the tab changes, and not for the same row", async () => {
    const { port, follower } = setup("Use the Bash tool");
    port.emit("core.grid", gridWith());
    await settle();
    port.emit("agents.session.list", row(after("Use the Bash tool")));
    await settle();
    port.show(after("Run `sleep 8"));
    port.calls.length = 0;
    port.emit("agents.session.list", row(after("Run `sleep 8")));
    await settle();
    // The read takes the last loaded item again, to see that the loaded items are still the history of the session.
    expect(reads(port)).toEqual([[13, 1000]]);
    expect(follower.view().items).toHaveLength(31);
    port.calls.length = 0;
    port.emit("agents.session.list", row(after("Run `sleep 8")));
    await settle();
    expect(reads(port)).toEqual([]);
  });

  it("reads a running call again from its item until it ends", async () => {
    const look = structuredClone(after("Use the Bash tool"));
    const bash = look.page!.items.findIndex((item) => item.kind === "tool" && look.page!.tools[item.id].name === "Bash");
    const id = (look.page!.items[bash] as { id: string }).id;
    const running = structuredClone(look);
    running.page!.tools[id] = { ...running.page!.tools[id], state: "running", end: null, result: null };
    const { port, follower } = setup("Use the Bash tool");
    port.show(running);
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    expect(follower.view().tools[id].state).toBe("running");
    port.show(look);
    port.calls.length = 0;
    port.emit("core.grid", gridWith());
    await settle();
    expect(reads(port)).toEqual([[bash - 1, 1000]]);
    expect(follower.view().tools[id].state).toBe("done");
  });

  it("starts over when the tab shows a new session, as after a clear", async () => {
    const { port, follower } = setup("Say ok.");
    port.emit("core.grid", gridWith());
    await settle();
    const before = follower.view().session;
    port.show(after("Say hello in one word."));
    port.emit("agents.session.list", row(after("Say hello in one word.")));
    await settle();
    const view = follower.view();
    expect(view.session).not.toBe(before);
    expect(view.start).toBe(0);
    expect(view.items).toHaveLength(view.total);
    expect(view.items.some((item) => item.kind === "user" && item.text === "Say hello in one word.")).toBe(true);
  });

  it("loads the last window of a large session and the pages before it on agent-gui.older", async () => {
    const { port, follower } = setup("Say ok.", 10);
    port.emit("core.grid", gridWith());
    await settle();
    const total = follower.view().total;
    expect(follower.view()).toMatchObject({ start: total - 10 });
    expect(follower.view().items).toHaveLength(10);
    expect(await follower.older()).toEqual({ from: 0, total });
    expect(follower.view().items).toEqual(after("Say ok.").page!.items);
  });

  it("states a refused read and clears it at the next read that succeeds", async () => {
    const { port, follower } = setup("Use the Bash tool");
    port.answer("agents.session.read", () => { throw new Error("tab t is not in the window"); });
    port.emit("core.grid", gridWith());
    await settle();
    expect(follower.view().error).toBe("tab t is not in the window");
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => pageOf(after("Use the Bash tool").page!, from, count));
    port.show(after("Use the Bash tool"));
    port.emit("core.grid", gridWith({ state: "working", pid: 1 }));
    await settle();
    expect(follower.view().error).toBeNull();
  });

  it("reads nothing while the window does not hold the terminal tab", async () => {
    const { port, follower } = setup("Use the Bash tool");
    port.emit("core.grid", { cards: [] });
    await settle();
    expect(follower.view().paired).toBe(false);
    expect(reads(port)).toEqual([]);
  });

  it("covers every look of the replay", () => {
    expect(REPLAY.turns.length).toBe(10);
  });
});
