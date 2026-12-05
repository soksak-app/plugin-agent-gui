// @vitest-environment jsdom
// The conversation follows its end (docs/spec/gui.md#conversation) on the mock of the exposure boundary: the recorded turns arrive in their
// order while the room of the conversation changes, the person scrolls up and the agent of the tab resumes the session there. jsdom lays
// out nothing, so the test gives the conversation a height of 100 points for each row and a view whose height it changes.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { open } from "./open-page";
import { after } from "./replay";

const ENDED = { state: "idle", pid: 2, app: null };

function layout(conversation: HTMLElement) {
  const box = { client: 300, top: 0 };
  // The rows stand in the column of the conversation.
  const height = () => (conversation.firstElementChild?.children.length ?? 0) * 100;
  const max = () => Math.max(0, height() - box.client);
  Object.defineProperty(conversation, "scrollHeight", { get: height, configurable: true });
  Object.defineProperty(conversation, "clientHeight", { get: () => box.client, configurable: true });
  Object.defineProperty(conversation, "scrollTop", { get: () => Math.min(box.top, max()), set: (value: number) => { box.top = Math.max(0, Math.min(value, max())); }, configurable: true });
  return { box, max };
}

const row = (text: string, tab = "t") => [{ ...after(text).row, tab }];

describe("end of the conversation", () => {
  it("keeps the end in view while the answers arrive and the room of the conversation shrinks", async () => {
    const { port, root } = open();
    const conversation = root.querySelector<HTMLElement>('[data-expose="agent-gui.conversation"]')!;
    const { box, max } = layout(conversation);
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    expect(max()).toBeGreaterThan(0);
    expect(conversation.scrollTop).toBe(max());

    // The card of a wait or a chip takes room under the conversation, which moves no scroll place and sends no scroll event.
    box.client = 200;
    port.show(after("Run `sleep 8"));
    port.emit("agents.session.list", row("Run `sleep 8"));
    await settle();
    expect(conversation.scrollTop).toBe(max());
  });

  it("stays where the person scrolled, and follows the end again after a resume in the tab", async () => {
    const { port, root, page } = open();
    port.answer("agents.session.resume", ({ tab }) => ({ card: "card", tab }));
    const conversation = root.querySelector<HTMLElement>('[data-expose="agent-gui.conversation"]')!;
    const { max } = layout(conversation);
    port.emit("core.grid", gridWith({ state: "working", pid: 1, app: "claude-code" }));
    await settle();
    conversation.scrollTop = 0;
    conversation.dispatchEvent(new Event("scroll"));
    port.show(after("Run `sleep 8"));
    port.emit("agents.session.list", row("Run `sleep 8"));
    await settle();
    expect(conversation.scrollTop).toBe(0);

    port.emit("core.grid", gridWith(ENDED));
    await settle();
    await page.commands["agent-gui.resume"]({});
    port.show(after("Say hello"));
    port.emit("core.grid", gridWith({ state: "working", pid: 3, app: "claude-code" }));
    await settle();
    port.show(after("Say bye"));
    port.emit("agents.session.list", row("Say bye"));
    await settle();
    expect(page.status()).toMatchObject({ tab: "t", total: 14 });
    expect(max()).toBeGreaterThan(0);
    expect(conversation.scrollTop).toBe(max());
  });
});
