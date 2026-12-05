// @vitest-environment jsdom
// The overlay state of the GUI (docs/spec/gui.md#overlay-state) on the recorded answers of the agents exposure: the view reads it at its
// start with overlay.state.read and writes it with overlay.state.write after each change, so a reloaded view shows the draft, the queue, the
// panel and the folds again. core keeps it for the overlay surface as long as the tab lives (core docs/spec/plugins.md#overlay-state).
import { describe, expect, it } from "vitest";
import { buildRows } from "../src/rows";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { after } from "./replay";

const look = () => after("Use the Bash tool");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("overlay state", () => {
  it("shows the stored draft, queue, panel and folds again at the start", async () => {
    const page0 = look().page!;
    const key = `${buildRows(page0.items, page0.tools).find((row) => row.type === "thinking")!.key}:thinking`;
    const state = { draft: "half a line", queue: [{ text: "queued line", state: "held", reason: null }], panel: false, folds: [[key, false], ["panel:environment", true]], terminal: [] };
    const { root, port, page } = openLook(look(), { state });
    port.emit("core.grid", gridWith());
    await page.ready;
    await settle();
    expect(port.calls.find((call) => call.name === "overlay.state.read")).toEqual({ name: "overlay.state.read", params: null });
    expect(root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!.value).toBe("half a line");
    // A held line goes on to the agent, which waits for input.
    expect(page.status().queue.map((line) => line.text)).toEqual(["queued line"]);
    expect(port.calls.filter((call) => call.name === "agents.session.submit").map((call) => call.params)).toEqual([{ tab: "t", text: "queued line" }]);
    expect(page.status().panel).toBe(false);
    expect(root.querySelector<HTMLElement>(`[data-fold="${key}"]`)!.dataset.folded).toBe("false");
  });

  it("writes the fold, the panel and the draft as they change", async () => {
    const { root, port, page } = openLook(look());
    port.emit("core.grid", gridWith());
    await page.ready;
    await settle();
    const fold = root.querySelector<HTMLElement>(".row.thinking [data-fold]")!;
    expect(fold.dataset.folded).toBe("true");
    fold.querySelector<HTMLButtonElement>(".set-fold")!.click();
    await settle();
    expect(fold.dataset.folded).toBe("false");
    expect((port.stored() as any).folds).toEqual([[fold.dataset.fold, false]]);
    // A redraw keeps the fold that the person opened.
    port.emit("agents.session.list", [{ tab: "t", last: "again" }]);
    await settle();
    expect(root.querySelector<HTMLElement>(".row.thinking [data-fold]")!.dataset.folded).toBe("false");

    await page.commands["agent-gui.panel"]({ open: false });
    expect((port.stored() as any).panel).toBe(false);

    const input = root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!;
    input.value = "draft text";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(350);
    expect((port.stored() as any).draft).toBe("draft text");
    // A send of the text of the input empties the draft at once.
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.send"]')!.click();
    await settle();
    expect(input.value).toBe("");
    expect((port.stored() as any).draft).toBe("");
    expect((port.stored() as any).queue[0].text).toBe("draft text");
  });

  it("takes back a line that was typed when the view ended as stuck, for the person to judge", async () => {
    const state = { draft: "", queue: [{ text: "typed", state: "injecting", reason: null }, { text: "waiting", state: "awaiting", reason: null }], panel: null, folds: [], terminal: [] };
    const { port, page } = openLook(look(), { state });
    port.emit("core.grid", gridWith());
    await page.ready;
    expect(page.status().queue.map((line) => [line.text, line.state])).toEqual([["typed", "stuck"], ["waiting", "awaiting"]]);
  });

  it("marks no prompt of the history as typed in the terminal after a reload, also when the first read finds no item", async () => {
    const full = look().page!;
    const last = Date.parse([...full.items].reverse().find((item) => item.time !== "")!.time);
    // The view starts again after the prompts of the session were written.
    const { root, port, page } = openLook(look(), { now: () => last + 60000 });
    port.answer("agents.session.read", () => ({ ...full, total: 0, from: 0, next: 0, items: [], tools: {} }));
    port.emit("core.grid", gridWith());
    await page.ready;
    await settle();
    port.answer("agents.session.read", ({ from = 0, count = 300 }) => ({ ...full, from, next: Math.min(full.total, from + count), items: full.items.slice(from, from + count) }));
    port.emit("agents.session.list", [{ tab: "t", last: "read" }]);
    await settle();
    await settle();
    expect(page.status().total).toBe(full.total);
    expect(root.querySelectorAll('[data-source="terminal"]')).toHaveLength(0);
  });

  it("drops a state of an older format, whose marks of the terminal may be wrong, and writes the state anew without an error", async () => {
    const { root, port, page } = openLook(look());
    // core refuses a stored state of another format than the declaration names (core: Overlay state of the plugins specification).
    port.answer("overlay.state.read", () => { throw new Error("tab overlay overlay/t/agent-gui.gui state format 1 is not 2"); });
    port.emit("core.grid", gridWith());
    await page.ready;
    await settle();
    expect(page.status().error).toBeNull();
    expect(root.querySelector(".read-error")).toBeNull();
    expect(root.querySelectorAll('[data-source="terminal"]')).toHaveLength(0);
    await page.commands["agent-gui.panel"]({ open: false });
    expect((port.stored() as any).panel).toBe(false);
  });

  it("declares the overlay state of the format that records only marks after the start of the view", async () => {
    const manifest = (await import("../plugin.json")).default as any;
    expect(manifest.tabOverlays[0].state).toEqual({ format: 2, maxBytes: 65536 });
  });
});
