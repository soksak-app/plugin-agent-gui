// The input queue (docs/spec/gui.md#input-queue): the three layers, the hold while the program waits for the person, one submit at a
// time, no second typing of a line, and the restore of an unloaded tab.
import { describe, expect, it } from "vitest";
import { createInputQueue, type Line } from "../src/input-queue";

function setup({ blocked = false, fail = 0 } = {}) {
  const submits: string[] = [];
  const timers: Array<() => void> = [];
  let failures = fail;
  const state = { blocked, lines: [] as Line[] };
  const queue = createInputQueue({
    submit: async (text) => {
      submits.push(text);
      if (failures > 0) {
        failures -= 1;
        throw new Error("tab t shows no owned session");
      }
    },
    blocked: () => state.blocked,
    changed: (lines) => { state.lines = lines; },
    setTimer: (run) => { timers.push(run); return timers.length - 1; },
    clearTimer: (handle) => { timers[handle as number] = () => {}; },
    maxTries: 2,
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  return { queue, submits, timers, state, settle };
}

describe("input queue", () => {
  it("submits a line (L1), marks it taken when the agent queues it (L2) and removes it at its prompt (L3)", async () => {
    const { queue, submits, state, settle } = setup();
    queue.enqueue("  hello   world ");
    expect(submits).toEqual(["hello world"]);
    expect(state.lines).toEqual([{ text: "hello world", state: "injecting", reason: null }]);
    await settle();
    queue.observe({ queued: ["hello world"] });
    expect(state.lines[0].state).toBe("awaiting");
    queue.observe({ prompts: ["hello world"] });
    expect(state.lines).toEqual([]);
  });

  it("submits one line at a time in the order of the sends", async () => {
    const { queue, submits, settle } = setup();
    queue.enqueue("one");
    queue.enqueue("two");
    expect(submits).toEqual(["one"]);
    await settle();
    queue.observe({ queued: ["one"] });
    expect(submits).toEqual(["one", "two"]);
  });

  it("holds the lines while the program waits for the person and submits them after the wait", async () => {
    const { queue, submits, state } = setup({ blocked: true });
    queue.enqueue("go on");
    expect(submits).toEqual([]);
    expect(state.lines).toEqual([{ text: "go on", state: "held", reason: "blocked" }]);
    state.blocked = false;
    queue.tick();
    expect(submits).toEqual(["go on"]);
  });

  it("does not type a line again: a submit that the agent does not take is stuck, and the next line goes on", async () => {
    const { queue, submits, timers, state, settle } = setup();
    queue.enqueue("lost");
    queue.enqueue("next");
    await settle();
    timers.at(-1)!();
    expect(state.lines[0]).toEqual({ text: "lost", state: "stuck", reason: "the agent did not take the line" });
    expect(submits).toEqual(["lost", "next"]);
    // A prompt of the stuck text that appears late still removes it.
    queue.observe({ prompts: ["lost"] });
    expect(state.lines.map((line) => line.text)).toEqual(["next"]);
  });

  it("submits again after a refused submit, and stops the line as stuck after the last try", async () => {
    const { queue, submits, state, settle } = setup({ fail: 2 });
    queue.enqueue("x");
    await settle();
    await settle();
    expect(submits).toEqual(["x", "x"]);
    expect(state.lines).toEqual([{ text: "x", state: "stuck", reason: "tab t shows no owned session" }]);
  });

  it("does not confirm a held line by a prompt of the same text that the person typed in the terminal tab", () => {
    const { queue, state } = setup({ blocked: true });
    queue.enqueue("same");
    queue.observe({ prompts: ["same"] });
    expect(state.lines).toHaveLength(1);
  });

  it("matches one take per line when two lines have the same text", async () => {
    const { queue, state, settle } = setup();
    queue.enqueue("dup");
    await settle();
    queue.observe({ queued: ["dup"] });
    queue.enqueue("dup");
    await settle();
    queue.observe({ queued: ["dup"] });
    expect(state.lines.map((line) => line.state)).toEqual(["awaiting", "injecting"]);
    queue.observe({ queued: ["dup", "dup"] });
    expect(state.lines.map((line) => line.state)).toEqual(["awaiting", "awaiting"]);
    queue.observe({ prompts: ["dup"] });
    expect(state.lines).toHaveLength(1);
  });

  it("removes only a held or stuck line", async () => {
    const { queue, settle } = setup();
    queue.enqueue("a");
    await settle();
    expect(() => queue.remove(0)).toThrow("line 0 is injecting");
    expect(() => queue.remove(3)).toThrow("the queue has no line 3");
  });

  it("refuses an empty line", () => {
    const { queue } = setup();
    expect(() => queue.enqueue("  \n ")).toThrow("the line is empty");
  });

  it("restores the lines of an unloaded tab: awaiting stays, a line whose submit did not answer is stuck, the rest is held", () => {
    const { queue, submits, state } = setup({ blocked: true });
    queue.restore([
      { text: "a", state: "awaiting", reason: null },
      { text: "b", state: "injecting", reason: null },
      { text: "c", state: "held", reason: "blocked" },
    ]);
    expect(state.lines).toEqual([
      { text: "a", state: "awaiting", reason: null },
      { text: "b", state: "stuck", reason: "the submit did not answer" },
      { text: "c", state: "held", reason: "blocked" },
    ]);
    expect(submits).toEqual([]);
  });

  // After an interrupt the agent puts the interrupted prompt back into its input line, so a submitted line joins it: the prompt or the queued
  // prompt holds the earlier text, a space and the line.
  it("confirms a line by a prompt that joins it to the text that the input line held before", async () => {
    const { queue, state, settle } = setup();
    queue.enqueue("next line");
    await settle();
    queue.observe({ queued: ["write a long story next line"] });
    expect(state.lines).toEqual([{ text: "next line", state: "awaiting", reason: null }]);
    queue.observe({ prompts: ["write a long story\nnext line"] });
    expect(state.lines).toEqual([]);
  });

  it("confirms a stuck line and the lines after it that one joined prompt holds", async () => {
    const { queue, state, timers, settle } = setup();
    queue.enqueue("first");
    await settle();
    timers.at(-1)!();
    expect(state.lines[0]).toMatchObject({ text: "first", state: "stuck" });
    queue.enqueue("second");
    await settle();
    queue.observe({ prompts: ["first second"] });
    expect(state.lines).toEqual([]);
  });

  it("confirms no line by a prompt that holds its text only inside other words", async () => {
    const { queue, state, settle } = setup();
    queue.enqueue("hello");
    await settle();
    queue.observe({ prompts: ["say hello there", "othello"] });
    expect(state.lines).toEqual([{ text: "hello", state: "injecting", reason: null }]);
  });

  it("confirms the submitted line of a prompt before a stuck line of the same text", async () => {
    const { queue, submits, timers, state, settle } = setup();
    queue.restore([{ text: "kiwi", state: "stuck", reason: "the session of tab t shows no input line of claude" }]);
    queue.enqueue("kiwi");
    expect(submits).toEqual(["kiwi"]);
    await settle();
    queue.observe({ prompts: ["kiwi"] });
    expect(state.lines).toEqual([{ text: "kiwi", state: "stuck", reason: "the session of tab t shows no input line of claude" }]);
    for (const run of timers) run();
    expect(state.lines).toEqual([{ text: "kiwi", state: "stuck", reason: "the session of tab t shows no input line of claude" }]);
  });
});
