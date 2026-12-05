// @vitest-environment jsdom
// The call that waits for the answer of the person (docs/spec/gui.md#wait) on the recorded answers of the agents exposure while Claude Code
// asked for the permission of a read and of a command: the agents plugin gives the call running, and the program state of the tab is
// blocked, so the GUI draws the call as waiting for the answer, not as running.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { REFUSAL } from "./replay";

async function waitingOn(turn: number) {
  const { program, look } = REFUSAL.turns[turn].blocked![0];
  const opened = openLook(look);
  opened.port.answer("agents.session.choices", () => []);
  opened.port.emit("core.grid", gridWith(program));
  await settle();
  await settle();
  return opened;
}

describe("waiting call", () => {
  it("draws the command whose permission the screen asks as waiting for the answer", async () => {
    const { root, page } = await waitingOn(1);
    const row = root.querySelector<HTMLElement>('[data-kind="tool"][data-tool="bash"]')!;
    expect(row.dataset.state).toBe("waiting");
    expect(row.querySelector(".verb")!.textContent).toBe("Create empty probe-file.txt in current directory 허락 대기 중");
    expect(row.querySelector(".verb")!.textContent).not.toContain("실행 중");
    expect(page.status().wait).toBe("permission");
  });

  it("draws the read whose permission the screen asks as waiting for the answer", async () => {
    const { root } = await waitingOn(0);
    const row = root.querySelector<HTMLElement>('[data-kind="tool"][data-tool="read"]')!;
    expect(row.dataset.state).toBe("waiting");
    expect(row.querySelector(".verb")!.textContent).toBe("x.txt 허락 대기 중");
  });

  it("draws the call as running again once the program works", async () => {
    const { root, port } = await waitingOn(1);
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    const row = root.querySelector<HTMLElement>('[data-kind="tool"][data-tool="bash"]')!;
    expect(row.dataset.state).toBe("running");
    expect(row.querySelector(".verb")!.textContent).toBe("Create empty probe-file.txt in current directory 명령 실행 중");
  });
});
