// @vitest-environment jsdom
// The status line and the input of a GUI tab (docs/spec/gui.md#status-line, docs/spec/gui.md#input): the program state with the elapsed
// time, the context meter, the queue chips and the input through the input queue, on the answers of the agents exposure for the recorded
// session.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { REPLAY, after, type Look } from "./replay";

const working = { state: "working", pid: 1, app: "claude-code" };
const blocked = { state: "blocked", pid: 1, app: "claude-code" };

function open(look: Look, now = () => Date.parse("2026-12-04T07:53:19.457Z")) {
  const { root, port, page, binder } = openLook(look, { now });
  const input = root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!;
  const type = (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  };
  const chips = () => [...root.querySelectorAll<HTMLElement>('[data-expose="agent-gui.queue.chip"]')].map((chip) => [chip.dataset.state, chip.firstChild?.textContent]);
  const submits = () => port.calls.filter((call) => call.name === "agents.session.submit").map((call) => call.params);
  return { root, port, page, binder, input, type, chips, submits };
}

describe("status line", () => {
  it("shows the working state with the elapsed time of the turn, the context meter, the mode and the model", async () => {
    const look = structuredClone(after("Use the Bash tool"));
    look.meta!.turn = { start: "2026-12-04T07:53:07.457Z", prompt: "p" };
    const { root, port } = open(look);
    port.emit("core.grid", gridWith(working));
    await settle();
    const line = root.querySelector('[data-expose="agent-gui.status-line"]')!;
    expect(line.querySelector(".state")?.textContent).toBe("작업 중 · 12초");
    expect(line.querySelector(".context")?.textContent).toBe("45.9k · 23%");
    expect(line.querySelector(".context")?.getAttribute("title")).toBe("45,875 / 200,000 토큰 (창 크기를 알리지 않아 200k 기준)");
    expect(line.querySelector(".mode")?.textContent).toBe("자동 모드");
    expect(line.querySelector(".model")?.textContent).toBe("claude-haiku-5-5");
  });

  it("measures the context against the window that the meta values name, and shows the running background tasks", async () => {
    const look = structuredClone(after("Use the Bash tool"));
    look.meta!.context = { tokens: 50000, window: 1000000 };
    look.meta!.tasks = [{ id: "b", kind: "bash", description: null, state: "running", start: null, end: null }];
    const { root, port } = open(look);
    port.emit("core.grid", gridWith());
    await settle();
    expect(root.querySelector(".status-line .context")?.textContent).toBe("50.0k · 5%");
    expect(root.querySelector(".status-line .tasks")?.textContent).toBe("백그라운드 1");
    expect(root.querySelector(".status-line .state")?.textContent).toBe("대기");
  });
});

describe("input", () => {
  it("sends the typed line with agents.session.submit and empties the input, and the line leaves the queue at its prompt", async () => {
    const next = REPLAY.turns[1];
    const { port, input, type, chips, submits, page } = open(after("Use the Bash tool"));
    port.emit("core.grid", gridWith());
    port.emit("agents.session.list", [{ tab: "t", state: "idle" }]);
    await settle();
    type(next.text);
    await settle();
    expect(submits()).toEqual([{ tab: "t", text: next.text }]);
    expect(input.value).toBe("");
    expect(chips()).toEqual([["injecting", `${next.text.slice(0, 39)}… · 입력 중`]]);
    expect(page.status().queue).toEqual([{ text: next.text, state: "injecting", reason: null }]);
    port.show(next.after);
    port.emit("agents.session.list", [{ tab: "t", state: "idle", last: "later" }]);
    await settle();
    expect(chips()).toEqual([]);
    expect(page.status().queue).toEqual([]);
  });

  it("holds a line while the program waits for the person and submits it when the wait ends", async () => {
    const { port, type, chips, submits, root } = open(after("Use the Bash tool"));
    port.emit("core.grid", gridWith(blocked));
    await settle();
    type("go on");
    await settle();
    expect(submits()).toEqual([]);
    expect(chips()).toEqual([["held", "go on · 응답 대기 중 보류"]]);
    expect(root.querySelector('[data-expose="agent-gui.queue.remove"]')).not.toBeNull();
    port.emit("core.grid", gridWith());
    await settle();
    expect(submits()).toEqual([{ tab: "t", text: "go on" }]);
  });

  it("removes a held line with its remove button", async () => {
    const { port, type, chips, root } = open(after("Use the Bash tool"));
    port.emit("core.grid", gridWith(blocked));
    await settle();
    type("first");
    type("second");
    await settle();
    root.querySelectorAll<HTMLButtonElement>('[data-expose="agent-gui.queue.remove"]')[1].click();
    await settle();
    expect(chips()).toEqual([["held", "first · 응답 대기 중 보류"]]);
  });

  it("marks a line taken when the agent queues it, and shows a prompt that the agent queued from the terminal tab", async () => {
    const look = structuredClone(after("Use the Bash tool"));
    const { port, type, chips } = open(look);
    port.emit("core.grid", gridWith(working));
    await settle();
    type("later please");
    await settle();
    look.meta!.queue = ["later please", "typed in the terminal"];
    port.show(look);
    port.emit("agents.session.list", [{ tab: "t", state: "working", last: "1" }]);
    await settle();
    expect(chips()).toEqual([["awaiting", "later please · 대기열"], ["agent", "typed in the terminal · 에이전트 대기열"]]);
  });

  it("joins the lines of a text into one line, keeps Shift+Enter in the input and keeps the draft at a send from elsewhere", async () => {
    const { port, input, submits, page } = open(after("Use the Bash tool"));
    port.emit("core.grid", gridWith());
    await settle();
    input.value = "draft";
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true }));
    await page.commands["agent-gui.send"]({ text: "one\ntwo" });
    await settle();
    expect(submits()).toEqual([{ tab: "t", text: "one two" }]);
    expect(input.value).toBe("draft");
  });

  it("shows a refused submit on the chip and stops the line after the second refusal", async () => {
    const { port, type, chips } = open(after("Use the Bash tool"));
    port.answer("agents.session.submit", () => { throw new Error("tab t shows no owned session, so the plugin cannot write to it; write in the tab"); });
    port.emit("core.grid", gridWith());
    await settle();
    type("hello");
    await settle();
    expect(chips()).toEqual([["stuck", "hello · 멈춤: this tab shows no owned session, so the plugin cannot write to it; write in the tab"]]);
  });

  it("leaves no control without a command or an element name", async () => {
    const { port, type, binder, root } = open(after("Use the Bash tool"));
    port.emit("core.grid", gridWith(blocked));
    await settle();
    type("held line");
    await settle();
    expect(binder.audit(root)).toEqual([]);
  });

  it("takes a line after which the agent ended, such as /exit, as taken, and shows no stuck chip for it", async () => {
    const { port, type, chips, page } = open(after("Use the Bash tool"));
    port.emit("core.grid", gridWith());
    await settle();
    type("/exit");
    await settle();
    expect(chips()).toEqual([["injecting", "/exit · 입력 중"]]);
    // claude exits to the shell of the tab: the line ended the agent, so the agent took it.
    port.emit("core.grid", gridWith({ state: "idle", pid: 2, app: null }));
    await settle();
    expect(chips()).toEqual([]);
    expect(page.status().queue).toEqual([]);
    port.emit("core.grid", gridWith({ state: "idle", pid: 3, app: null }));
    await settle();
    expect(chips()).toEqual([]);
  });

  it("shows a line typed during a turn as injecting until the agent takes it, however long the turn runs", async () => {
    const look = structuredClone(after("Use the Bash tool"));
    const { port, type, chips } = open(look);
    port.emit("core.grid", gridWith(working));
    await settle();
    type("while working");
    await settle();
    (look.meta as any).input = { text: "while working" };
    port.show(look);
    port.emit("agents.session.list", [{ tab: "t", state: "working", input: { text: "while working" } }]);
    await new Promise((resolve) => setTimeout(resolve, 5200));
    expect(chips()).toEqual([["injecting", "while working · 입력 중"]]);
    look.meta!.queue = ["while working"];
    (look.meta as any).input = { text: "" };
    port.show(look);
    port.emit("agents.session.list", [{ tab: "t", state: "working", input: { text: "" }, last: "1" }]);
    await settle();
    expect(chips()).toEqual([["awaiting", "while working · 대기열"]]);
  }, 10000);

  it("stops a line as stuck when the turn ends and the input line of the terminal still holds it", async () => {
    const look = structuredClone(after("Use the Bash tool"));
    const { port, type, chips } = open(look);
    port.emit("core.grid", gridWith(working));
    await settle();
    type("not taken");
    await settle();
    (look.meta as any).input = { text: "not taken" };
    port.show(look);
    port.emit("agents.session.list", [{ tab: "t", state: "working", input: { text: "not taken" } }]);
    await settle();
    expect(chips()).toEqual([["injecting", "not taken · 입력 중"]]);
    port.emit("core.grid", gridWith());
    await settle();
    expect(chips()).toEqual([["stuck", "not taken · 멈춤: 에이전트가 받지 않았다"]]);
  });
});
