// The progress of a subagent call (docs/spec/gui.md#subagents): what its result and its child calls state, never an estimate. A running
// subagent shows the calls that its session made and the last of them; an ended one shows the counts of its result.
import type { Tool } from "./session";

export interface AgentProgress {
  type: string | null;
  description: string | null;
  background: boolean;
  /** The calls of the subagent: the count of its result, else the child calls that the page holds. */
  calls: number;
  /** The last child call that the page holds, or null. */
  last: Tool | null;
  tokens: number | null;
  durationMs: number | null;
  model: string | null;
}

const string = (value: unknown): string | null => (typeof value === "string" && value !== "" ? value : null);
const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** The progress of the subagent call from its result and the calls of tools whose parent is the call, in start order. */
export function agentProgress(call: Tool, tools: Record<string, Tool>): AgentProgress {
  const input = call.input ?? {};
  const result = call.result ?? {};
  const children = Object.values(tools)
    .filter((tool) => tool.parent === call.id)
    .sort((a, b) => String(a.start ?? "").localeCompare(String(b.start ?? "")));
  return {
    type: string(input.subagent_type),
    description: string(input.description),
    background: result.background === true || input.run_in_background === true || input.run_in_background === "true",
    calls: number(result.tools) ?? children.length,
    last: children.at(-1) ?? null,
    tokens: number(result.tokens),
    durationMs: number(result.durationMs),
    model: string(result.model),
  };
}
