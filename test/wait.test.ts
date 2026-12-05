// @vitest-environment jsdom
// The card of a wait (docs/spec/gui.md#wait), on the mock of the exposure boundary. The waiting call is a call of the recorded session in
// the state that the agents plugin gives it while the program waits, and the choices of agents.session.choices are the options that the
// recorded question names, so the card draws what the session asked.
import { describe, expect, it } from "vitest";
import type { Tool } from "../src/session";
import { gridWith, settle } from "./mock-port";
import { open } from "./open-page";
import { after, type Look } from "./replay";

const BLOCKED = { state: "blocked", pid: 1, app: "claude-code" };

/** The look after the turn with the call of the name in the state waiting. */
function waiting(text: string, name: string): { look: Look; tool: Tool } {
  const look = structuredClone(after(text));
  const tool = Object.values(look.page!.tools).find((entry) => entry.name === name)!;
  tool.state = "waiting";
  tool.end = null;
  tool.result = null;
  return { look, tool };
}

async function start(look: Look) {
  const opened = open();
  opened.port.show(look);
  opened.port.emit("core.grid", gridWith(BLOCKED));
  await settle();
  await settle();
  return opened;
}

const card = (root: HTMLElement) => root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]')!;

describe("wait card", () => {
  it("shows the question and answers it with the choice of agents.session.choices", async () => {
    const { look, tool } = waiting("Use the AskUserQuestion", "AskUserQuestion");
    const options = (tool.input!.questions as any[])[0].options.map((option: any, index: number) => ({ index, text: option.label, current: index === 0 }));
    const { port, root, page } = (() => {
      const opened = open();
      opened.port.answer("agents.session.choices", () => options);
      opened.port.answer("agents.session.answer", () => null);
      return opened;
    })();
    port.show(look);
    port.emit("core.grid", gridWith(BLOCKED));
    await settle();
    await settle();
    expect(card(root).hidden).toBe(false);
    expect(card(root).dataset.kind).toBe("question");
    expect(page.status().wait).toBe("question");
    const choices = [...root.querySelectorAll<HTMLButtonElement>('[data-expose="agent-gui.wait.choice"]')];
    expect(choices.map((button) => (button as HTMLElement).title)).toEqual(options.map((option: any) => option.text));
    expect(choices[0].dataset.command).toBe("agent-gui.answer");
    choices[1].click();
    await settle();
    expect(port.calls.find((call) => call.name === "agents.session.answer")).toEqual({ name: "agents.session.answer", params: { tab: "t", index: 1, text: options[1].text } });
    expect(port.calls.filter((call) => call.name === "agents.session.choices")).toHaveLength(2);
  });

  it("shows a permission request of a waiting call by the kind of its request", async () => {
    const { look } = waiting("Use the Bash tool", "Bash");
    const { root } = await (async () => {
      const opened = open();
      opened.port.answer("agents.session.choices", () => [{ index: 0, text: "Yes", current: true }, { index: 1, text: "No", current: false }]);
      opened.port.show(look);
      opened.port.emit("core.grid", gridWith(BLOCKED));
      await settle();
      await settle();
      return opened;
    })();
    expect(card(root).dataset.kind).toBe("permission");
    expect(card(root).querySelector(".wait-title")?.textContent).toBe("권한 요청");
    expect(card(root).querySelector(".request")?.textContent).toBe("셸 명령");
  });

  it("sends a wait without a waiting call and without choices to the terminal tab in one press", async () => {
    const opened = open();
    opened.port.answer("agents.session.choices", () => []);
    opened.port.show(after("Say ok."));
    opened.port.emit("core.grid", gridWith(BLOCKED));
    await settle();
    await settle();
    const { root, port } = opened;
    expect(card(root).dataset.kind).toBe("other");
    expect(port.calls.filter((call) => call.name === "agents.session.choices")).toEqual([{ name: "agents.session.choices", params: { tab: "t" } }]);
    expect(root.querySelectorAll('[data-expose="agent-gui.wait.choice"]')).toHaveLength(0);
    expect(card(root).querySelector(".note")).toBeNull();
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.wait.terminal"]')!.click();
    await settle();
    expect(port.calls.at(-1)).toEqual({ name: "core.tab.overlay", params: { tab: "t", overlay: "agent-gui.gui", shown: false } });
  });

  it("reads the choices of a wait without a waiting call and answers with them", async () => {
    const opened = open();
    const choices = [{ index: 0, text: "Yes", current: true }, { index: 1, text: "No, and tell the agent what to do differently", current: false }];
    opened.port.answer("agents.session.choices", () => choices);
    opened.port.answer("agents.session.answer", () => null);
    opened.port.show(after("Say ok."));
    opened.port.emit("core.grid", gridWith(BLOCKED));
    await settle();
    await settle();
    expect(card(opened.root).dataset.kind).toBe("other");
    expect(opened.page.status().wait).toBe("other");
    const buttons = [...opened.root.querySelectorAll<HTMLButtonElement>('[data-expose="agent-gui.wait.choice"]')];
    expect(buttons.map((button) => (button as HTMLElement).title)).toEqual(choices.map((choice) => choice.text));
    expect(card(opened.root).querySelector(".wait-title")?.textContent).toBe("응답 필요");
    buttons[0].click();
    await settle();
    expect(opened.port.calls.find((call) => call.name === "agents.session.answer")?.params).toEqual({ tab: "t", index: 0, text: "Yes" });
    // A wait that the GUI answers has no button to the terminal tab.
    expect(opened.root.querySelector('[data-expose="agent-gui.wait.terminal"]')).toBeNull();
  });

  it("states a refused read of the choices and keeps the button to the terminal tab", async () => {
    const { look } = waiting("Use the AskUserQuestion", "AskUserQuestion");
    const opened = open();
    opened.port.answer("agents.session.choices", () => { throw new Error("tab t shows no owned session, so the plugin cannot write to it; write in the tab"); });
    opened.port.show(look);
    opened.port.emit("core.grid", gridWith(BLOCKED));
    await settle();
    await settle();
    expect(card(opened.root).querySelector(".note")?.textContent).toBe("선택지를 읽지 못했다: this tab shows no owned session, so the plugin cannot write to it; write in the tab");
    expect(opened.root.querySelector('[data-expose="agent-gui.wait.terminal"]')).not.toBeNull();
  });

  it("hides the card while the program does not wait", async () => {
    const opened = open();
    opened.port.emit("core.grid", gridWith());
    await settle();
    expect(card(opened.root)).toBeNull();
  });
});
