// The recorded answers of the agents exposure (test/fixtures/session-replay.json, docs/spec/gui.md#fixture): for each line that the
// recording typed, the page of agents.session.read {count: 1000} and the meta values of agents.session.meta before the line and after
// the agent answered it. The tests read the conversation from it as the GUI reads it from the exposure.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Meta, Page, Tool } from "../src/session";

export interface Look {
  row: { tab: string; session: string | null; title: string | null; state: string } | null;
  page: Page | null;
  meta: Meta | null;
}

export interface Turn {
  text: string;
  before: Look | null;
  after: Look | null;
}

export interface Replay {
  source: string;
  turns: Turn[];
}

/** The recorded answers of the fixture file of test/fixtures. */
export function loadReplay(file: string): Replay {
  return JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures", file), "utf8"));
}

export const REPLAY: Replay = loadReplay("session-replay.json");

/**
 * The recorded answers of the sessions in which the person pressed Escape twice, once while the agent ran a call or thought and once while it
 * wrote its answer, then typed a line whose turn ended: test/mock/timelines/claude-interrupt.jsonl and codex-interrupt.jsonl of the agents
 * plugin 0.0.19.
 */
export const INTERRUPT = { claude: loadReplay("interrupt-claude.json"), codex: loadReplay("interrupt-codex.json") };

/** The look after the line that starts with the text. */
export function after(text: string): Look {
  const turn = REPLAY.turns.find((entry) => entry.text.startsWith(text));
  if (turn?.after == null) throw new Error(`the replay has no look after ${text}`);
  return turn.after;
}

/** Every call of the replay by identifier, as the last look that holds it gives it. */
export function allTools(): Record<string, Tool> {
  const tools: Record<string, Tool> = {};
  for (const turn of REPLAY.turns) for (const look of [turn.before, turn.after]) Object.assign(tools, look?.page?.tools ?? {});
  return tools;
}

/** The first call of the replay of the tool name. */
export function toolNamed(name: string): Tool {
  const tool = Object.values(allTools()).find((entry) => entry.name === name);
  if (tool === undefined) throw new Error(`the replay has no call of ${name}`);
  return tool;
}
