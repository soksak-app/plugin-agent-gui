// @vitest-environment jsdom
// The stop button (docs/spec/gui.md#stop) on the mock of the exposure boundary: shown while the agent works, agents.session.interrupt on
// a press, and hidden after a refusal.
import { describe, expect, it } from "vitest";
import type { GridTab } from "../src/port";
import { gridWith, settle } from "./mock-port";
import { open } from "./open-page";

const WORKING = { state: "working", pid: 1, app: "claude-code" };
const ENDED = { state: "idle", pid: 2, app: "zsh" };
const RESUMED: GridTab = { tab: "t2", plugin: "terminal", title: "claude", active: true, params: { session: "owned-2" }, program: WORKING };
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

  it("shows the button again for the tab of a resumed session and after an interrupt that succeeds", async () => {
    const { port, root, page } = open();
    port.answer("agents.session.interrupt", ({ tab }) => { if (tab === "t") throw new Error("tab t shows no owned session"); return { tab }; });
    port.answer("agents.session.resume", () => ({ card: "card", tab: "t2" }));
    port.emit("core.grid", gridWith(WORKING));
    await settle();
    await expect(page.commands["agent-gui.stop"]({})).rejects.toThrow("tab t shows no owned session");
    expect(button(root).hidden).toBe(true);
    port.emit("core.grid", gridWith(ENDED, [RESUMED]));
    await settle();
    await page.commands["agent-gui.resume"]({});
    await settle();
    expect(page.status()).toMatchObject({ tab: "t2", program: "working" });
    expect(button(root).hidden).toBe(false);

    port.answer("agents.session.interrupt", ({ tab }) => { if (tab === "t2") throw new Error("a moment ago"); return { tab }; });
    await expect(page.commands["agent-gui.stop"]({})).rejects.toThrow("a moment ago");
    expect(button(root).hidden).toBe(true);
    port.answer("agents.session.interrupt", ({ tab }) => ({ tab }));
    await page.commands["agent-gui.stop"]({});
    port.emit("core.grid", gridWith(ENDED, [{ ...RESUMED, program: { ...WORKING, pid: 4 } }]));
    await settle();
    expect(button(root).hidden).toBe(false);
  });

  it("clears the input line before the first line after an interrupt, so the line is not joined to the restored prompt", async () => {
    const { port, page } = open();
    port.answer("agents.session.interrupt", ({ tab }) => ({ tab }));
    port.answer("agents.session.clear", () => ({ cleared: true, text: "write a long story" }));
    port.emit("core.grid", gridWith(WORKING));
    await settle();
    await page.commands["agent-gui.stop"]({});
    port.emit("core.grid", gridWith({ ...WORKING, state: "idle" }));
    await settle();
    await page.commands["agent-gui.send"]({ text: "next line" });
    await settle();
    await page.commands["agent-gui.send"]({ text: "after" });
    await settle();
    const order = () => port.calls.filter(({ name }) => /^agents\.session\.(interrupt|clear|submit)$/u.test(name));
    expect(order()).toEqual([
      { name: "agents.session.interrupt", params: { tab: "t" } },
      { name: "agents.session.clear", params: { tab: "t" } },
      { name: "agents.session.submit", params: { tab: "t", text: "next line" } },
    ]);
    // The second line waits for the take of the first, and no second clear was sent for it.
    expect(page.status().queue.map((line) => line.state)).toEqual(["injecting", "held"]);
  });

  it("submits nothing while the clear is refused, stops that line with the refusal and submits the lines after it without a clear", async () => {
    const { port, page } = open();
    port.answer("agents.session.interrupt", ({ tab }) => ({ tab }));
    port.answer("agents.session.clear", () => { throw new Error("the session of tab t shows no input line of claude"); });
    port.emit("core.grid", gridWith({ ...WORKING, state: "idle" }));
    await settle();
    await page.commands["agent-gui.stop"]({});
    await page.commands["agent-gui.send"]({ text: "next line" });
    await settle();
    expect(port.calls.filter(({ name }) => name === "agents.session.submit")).toEqual([]);
    // The refused clear is a refused submit of the line: it is tried once more, clear first, and then stops.
    expect(port.calls.filter(({ name }) => name === "agents.session.clear")).toHaveLength(2);
    expect(page.status().queue).toEqual([{ text: "next line", state: "stuck", reason: "the session of tab t shows no input line of claude" }]);

    // The clear belonged to that line: a later line, also the same text sent again, is submitted as before.
    await page.commands["agent-gui.send"]({ text: "next line" });
    await settle();
    expect(port.calls.filter(({ name }) => name === "agents.session.clear")).toHaveLength(2);
    expect(port.calls.filter(({ name }) => name === "agents.session.submit")).toEqual([{ name: "agents.session.submit", params: { tab: "t", text: "next line" } }]);
    expect(page.status().queue.map((line) => line.state)).toEqual(["stuck", "injecting"]);
  });

  it("clears nothing before a line when no interrupt came before it", async () => {
    const { port, page } = open();
    port.emit("core.grid", gridWith({ ...WORKING, state: "idle" }));
    await settle();
    await page.commands["agent-gui.send"]({ text: "hello" });
    await settle();
    expect(port.calls.filter(({ name }) => name === "agents.session.clear")).toEqual([]);
    expect(port.calls.filter(({ name }) => name === "agents.session.submit")).toEqual([{ name: "agents.session.submit", params: { tab: "t", text: "hello" } }]);
  });
});
