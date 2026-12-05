// @vitest-environment jsdom
// The empty state of the conversation (docs/spec/gui.md#following) states only what the GUI knows: `<agent>가 첫 입력을 기다린다.` for a
// session that the agents plugin read and that holds no item, `<agent>가 시작 질문에 답을 기다린다.` for a question of the screen before the
// session; a session that the agents plugin does not follow or has not read yet, such as right after a reload of the window while the agent
// runs on in its terminal, shows the pending line and no empty state.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";

const text = (root: HTMLElement) => root.querySelector(".g-conv")!.textContent ?? "";

describe("empty state", () => {
  it("claims no first input while the agents plugin refuses the tab as running no agent of a known kind", async () => {
    const { root, port } = openLook(null);
    port.answer("agents.session.read", () => { throw new Error("tab tab-dhygus runs no agent of a known kind"); });
    port.answer("agents.session.meta", () => { throw new Error("tab tab-dhygus runs no agent of a known kind"); });
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    expect(text(root)).not.toContain("첫 입력을 기다린다");
    expect(root.querySelector(".pending")?.textContent).toContain("에이전트가 아직 세션을 기록하지 않았다");
    expect(root.textContent).not.toContain("tab-dhygus");
  });

  it("states the first input of a session that the agents plugin read and that holds no item", async () => {
    const { root, port } = openLook(null);
    const page = { tab: "t", kind: "claude", session: "s", title: null, generation: 0, total: 0, from: 0, next: 0, items: [], tools: {} };
    port.answer("agents.session.read", () => page);
    port.answer("agents.session.meta", () => ({ kind: "claude", session: "s", read: true, tasks: [], queue: [], files: [], prs: [] }));
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    expect(text(root)).toContain("claude가 첫 입력을 기다린다.");
    expect(root.querySelector(".pending")).toBeNull();
  });

  it("titles the header with the agent while the session has no title, and never with the fallback that names the session or the folder", async () => {
    for (const fallback of [{ text: "gui-a6y5p4-29", source: "session-name" }, { text: "gui.A6y5P4", source: "folder" }]) {
      const { root, port } = openLook(null);
      port.answer("agents.session.read", () => ({ tab: "t", kind: "claude", session: "s", title: null, titleFallback: fallback, generation: 0, from: 0, next: 0, total: 0, items: [], tools: {} }));
      port.answer("agents.session.meta", () => ({ wait: null, input: null }));
      port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
      port.emit("agents.session.list", [{ tab: "t", title: null, titleFallback: fallback, wait: null }]);
      await settle();
      await settle();
      expect(root.querySelector(".g-head__title")?.textContent).toBe("claude");
    }
  });
});
