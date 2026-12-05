// @vitest-environment jsdom
// The page of the GUI (docs/spec/gui.md#following): the header, the status agent-gui.view and the statuses that the page watches, on the
// mock of the exposure boundary.
import { describe, expect, it } from "vitest";
import manifest from "../plugin.json";
import { gridWith, settle } from "./mock-port";
import { open } from "./open-page";
import { after } from "./replay";

const declared = new Set(manifest.exposes.commands.map((command) => command.name));

describe("GUI page", () => {
  it("watches core.grid and agents.session.list", async () => {
    const { port } = open();
    await settle();
    expect(port.watched().sort()).toEqual(["agents.session.list", "core.grid"]);
  });

  it("names the session and the program state in its header and reports them in agent-gui.view", async () => {
    const { port, page } = open();
    const values: unknown[] = [];
    page.subscribe((value) => values.push(value));
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    expect(document.querySelector(".head .title")?.textContent).toBe("Notes.txt file operations");
    expect(document.querySelector(".head .state")?.textContent).toBe("작업 중");
    expect(page.status()).toEqual({
      tab: "t", paired: true, session: after("Use the Bash tool").page!.session, title: "Notes.txt file operations", program: "working",
      from: 0, total: 14, queue: [], wait: null, panel: true, error: null,
    });
    expect(values.at(-1)).toEqual(page.status());
  });

  it("draws no button of its own that core draws: the toggle of the GUI stands in the head of the card", async () => {
    const { port, root } = open();
    port.emit("core.grid", gridWith());
    await settle();
    expect(root.querySelector('[data-expose="agent-gui.tui"]')).toBeNull();
    expect([...root.querySelectorAll(".head button")].map((button) => button.textContent)).toEqual(["패널"]);
  });

  it("shows that the window no longer holds the terminal tab", async () => {
    const { port } = open();
    port.emit("core.grid", { cards: [] });
    await settle();
    expect(document.querySelector(".head .state")?.textContent).toBe("터미널 탭 없음");
  });

  it("leaves no control without a command or an element name", async () => {
    const { port, binder } = open();
    port.emit("core.grid", gridWith());
    await settle();
    expect(binder.audit(document.body)).toEqual([]);
  });

  it("leaves no hidden line of the page shown while the agent runs", async () => {
    const { port, root } = open();
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    const shown = (selector: string) => {
      const element = root.querySelector<HTMLElement>(selector);
      return element !== null && getComputedStyle(element).display !== "none";
    };
    expect(shown('[data-expose="agent-gui.ended"]')).toBe(false);
    expect(shown(".read-error")).toBe(false);
    expect(shown('[data-expose="agent-gui.ended.resume"]')).toBe(false);
    expect(shown('[data-expose="agent-gui.wait"]')).toBe(false);
    for (const element of root.querySelectorAll<HTMLElement>("[hidden]")) expect(getComputedStyle(element).display).toBe("none");
    port.emit("core.grid", gridWith({ state: "idle", pid: 2, app: "zsh" }));
    await settle();
    expect(shown('[data-expose="agent-gui.ended"]')).toBe(true);
  });

  it("serves the commands that plugin.json declares", () => {
    const { page } = open();
    expect(Object.keys(page.commands).sort()).toEqual([...declared].sort());
  });
});
