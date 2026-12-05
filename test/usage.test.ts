// @vitest-environment jsdom
// The effort and the rate limits in the status line (docs/spec/gui.md#status-line) on the recorded meta values of Codex, whose rollout names
// them, and of Claude Code, whose status line names them through the relay: the status line shows them as the footer of the agent does.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { CODEX_STATUS, REFUSAL, type Look } from "./replay";

async function line(look: Look | null, app: string) {
  const { root, port } = openLook(look);
  port.emit("core.grid", gridWith({ state: "idle", pid: 1, app }));
  await settle();
  await settle();
  return root.querySelector<HTMLElement>('[data-expose="agent-gui.status-line"]')!;
}

describe("effort and usage", () => {
  it("shows the effort and the part of the monthly window that is left, with the plan, of Codex", async () => {
    const look = CODEX_STATUS.turns.at(-1)!.after!;
    const { effort, rateLimits } = look.meta!.status!;
    expect(effort).toBe("high");
    expect(rateLimits!.windows[0]).toMatchObject({ name: "primary", minutes: 43200 });
    const status = await line(look, "codex");
    expect(status.querySelector(".effort")!.textContent).toBe("추론 high");
    expect(status.querySelector(".usage")!.textContent).toBe(`월간 ${100 - rateLimits!.windows[0].usedPercent!}% 남음 · ${rateLimits!.plan}`);
    expect(status.querySelector(".usage")!.getAttribute("title")).toMatch(/^월간 초기화 /u);
  });

  it("shows the effort and the part of the weekly window that is left of Claude Code", async () => {
    const look = REFUSAL.turns.at(-1)!.after!;
    const { effort, rateLimits } = look.meta!.status!;
    expect(effort).toBe("medium");
    expect(rateLimits).toEqual({ plan: null, windows: [{ name: "seven_day", minutes: 10080, usedPercent: 12, resetsAt: "2026-12-07T23:00:00.000Z" }] });
    const status = await line(look, "claude-code");
    expect(status.querySelector(".effort")!.textContent).toBe("추론 medium");
    expect(status.querySelector(".usage")!.textContent).toBe("주간 88% 남음");
  });

  it("shows neither while the meta values name no status", async () => {
    const look = structuredClone(REFUSAL.turns.at(-1)!.after!);
    look.meta!.status = null;
    const status = await line(look, "claude-code");
    expect(status.querySelector(".effort")).toBeNull();
    expect(status.querySelector(".usage")).toBeNull();
  });
});
