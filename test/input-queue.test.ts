// The input queue (docs/spec/gui.md#input-queue): the three layers, the hold while the program waits for the person, one submit at a
// time and no second typing of a line.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInputQueue, type Line } from "../src/input-queue";

function setup({ blocked = false, fail = 0, answers = [] as unknown[] } = {}) {
  const submits: string[] = [];
  // The answers of the submits in their order, which a deferred answer resolves later: undefined answers at once with nothing.
  const pending: ((value: unknown) => void)[] = [];
  let failures = fail;
  const state = { blocked, lines: [] as Line[] };
  const queue = createInputQueue({
    submit: async (text) => {
      submits.push(text);
      if (failures > 0) {
        failures -= 1;
        throw new Error("tab t shows no owned session");
      }
      const answer = answers.shift();
      if (answer === "deferred") return new Promise((resolve) => pending.push(resolve));
      return answer;
    },
    blocked: () => state.blocked,
    changed: (lines) => { state.lines = lines; },
    maxTries: 2,
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  // The screen of the agent: working on a turn or not, a box or none, the text of the input line.
  const screen = (working: boolean, input: string | null, box = false) => queue.observe({ screen: { working, box, input } });
  return { queue, submits, state, settle, screen, pending };
}

describe("input queue", () => {
  it("stops a line as stuck when its submit answers not taken, also after the turn end was seen before the answer", async () => {
    const { queue, submits, state, settle, screen, pending } = setup({ answers: ["deferred", undefined] });
    queue.enqueue("one");
    queue.enqueue("two");
    screen(true, "");
    screen(false, "one");
    expect(state.lines[0].state).toBe("injecting");
    pending.shift()?.({ taken: false, reason: "the input line still holds the line at idle" });
    await settle();
    expect(state.lines[0]).toEqual({ text: "one", state: "stuck", reason: "the agent did not take the line" });
    expect(submits).toEqual(["one", "two"]);
  });

  it("marks a line taken when its submit answers taken, before any prompt shows it", async () => {
    const { queue, submits, state, settle } = setup({ answers: [{ taken: true }] });
    queue.enqueue("one");
    queue.enqueue("two");
    await settle();
    expect(state.lines[0].state).toBe("awaiting");
    expect(submits).toEqual(["one", "two"]);
  });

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

  it("does not type a line again: a line that the turn ends without is stuck, and the next line goes on", async () => {
    const { queue, submits, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("lost");
    queue.enqueue("next");
    await settle();
    screen(true, "lost");
    screen(false, "lost");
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
    const { queue, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("first");
    await settle();
    screen(false, "first");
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
    const { queue, submits, state, settle, screen } = setup({ fail: 2 });
    queue.enqueue("kiwi");
    await settle();
    await settle();
    expect(state.lines).toEqual([{ text: "kiwi", state: "stuck", reason: "tab t shows no owned session" }]);
    queue.enqueue("kiwi");
    expect(submits).toEqual(["kiwi", "kiwi", "kiwi"]);
    await settle();
    queue.observe({ prompts: ["kiwi"] });
    expect(state.lines).toEqual([{ text: "kiwi", state: "stuck", reason: "tab t shows no owned session" }]);
    screen(false, "");
    expect(state.lines).toEqual([{ text: "kiwi", state: "stuck", reason: "tab t shows no owned session" }]);
  });
});

// No time decides that the agent passed a line by: a line stays injecting until an event shows its take, and stops as stuck only on an
// event that shows that the agent passed it by, a turn that ended or a box that appeared while the input line still holds it.
describe("the take of a typed line", () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it("keeps a typed line injecting while the agent works, however long it takes", async () => {
    // A mock clock: each timeout and interval set from here on is kept, and elapse runs them all, as if any length of time passed.
    const timers: (() => void)[] = [];
    const keep = ((callback: () => void) => { timers.push(callback); return 0; }) as unknown as typeof setTimeout;
    vi.spyOn(globalThis, "setTimeout").mockImplementation(keep);
    vi.spyOn(globalThis, "setInterval").mockImplementation(keep as unknown as typeof setInterval);
    const elapse = async () => { for (let round = 0; round < 10; round += 1) { await Promise.resolve(); for (const callback of timers.splice(0)) callback(); } };
    const { queue, state, screen } = setup();
    screen(true, "");
    queue.enqueue("slow");
    await elapse();
    screen(true, "slow");
    await elapse();
    expect(state.lines).toEqual([{ text: "slow", state: "injecting", reason: null }]);
    queue.observe({ queued: ["slow"] });
    expect(state.lines).toEqual([{ text: "slow", state: "awaiting", reason: null }]);
  });

  it("stops the line as stuck when the turn ends and the input line still holds it, and the next line goes on", async () => {
    const { queue, submits, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("left");
    queue.enqueue("after");
    await settle();
    screen(true, "left");
    expect(state.lines[0]).toEqual({ text: "left", state: "injecting", reason: null });
    screen(false, "left");
    expect(state.lines[0]).toEqual({ text: "left", state: "stuck", reason: "the agent did not take the line" });
    expect(submits).toEqual(["left", "after"]);
  });

  it("takes a line at the end of a turn after which the input line no longer holds it, and the next line goes on", async () => {
    const { queue, submits, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("gone");
    queue.enqueue("then");
    await settle();
    screen(true, "gone");
    screen(false, "");
    expect(state.lines[0]).toEqual({ text: "gone", state: "awaiting", reason: null });
    expect(submits).toEqual(["gone", "then"]);
    // The prompt joins it to the text that the input line held before without white space, so no prompt confirms it; the turn end took it.
    queue.observe({ prompts: ["earlier text.gone"] });
    expect(state.lines[0]).toEqual({ text: "gone", state: "awaiting", reason: null });
  });

  it("does not stop a line that was typed while the agent rested before any turn: no turn ended", async () => {
    const { queue, state, settle, screen } = setup();
    screen(false, "");
    queue.enqueue("idle line");
    await settle();
    screen(false, "idle line");
    expect(state.lines).toEqual([{ text: "idle line", state: "injecting", reason: null }]);
    // The agent takes it: the turn starts and the input line empties.
    screen(true, "");
    expect(state.lines).toEqual([{ text: "idle line", state: "injecting", reason: null }]);
    queue.observe({ prompts: ["idle line"] });
    expect(state.lines).toEqual([]);
  });

  it("stops the line as stuck when a box appears while the input line still holds it", async () => {
    const { queue, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("boxed");
    await settle();
    screen(true, "boxed", true);
    expect(state.lines).toEqual([{ text: "boxed", state: "stuck", reason: "the agent did not take the line" }]);
  });

  it("does not stop a line under a box that stands in place of the input line", async () => {
    const { queue, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("under");
    await settle();
    screen(true, null, true);
    screen(false, null, true);
    expect(state.lines).toEqual([{ text: "under", state: "injecting", reason: null }]);
  });

  it("decides nothing before the submit answered", async () => {
    const { queue, state, screen } = setup();
    screen(true, "");
    queue.enqueue("early");
    screen(false, "early");
    expect(state.lines).toEqual([{ text: "early", state: "injecting", reason: null }]);
  });

  it("stops a queued line as stuck when an interrupt ends the turn and puts it back into the input line", async () => {
    const { queue, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("queued");
    await settle();
    queue.observe({ queued: ["queued"], screen: { working: true, box: false, input: "" } });
    expect(state.lines).toEqual([{ text: "queued", state: "awaiting", reason: null }]);
    queue.observe({ queued: [], screen: { working: false, box: false, input: "write a long story\nqueued" } });
    expect(state.lines).toEqual([{ text: "queued", state: "stuck", reason: "the agent did not take the line" }]);
  });

  it("keeps a queued line awaiting when the turn ends and the agent starts it as its next prompt", async () => {
    const { queue, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("next");
    await settle();
    queue.observe({ queued: ["next"], screen: { working: true, box: false, input: "" } });
    queue.observe({ queued: [], screen: { working: false, box: false, input: "" } });
    expect(state.lines).toEqual([{ text: "next", state: "awaiting", reason: null }]);
    queue.observe({ prompts: ["next"], screen: { working: true, box: false, input: "" } });
    expect(state.lines).toEqual([]);
  });

  it("takes a line that stopped as passed by when the agent queues it after all", async () => {
    const { queue, state, settle, screen } = setup();
    screen(true, "");
    queue.enqueue("late");
    await settle();
    screen(false, "late");
    expect(state.lines[0].state).toBe("stuck");
    queue.observe({ queued: ["late"] });
    expect(state.lines).toEqual([{ text: "late", state: "awaiting", reason: null }]);
  });
});
