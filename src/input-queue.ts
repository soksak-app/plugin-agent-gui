// The input queue of the GUI (docs/spec/gui.md#input-queue). A line that the person sends passes three layers before it leaves
// the queue:
//
//   L1  the submit: agents.session.submit types the line into the session of the terminal tab.
//   L2  the take: the agent holds the line, as a prompt that it queued (the queue of agents.session.meta) or as a prompt of the
//       conversation.
//   L3  the prompt: a prompt of the person with the same text appears in the conversation; the line leaves the queue.
//
// A line is held while the program waits for the person (blocked), so a line never answers a question or a permission request
// that the person did not see. Only one line is submitted at a time: the next one waits for the take of the one before, so the
// order of the lines is the order of the sends. A line that was typed is never typed again. A typed line stays injecting until an
// event shows its take; it stops as stuck only on an event that shows that the agent passed it by: the turn ended (working, then not
// working) or a box of the screen appeared, no queued prompt holds the line, and the input line still holds its text, also for a line
// that the agent queued and an interrupt put back into the input line. A typed line whose turn ended while the input line no longer
// holds it was taken, also when no prompt shows it yet: it awaits its prompt, and the next line goes on. The person removes a stuck
// line or types it again. No time decides it: an agent that is slow to take a line is no agent that refused it.

/** The states of a line: held before its submit, injecting from its submit to its take, awaiting from its take to its prompt, stuck. */
export type LineState = "held" | "injecting" | "awaiting" | "stuck";

export interface Line {
  text: string;
  state: LineState;
  reason: string | null;
}

export interface QueueDeps {
  /**
   * L1: types the line into the session; a rejection is a failed submit. line stands for the line in the queue, the same object for each
   * try of the line and another for every other line, also one of the same text.
   */
  submit(text: string, line: object): Promise<unknown>;
  /** Whether the program waits for the person now. */
  blocked(): boolean;
  /** Receives the lines after each change. */
  changed(lines: Line[]): void;
  /** The submits that may fail before the line is stuck. */
  maxTries?: number;
}

/**
 * What the screen of the agent shows at an observation: whether the program works on a turn, whether a box of the screen shows, and the
 * text of the input line (null while no input line shows, such as under a box).
 */
export interface Screen {
  working: boolean;
  box: boolean;
  input: string | null;
}

export interface InputQueue {
  enqueue(text: string): Line[];
  remove(index: number): Line[];
  /**
   * prompts: the texts of the prompts that appeared since the last call, in order; queued: the prompts that the agent queues now; screen:
   * what the screen shows now, which decides whether the agent passed a typed line by.
   */
  observe(seen: { prompts?: string[]; queued?: string[]; screen?: Screen }): void;
  /** Runs the queue again, such as after the program stopped waiting for the person. */
  tick(): void;
  lines(): Line[];
  /**
   * Takes back the lines of a stored state, such as after a reload of the view: a line that waited for its take awaits it again, a line
   * that was typed when the view ended may have reached the agent or not, so it stops as stuck for the person to judge, and a held line
   * stays held.
   */
  restore(saved: Line[]): void;
  /**
   * Takes the end of the agent: a line that was typed before the agent ended, such as /exit, which ends it, reached the agent, so the lines
   * that were typed (injecting, awaiting, or stuck because the agent showed no take of them) leave the queue; a held line was never typed
   * and stays for the next agent.
   */
  ended(): void;
  /**
   * Takes the command lines, such as /mcp, which the agent runs without a prompt of its conversation, once the input line is empty after their
   * submit: the agent took them.
   */
  commandsTaken(): void;
  dispose(): void;
}

/** The text of a line as the queue compares it: white space collapsed and trimmed. */
export const normalize = (text: string): string => String(text ?? "").replace(/\s+/gu, " ").trim();

/**
 * Whether the compared text whole holds the compared line part: equal to it, or joined to other text before or after it by white space.
 * After an interrupt the agent puts the interrupted prompt back into its input line, and a submitted line joins it in one prompt.
 */
export function joins(whole: string, part: string): boolean {
  return part !== "" && (whole === part || whole.startsWith(`${part} `) || whole.endsWith(` ${part}`));
}

/** The reason of a typed line that the agent passed by: its turn ended or a box appeared, and the input line still holds the line. */
const NOT_TAKEN = "the agent did not take the line";

interface Entry extends Line {
  tries: number;
  /** Whether the submit of the line answered: the line is in the input line of the agent. */
  sent: boolean;
  /** Whether the program worked on a turn since the submit of the line started. */
  turn: boolean;
  /** Whether a box of the screen showed at the start of the submit, so that only a box that appears after it decides. */
  boxed: boolean;
}

export function createInputQueue(deps: QueueDeps): InputQueue {
  const maxTries = deps.maxTries ?? 2;
  const entries: Entry[] = [];
  let disposed = false;
  // The screen of the last observation.
  let screen: Screen | null = null;

  const lines = (): Line[] => entries.map(({ text, state, reason }) => ({ text, state, reason }));
  const changed = () => deps.changed(lines());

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
    next.sent = false;
    next.turn = screen?.working === true;
    next.boxed = screen?.box === true;
    changed();
    deps.submit(next.text, next).then((answer: unknown) => {
      if (next.state !== "injecting" || !entries.includes(next)) return;
      // The answer of the submit decides the take when it names it, whatever the order in which the turn end and the answer arrive:
      // taken goes on to the prompt, and not taken stops the line for the person.
      const taken = typeof answer === "object" && answer !== null ? (answer as { taken?: unknown }).taken : undefined;
      if (taken === true || taken === false) {
        next.state = taken ? "awaiting" : "stuck";
        next.reason = taken ? null : NOT_TAKEN;
        changed();
        drain();
        return;
      }
      // An answer that names no take: the take may have arrived before the submit answered; else the line waits for the next observation.
      next.sent = true;
    }, (error: unknown) => {
      if (next.state !== "injecting" || !entries.includes(next)) return;
      const text = error instanceof Error ? error.message : String(error);
      next.state = next.tries >= maxTries ? "stuck" : "held";
      next.reason = text;
      changed();
      drain();
    });
  }

  // The lines that a seen prompt confirms: the oldest submitted line with its text, else the oldest submitted lines that it joins, at its
  // start or at its end, until no text is left. A held line is not confirmed, because the person may type the same text in the terminal
  // tab while the GUI holds its own. An injecting or awaiting line is confirmed before a stuck one, so a line sent again after a stuck
  // line of the same text is the line of its prompt and the stuck line stays.
  const SUBMITTED: LineState[] = ["injecting", "awaiting", "stuck"];
  const confirmed = (prompt: string): Entry[] => {
    let rest = normalize(prompt);
    const found: Entry[] = [];
    const open = () => {
      const left = entries.filter((entry) => SUBMITTED.includes(entry.state) && !found.includes(entry));
      return [...left.filter((entry) => entry.state !== "stuck"), ...left.filter((entry) => entry.state === "stuck")];
    };
    while (rest !== "") {
      const exact = open().find((entry) => normalize(entry.text) === rest);
      if (exact !== undefined) {
        found.push(exact);
        break;
      }
      const joined = open().find((entry) => joins(rest, normalize(entry.text)));
      if (joined === undefined) break;
      found.push(joined);
      const text = normalize(joined.text);
      rest = rest.startsWith(`${text} `) ? rest.slice(text.length + 1) : rest.slice(0, rest.length - text.length - 1);
    }
    return found;
  };

  return {
    enqueue(text) {
      const line = normalize(text);
      if (line === "") throw new Error("the line is empty");
      entries.push({ text: line, state: "held", reason: null, tries: 0, sent: false, turn: false, boxed: false });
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
    observe({ prompts = [], queued = [], screen: seen }) {
      let change = false;
      for (const prompt of prompts) {
        for (const entry of confirmed(prompt)) {
          entries.splice(entries.indexOf(entry), 1);
          change = true;
        }
      }
      // L2: a queued prompt takes one injecting line that it holds, as its text or joined to the text before it, and that no awaiting line
      // already stands for. A line that stopped because the agent seemed to pass it by is taken too: the take shows that it did not.
      const left = queued.map(normalize);
      const take = (text: string): boolean => {
        const at = left.indexOf(text) >= 0 ? left.indexOf(text) : left.findIndex((whole) => joins(whole, text));
        if (at < 0) return false;
        left.splice(at, 1);
        return true;
      };
      // The lines that a queued prompt holds now.
      const held = new Set<Entry>();
      for (const entry of entries) if (entry.state === "awaiting" && take(normalize(entry.text))) held.add(entry);
      for (const entry of entries) {
        if (!(entry.state === "injecting" || (entry.state === "stuck" && entry.reason === NOT_TAKEN)) || !take(normalize(entry.text))) continue;
        entry.state = "awaiting";
        entry.reason = null;
        held.add(entry);
        change = true;
      }
      if (seen !== undefined) {
        screen = seen;
        const input = seen.input === null ? null : normalize(seen.input);
        for (const entry of entries) {
          if (entry.state !== "injecting" && entry.state !== "awaiting") continue;
          if (seen.working) entry.turn = true;
          if (!seen.box) entry.boxed = false;
          // The agent passed the line by: its turn ended or a box appeared after the submit, no queued prompt holds the line, and the input
          // line still holds it, as after an interrupt, which puts the queued prompts back into the input line.
          const passed = (entry.turn && !seen.working) || (seen.box && !entry.boxed);
          const sent = entry.state === "awaiting" || entry.sent;
          if (!sent || held.has(entry) || input === null) continue;
          if (joins(input, normalize(entry.text))) {
            if (!passed) continue;
            entry.state = "stuck";
            entry.reason = NOT_TAKEN;
            change = true;
          } else if (entry.state === "injecting" && entry.turn && !seen.working) {
            // The turn ended and the input line no longer holds the line: the agent took it, also when no prompt read so far shows it, such
            // as a prompt that joins it to text that the input line held before without white space; the next line goes on.
            entry.state = "awaiting";
            change = true;
          }
        }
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
    commandsTaken() {
      const typed = entries.filter((entry) => entry.text.trimStart().startsWith("/") && (entry.state === "injecting" || entry.state === "awaiting" || (entry.state === "stuck" && entry.reason === NOT_TAKEN)));
      if (typed.length === 0) return;
      for (const entry of typed) entries.splice(entries.indexOf(entry), 1);
      changed();
      drain();
    },
    ended() {
      const typed = entries.filter((entry) => entry.state === "injecting" || entry.state === "awaiting" || (entry.state === "stuck" && entry.reason === NOT_TAKEN));
      if (typed.length === 0) return;
      for (const entry of typed) entries.splice(entries.indexOf(entry), 1);
      changed();
    },
    restore(saved) {
      for (const line of saved) {
        if (typeof line?.text !== "string" || line.text === "") continue;
        const state: LineState = line.state === "awaiting" ? "awaiting" : line.state === "injecting" || line.state === "stuck" ? "stuck" : "held";
        entries.push({ text: line.text, state, reason: state === "stuck" ? line.reason ?? "the view ended while the line was typed" : state === "held" ? line.reason ?? null : null, tries: 0, sent: false, turn: false, boxed: false });
      }
      changed();
      drain();
    },
    dispose() {
      disposed = true;
      entries.length = 0;
    },
  };
}
