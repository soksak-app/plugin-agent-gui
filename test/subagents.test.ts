// The progress of a subagent call (docs/spec/gui.md#subagents) on the recorded background subagent and on child calls.
import { describe, expect, it } from "vitest";
import { agentProgress } from "../src/subagents";
import type { Tool } from "../src/session";
import { allTools, toolNamed } from "./replay";

describe("subagent progress", () => {
  it("reads the type, the description and the background mark of the recorded subagent call", () => {
    const progress = agentProgress(toolNamed("Agent"), allTools());
    expect(progress).toMatchObject({ type: "Explore", description: "List files in working directory", background: true, calls: 0, last: null });
  });

  it("counts the child calls of a running subagent in start order and names the last", () => {
    const parent = { ...toolNamed("Agent"), state: "running" as const, result: null };
    const child = (id: string, start: string): Tool => ({ ...toolNamed("Read"), id, parent: parent.id, start });
    const progress = agentProgress(parent, { [parent.id]: parent, b: child("b", "2026-01-01T00:00:02Z"), a: child("a", "2026-01-01T00:00:01Z") });
    expect(progress.calls).toBe(2);
    expect(progress.last?.id).toBe("b");
  });

  it("takes the counts of an ended subagent from its result", () => {
    const ended = { ...toolNamed("Agent"), result: { tools: 7, tokens: 1200, durationMs: 9000, model: "m" } };
    expect(agentProgress(ended, {})).toMatchObject({ calls: 7, tokens: 1200, durationMs: 9000, model: "m" });
  });
});
