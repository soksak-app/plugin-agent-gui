// @vitest-environment jsdom
// The stop button (docs/spec/gui.md#stop) on the mock of the exposure boundary: shown while the agent works, agents.session.interrupt on
// a press, and hidden after a refusal.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { open } from "./open-page";

const WORKING = { state: "working", pid: 1, app: "claude-code" };
const button = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.stop"]')!;

describe("stop", () => {
  it("shows the button only while the agent works and interrupts the turn with agents.session.interrupt", async () => {
    const { port, root } = open();
    port.answer("agents.session.interrupt", () => null);
    port.emit("core.grid", gridWith());
    await settle();
    expect(button(root).hidden).toBe(true);
    port.emit("core.grid", gridWith(WORKING));
    await settle();
    expect(button(root).hidden).toBe(false);
    expect(button(root).dataset.command).toBe("agent-gui.stop");
    button(root).click();
    await settle();
    expect(port.calls.at(-1)).toEqual({ name: "agents.session.interrupt", params: { tab: "t" } });
    expect(button(root).hidden).toBe(false);
  });

  it("hides the button after a refusal", async () => {
    const { port, root, page } = open();
    port.emit("core.grid", gridWith(WORKING));
    await settle();
    await expect(page.commands["agent-gui.stop"]({})).rejects.toThrow("the mock port serves no agents.session.interrupt");
    expect(button(root).hidden).toBe(true);
    port.emit("core.grid", gridWith({ ...WORKING, pid: 2 }));
    await settle();
    expect(button(root).hidden).toBe(true);
  });
});
