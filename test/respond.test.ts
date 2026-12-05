// @vitest-environment jsdom
// The answers of a wait (docs/spec/gui.md#wait) through agents.session.respond of the agents plugin, with the question that the GUI showed,
// so a question that changed is refused, and the refusals of the agents plugin as lines for the person. The look is the recorded wait of
// the permission of `touch probe-file.txt` (test/fixtures/refusal-claude.json); its meta value wait holds what the agents plugin reads from
// the screen of that wait, the title, the question, the choices and the actions of its keys row as the recorded screen shows them.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { REFUSAL, type Look } from "./replay";

const CHOICES = ["1. Yes", "2. Yes, and always allow access to {project-path} from this project", "3. Yes, and switch to auto mode · auto mode handles these prompts for you", "4. No"]
  .map((text, index) => ({ index, text, current: index === 0, amend: index === 0 || index === 3 }));

function screenWait(): Look {
  const look = structuredClone(REFUSAL.turns[1].blocked![0].look);
  look.meta!.wait = {
    ...look.meta!.wait!,
    title: "Bash command", question: "Do you want to proceed?", lines: ["Bash command", "touch probe-file.txt", "Do you want to proceed?", ...CHOICES.map((choice) => choice.text), "Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt"],
    choices: CHOICES, input: { kind: "choice" },
    actions: [{ action: "choose", key: "enter", label: "" }, { action: "cancel", key: "esc", label: "Esc to cancel" }, { action: "amend", key: "tab", label: "Tab to amend" }, { action: "key", key: "ctrl+x r", label: "ctrl+x r to report unwanted prompt" }],
  };
  return look;
}

async function waiting(look: Look) {
  const opened = openLook(look);
  opened.port.answer("agents.session.choices", () => CHOICES);
  opened.port.emit("core.grid", gridWith(REFUSAL.turns[1].blocked![0].program));
  await settle();
  await settle();
  return opened;
}

const EXPECT = { title: "Bash command", question: "Do you want to proceed?" };

describe("respond", () => {
  it("answers a choice with agents.session.respond and the question that the GUI showed", async () => {
    const { page, port } = await waiting(screenWait());
    port.answer("agents.session.respond", (params) => ({ tab: "t", action: params.action, done: true, screen: { title: null, question: null } }));
    await page.commands["agent-gui.answer"]({ index: 3, text: "4. No" });
    expect(port.calls.find((call) => call.name === "agents.session.respond")?.params).toEqual({ tab: "t", action: "choose", index: 3, text: "4. No", expect: EXPECT });
    expect(port.calls.some((call) => call.name === "agents.session.answer")).toBe(false);
  });

  it("sends an amended answer, a text and a key of the keys row with agent-gui.respond", async () => {
    const { page, port } = await waiting(screenWait());
    port.answer("agents.session.respond", (params) => ({ tab: "t", action: params.action, done: true, screen: { title: null, question: null } }));
    await page.commands["agent-gui.respond"]({ action: "amend", index: 3, text: "use a temp folder" });
    await page.commands["agent-gui.respond"]({ action: "cancel" });
    await page.commands["agent-gui.respond"]({ action: "key", key: "ctrl+x r" });
    expect(port.calls.filter((call) => call.name === "agents.session.respond").map((call) => call.params)).toEqual([
      { tab: "t", action: "amend", index: 3, text: "use a temp folder", expect: EXPECT },
      { tab: "t", action: "cancel", expect: EXPECT },
      { tab: "t", action: "key", key: "ctrl+x r", expect: EXPECT },
    ]);
  });

  it("reads the session again when the question changed before the answer, and says so", async () => {
    const { page, port, root } = await waiting(screenWait());
    port.answer("agents.session.respond", () => { throw new Error("the question of tab tab-v3thjp changed before the answer; read it again"); });
    port.calls.length = 0;
    await expect(page.commands["agent-gui.answer"]({ index: 0, text: "1. Yes" })).rejects.toThrow("changed before the answer");
    await settle();
    expect(port.calls.some((call) => call.name === "agents.session.read")).toBe(true);
    const note = root.querySelector('[data-expose="agent-gui.wait"] .note')!.textContent;
    expect(note).toBe("질문이 바뀌었다. 새 질문을 다시 읽었다.");
    expect(root.textContent).not.toContain("tab-v3thjp");
  });

  it("states each refusal of the agents plugin as a line for the person", async () => {
    const { page, port, root } = await waiting(screenWait());
    const cases: Array<[string, string]> = [
      ["tab tab-v3thjp shows no question to answer", "화면에 답할 질문이 없다."],
      ["tab tab-v3thjp has no choice 7", "그 선택지가 화면에 없다. 선택지를 다시 읽었다."],
      ["choice 2 of tab tab-v3thjp reads \"2. Yes\", not \"2. No\"", "그 선택지가 화면에 없다. 선택지를 다시 읽었다."],
      ["the question of tab tab-v3thjp offers no cancel", "화면이 그 동작을 받지 않는다."],
      ["choice 0 of tab tab-v3thjp takes no text", "그 선택지는 글을 받지 않는다."],
      ["the text field of tab tab-v3thjp reads \"x\", not the text", "입력란의 글이 보낸 글과 다르다."],
      ["the question of tab tab-v3thjp is still shown after choose", "답한 뒤에도 질문이 그대로다."],
    ];
    for (const [refusal, line] of cases) {
      port.answer("agents.session.respond", () => { throw new Error(refusal); });
      await expect(page.commands["agent-gui.respond"]({ action: "cancel" })).rejects.toThrow();
      await settle();
      expect(root.querySelector('[data-expose="agent-gui.wait"] .note')!.textContent).toBe(line);
    }
  });

  it("answers with agents.session.answer while the meta values read no question of the screen", async () => {
    const look = structuredClone(REFUSAL.turns[1].blocked![0].look);
    const { page, port } = await waiting(look);
    port.answer("agents.session.answer", () => null);
    await page.commands["agent-gui.answer"]({ index: 3, text: "4. No" });
    expect(port.calls.find((call) => call.name === "agents.session.answer")?.params).toEqual({ tab: "t", index: 3, text: "4. No" });
  });

  it("draws the field of an amend and a button for each other action of the keys row, which answer through agent-gui.respond", async () => {
    const { root, port } = await waiting(screenWait());
    port.answer("agents.session.respond", (params) => ({ tab: "t", action: params.action, done: true, screen: { title: null, question: null } }));
    const card = root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]')!;
    expect(card.querySelector(".wait-title")!.textContent).toBe("권한 요청");
    expect([...card.querySelectorAll<HTMLButtonElement>('[data-expose="agent-gui.wait.choice"]')].map((button) => [button.title, button.textContent])).toEqual(CHOICES.map((choice) => [choice.text, "선택"]));
    expect([...card.querySelectorAll('[data-expose="agent-gui.wait.action"]')].map((button) => button.textContent)).toEqual(["취소 (Esc)", "ctrl+x r to report unwanted prompt"]);
    const field = card.querySelector<HTMLInputElement>('[data-expose="agent-gui.wait.field"]')!;
    field.value = "use a temp folder";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    card.querySelector<HTMLButtonElement>('[data-expose="agent-gui.wait.action"]')!.click();
    await settle();
    expect(port.calls.filter((call) => call.name === "agents.session.respond").map((call) => call.params)).toEqual([
      { tab: "t", action: "amend", index: 0, text: "use a temp folder", expect: EXPECT },
      { tab: "t", action: "cancel", expect: EXPECT },
    ]);
  });

  it("wraps the text of each choice and never cuts it, whatever the width of the card", async () => {
    const { root } = await waiting(screenWait());
    const rows = [...root.querySelectorAll<HTMLElement>('[data-expose="agent-gui.wait"] [data-choice]')];
    expect(rows.map((row) => row.querySelector(".g-choice__text")?.textContent)).toEqual(CHOICES.map((choice) => choice.text));
    for (const row of rows) {
      const style = getComputedStyle(row.querySelector(".g-choice__text")!);
      expect(style.whiteSpace).not.toBe("nowrap");
      expect(style.textOverflow).not.toBe("ellipsis");
      expect(row.querySelector('[data-expose="agent-gui.wait.choice"]')!.textContent).toBe("선택");
    }
  });
});
