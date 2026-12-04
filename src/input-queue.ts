// The input queue of a GUI tab (docs/spec/gui.md#input-queue). A line that the person sends passes three layers before it leaves
// the queue:
//
//   L1  the submit: agents.session.submit types the line into the session of the paired terminal tab.
//   L2  the take: the agent holds the line, as a prompt that it queued (the queue of agents.session.meta) or as a prompt of the
//       conversation.
//   L3  the prompt: a prompt of the person with the same text appears in the conversation; the line leaves the queue.
//
// A line is held while the program waits for the person (blocked), so a line never answers a question or a permission request
// that the person did not see. Only one line is submitted at a time: the next one waits for the take of the one before, so the
// order of the lines is the order of the sends. A line that was typed is never typed again: a submit that the agent does not take
// within the time stops the line as stuck, and the person removes it or types it again.

/** The states of a line: held before its submit, injecting from its submit to its take, awaiting from its take to its prompt, stuck. */
export type LineState = "held" | "injecting" | "awaiting" | "stuck";

export interface Line {
  text: string;
  state: LineState;
  reason: string | null;
}

export interface QueueDeps {
  /** L1: types the line into the session; a rejection is a failed submit. */
  submit(text: string): Promise<unknown>;
  /** Whether the program waits for the person now. */
  blocked(): boolean;
  /** Receives the lines after each change. */
  changed(lines: Line[]): void;
  setTimer?(run: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
  /** The time from a submit to its take before the line is stuck, in milliseconds. */
  timeoutMs?: number;
  /** The submits that may fail before the line is stuck. */
  maxTries?: number;
}

export interface InputQueue {
  enqueue(text: string): Line[];
  remove(index: number): Line[];
  /** prompts: the texts of the prompts that appeared since the last call, in order; queued: the prompts that the agent queues now. */
  observe(seen: { prompts?: string[]; queued?: string[] }): void;
  /** Runs the queue again, such as after the program stopped waiting for the person. */
  tick(): void;
  lines(): Line[];
  restore(saved: Line[]): void;
  dispose(): void;
}

/** The text of a line as the queue compares it: white space collapsed and trimmed. */
export const normalize = (text: string): string => String(text ?? "").replace(/\s+/gu, " ").trim();

interface Entry extends Line {
  tries: number;
}

export function createInputQueue(deps: QueueDeps): InputQueue {
  const setTimer = deps.setTimer ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const clearTimer = deps.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const timeoutMs = deps.timeoutMs ?? 5000;
  const maxTries = deps.maxTries ?? 2;
  const entries: Entry[] = [];
  let timer: unknown = null;
  let disposed = false;

  const lines = (): Line[] => entries.map(({ text, state, reason }) => ({ text, state, reason }));
  const changed = () => deps.changed(lines());
  const stopTimer = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
  };

  function drain(): void {
    if (disposed || entries.some((entry) => entry.state === "injecting")) return;
    const next = entries.find((entry) => entry.state === "held");
    if (next === undefined) return;
    if (deps.blocked()) {
      if (next.reason !== "blocked") {
        next.reason = "blocked";
        changed();
      }
      return;
    }
    next.state = "injecting";
    next.reason = null;
    next.tries += 1;
    changed();
    deps.submit(next.text).then(() => {
      // The take may have arrived before the submit answered.
      if (next.state !== "injecting" || !entries.includes(next)) return;
      stopTimer();
      timer = setTimer(() => {
        timer = null;
        if (next.state !== "injecting" || !entries.includes(next)) return;
        next.state = "stuck";
        next.reason = "the agent did not take the line";
        changed();
        drain();
      }, timeoutMs);
    }, (error: unknown) => {
      if (next.state !== "injecting" || !entries.includes(next)) return;
      const text = error instanceof Error ? error.message : String(error);
      next.state = next.tries >= maxTries ? "stuck" : "held";
      next.reason = text;
      changed();
      drain();
    });
  }

  // The line that a seen text confirms: the oldest submitted line with that text. A held line is not confirmed, because the person
  // may type the same text in the terminal tab while the GUI holds its own.
  const submitted = (text: string, states: LineState[]) => entries.find((entry) => states.includes(entry.state) && normalize(entry.text) === text);

  return {
    enqueue(text) {
      const line = normalize(text);
      if (line === "") throw new Error("the line is empty");
      entries.push({ text: line, state: "held", reason: null, tries: 0 });
      changed();
      drain();
      return lines();
    },
    remove(index) {
      const entry = entries[index];
      if (entry === undefined) throw new Error(`the queue has no line ${index}`);
      if (entry.state !== "held" && entry.state !== "stuck") throw new Error(`line ${index} is ${entry.state}; only a held or stuck line is removed`);
      entries.splice(index, 1);
      changed();
      drain();
      return lines();
    },
    observe({ prompts = [], queued = [] }) {
      let change = false;
      for (const prompt of prompts) {
        const entry = submitted(normalize(prompt), ["injecting", "awaiting", "stuck"]);
        if (entry === undefined) continue;
        if (entry.state === "injecting") stopTimer();
        entries.splice(entries.indexOf(entry), 1);
        change = true;
      }
      // L2: a queued prompt takes one injecting line of its text that no awaiting line already stands for.
      const counts = new Map<string, number>();
      for (const text of queued.map(normalize)) counts.set(text, (counts.get(text) ?? 0) + 1);
      for (const entry of entries) {
        if (entry.state !== "awaiting") continue;
        const left = counts.get(normalize(entry.text)) ?? 0;
        if (left > 0) counts.set(normalize(entry.text), left - 1);
      }
      for (const entry of entries) {
        if (entry.state !== "injecting") continue;
        const left = counts.get(normalize(entry.text)) ?? 0;
        if (left === 0) continue;
        counts.set(normalize(entry.text), left - 1);
        stopTimer();
        entry.state = "awaiting";
        entry.reason = null;
        change = true;
      }
      if (change) changed();
      drain();
    },
    tick() {
      const held = entries.find((entry) => entry.state === "held");
      if (held?.reason === "blocked" && !deps.blocked()) held.reason = null;
      drain();
    },
    lines,
    // The lines of a GUI tab that was unloaded: an awaiting line keeps waiting for its prompt, a line whose submit had not answered is
    // stuck, because it may have been typed, and every other line is held again.
    restore(saved) {
      for (const line of saved) {
        const state: LineState = line.state === "awaiting" ? "awaiting" : line.state === "injecting" ? "stuck" : line.state === "stuck" ? "stuck" : "held";
        entries.push({ text: line.text, state, reason: state === "stuck" ? line.reason ?? "the submit did not answer" : null, tries: 0 });
      }
      changed();
      drain();
    },
    dispose() {
      disposed = true;
      stopTimer();
      entries.length = 0;
    },
  };
}
