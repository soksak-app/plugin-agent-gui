// @vitest-environment jsdom
// A session that the agents plugin has not read yet (docs/spec/gui.md#following), such as Codex that asks a question at its start before it
// writes its session, and a read that the agents plugin refuses: the GUI states them for the person and names no tab identifier.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { CODEX_ERROR } from "./replay";

const CODEX_BLOCKED = { state: "blocked", pid: 1, app: "codex" };

describe("session not read yet", () => {
  it("states that the session is not read yet without an error, and reads it once the agents plugin names it", async () => {
    // The agents plugin refuses the read with "the session of tab t is not read yet" while it has located no session of the tab.
    const { root, page, port } = openLook(null);
    port.answer("agents.session.choices", () => []);
    port.emit("core.grid", gridWith(CODEX_BLOCKED));
    port.emit("agents.session.list", [{ tab: "t", kind: "codex", session: null, title: null, state: "waiting" }]);
    await settle();
    await settle();
    expect(page.status().error).toBeNull();
    expect(root.querySelector<HTMLElement>(".read-error")!.hidden).toBe(true);
    const pending = root.querySelector<HTMLElement>(".pending")!;
    expect(pending.hidden).toBe(false);
    expect(pending.textContent).toBe("에이전트가 아직 세션을 기록하지 않았다. 기록이 생기면 대화를 보인다.");
    expect(root.textContent).not.toMatch(/tab t\b|not read yet/u);
    // The agents plugin locates the session: its row names it, and the GUI reads it.
    const look = CODEX_ERROR.turns[0].after!;
    port.show(look);
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "codex" }));
    port.emit("agents.session.list", [look.row]);
    await settle();
    await settle();
    expect(pending.hidden).toBe(true);
    expect(page.status()).toMatchObject({ session: look.page!.session, error: null });
    expect(root.querySelectorAll('[data-expose="agent-gui.row"]').length).toBe(look.page!.items.length);
  });

  it("reads and answers the choices of a question that the agent app asks before its session, such as the trust of the folder", async () => {
    // The question that Claude Code asks at its start in a new folder, before it writes its session; agents.session.choices reads it from the screen.
    const choices = [{ index: 0, text: "No, exit", current: true }, { index: 1, text: "Yes, I trust this folder", current: false }];
    const { root, port } = openLook(null);
    port.answer("agents.session.choices", () => choices);
    port.answer("agents.session.answer", () => null);
    port.emit("core.grid", gridWith({ state: "blocked", pid: 1, app: "claude-code" }));
    port.emit("agents.session.list", [{ tab: "t", kind: "claude", session: null, title: null, state: "waiting" }]);
    await settle();
    await settle();
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-expose="agent-gui.wait.choice"]')];
    expect(buttons.map((button) => button.textContent)).toEqual(["No, exit", "Yes, I trust this folder"]);
    expect(root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"] .wait-title')!.textContent).toBe("응답 필요");
    buttons[1].click();
    await settle();
    expect(port.calls.find((call) => call.name === "agents.session.answer")?.params).toEqual({ tab: "t", index: 1, text: "Yes, I trust this folder" });
  });

  it("states a tab that the agents plugin does not follow yet in the same way", async () => {
    const { root, page, port } = openLook(null);
    port.answer("agents.session.read", () => { throw new Error("tab t runs no agent of a known kind"); });
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    expect(page.status().error).toBeNull();
    expect(root.querySelector<HTMLElement>(".pending")!.hidden).toBe(false);
  });

  it("names no tab identifier in the error line of another refusal", async () => {
    const { root, page, port } = openLook(null);
    port.answer("agents.session.read", () => { throw new Error("tab tab-74sfpj is not in the window"); });
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    expect(page.status().error).toBe("tab tab-74sfpj is not in the window");
    const line = root.querySelector<HTMLElement>(".read-error")!;
    expect(line.hidden).toBe(false);
    expect(line.querySelector(".text")!.textContent).toBe("세션을 읽지 못했다: this tab is not in the window");
    expect(root.textContent).not.toContain("tab-74sfpj");
  });
});
