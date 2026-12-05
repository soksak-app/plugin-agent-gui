// @vitest-environment jsdom
// The permission mode of the status line and of the panel (docs/spec/gui.md#status-line) on the recorded meta values of Claude Code in the
// modes auto and default and of Codex in the sandbox workspace-write: the GUI names the mode as the person knows it, not by its identifier.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { CODEX_ERROR, REFUSAL, after, type Look } from "./replay";

async function mode(look: Look | null, app: string) {
  const { root, port } = openLook(look);
  port.emit("core.grid", gridWith({ state: "idle", pid: 1, app }));
  await settle();
  await settle();
  const line = root.querySelector<HTMLElement>('[data-expose="agent-gui.status-line"] .mode')!;
  const panel = [...root.querySelectorAll<HTMLElement>('[data-expose="agent-gui.panel"] .set-row')].find((row) => row.querySelector(".set-row__name")?.textContent === "권한 모드")!.querySelector(".set-row__control")!;
  return { line: line.textContent, title: line.title, panel: panel.textContent };
}

describe("permission mode", () => {
  it("names the mode auto of Claude Code", async () => {
    expect(after("Use the Bash tool").meta!.permissionMode).toBe("auto");
    expect(await mode(after("Use the Bash tool"), "claude-code")).toEqual({ line: "자동 모드", title: "auto", panel: "자동 모드" });
  });

  it("names the mode default of Claude Code, in which it asks before a call", async () => {
    expect(REFUSAL.turns[1].after!.meta!.permissionMode).toBe("default");
    expect(await mode(REFUSAL.turns[1].after, "claude-code")).toEqual({ line: "수동 모드", title: "default", panel: "수동 모드" });
  });

  it("names the sandbox workspace-write of Codex", async () => {
    expect(CODEX_ERROR.turns[0].after!.meta!.permissionMode).toBe("workspace-write");
    expect(await mode(CODEX_ERROR.turns[0].after, "codex")).toEqual({ line: "작업 폴더 쓰기", title: "workspace-write", panel: "작업 폴더 쓰기" });
  });
});
