// @vitest-environment jsdom
// A screen that the agents plugin cannot read (agents A155-2, meta.screenError), such as a terminal tab that its card has not shown since
// the window loaded, is a line for the person under the header (docs/spec/gui.md#following), with 터미널 보기, which shows the tab.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { after } from "./replay";

async function withScreenError(screenError: string | null) {
  const look = structuredClone(after("Say ok."));
  (look.meta as any).screenError = screenError;
  const opened = openLook(look);
  opened.port.emit("core.grid", gridWith({ state: "blocked", pid: 1, app: "claude-code" }));
  await settle();
  await settle();
  return opened;
}

describe("screen error", () => {
  it("tells the person that the screen of a tab not shown since the reload is read once the tab is shown", async () => {
    const { root } = await withScreenError("tab tab-erqwda is not mounted: its card does not show it since the window loaded, so its screen cannot be read until it is shown");
    const line = root.querySelector<HTMLElement>('[data-expose="agent-gui.screen-error"]');
    expect(line).not.toBeNull();
    expect(line!.textContent).toContain("창을 다시 불러온 뒤 이 터미널 탭이 아직 보이지 않아 화면을 읽지 못했다. 터미널 탭을 한 번 보이면 읽는다.");
    expect(line!.textContent).not.toContain("tab-erqwda");
    expect(line!.querySelector('[data-expose="agent-gui.screen-error.terminal"]')).not.toBeNull();
  });

  it("shows another refusal of the screen with this tab for its identifier, and no line without one", async () => {
    const { root } = await withScreenError("tab tab-x cannot be written");
    expect(root.querySelector('[data-expose="agent-gui.screen-error"]')!.textContent).toContain("화면을 읽지 못했다: this tab cannot be written");
    const none = await withScreenError(null);
    expect(none.root.querySelector('[data-expose="agent-gui.screen-error"]')).toBeNull();
  });

  it("names no tab identifier and claims no first input while the screen cannot be read, as the agent may ask a question there", async () => {
    const look = structuredClone(after("Say ok."));
    look.page!.items = [];
    look.page!.total = 0;
    (look.meta as any).screenError = "view call runtime.status.watch surface tab-ayrbaa is not a surface of terminal";
    const { root, port } = openLook(look);
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    const line = root.querySelector('[data-expose="agent-gui.screen-error"]')!.textContent ?? "";
    expect(line).not.toContain("tab-ayrbaa");
    expect(line).toContain("this tab");
    expect(root.textContent).not.toContain("첫 입력을 기다린다");
  });
});
