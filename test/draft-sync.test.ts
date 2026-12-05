// @vitest-environment jsdom
// The draft shared with the input line of the terminal (docs/spec/gui.md#input): the meta values and the rows of agents.session.list give
// the input line `input {text}` (agents A154), which the composer shows while the person is not typing in it, and an edit of the composer
// replaces the input line through agents.session.draft with the text that the GUI last saw as expect. The screen reads line breaks as
// spaces, so a draft of several lines is never replaced by its flattened form. Refusals are lines for the person.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { after, type Look } from "./replay";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const waits = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures", "waits-agents.json"), "utf8")).waits;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function withInput(text: string | null): Look {
  const look = structuredClone(after("Use the Bash tool"));
  (look.meta as any).input = text === null ? null : { text };
  return look;
}

async function opened(text: string | null) {
  const o = openLook(withInput(text));
  o.port.emit("core.grid", gridWith());
  await o.page.ready;
  await settle();
  const input = o.root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!;
  const type = (value: string) => {
    input.focus();
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const drafts = () => o.port.calls.filter((call) => call.name === "agents.session.draft").map((call) => call.params);
  return { ...o, input, type, drafts };
}

describe("draft of the input line", () => {
  it("shows the text that the person types in the terminal while the person does not type in the GUI", async () => {
    const { input, port } = await opened("typed in the terminal");
    expect(input.value).toBe("typed in the terminal");
    port.show(withInput("typed in the terminal, then more"));
    port.emit("agents.session.list", [{ tab: "t", input: { text: "typed in the terminal, then more" } }]);
    await settle();
    expect(input.value).toBe("typed in the terminal, then more");
  });

  it("replaces the input line with the draft of the GUI after the person stops typing, with the text that it last saw as expect", async () => {
    const { port, type, drafts } = await opened("");
    port.answer("agents.session.draft", ({ tab, text }) => ({ tab, text }));
    type("first");
    type("first draft");
    expect(drafts()).toEqual([]);
    await wait(450);
    expect(drafts()).toEqual([{ tab: "t", text: "first draft", expect: { text: "" } }]);
    type("first draft, longer");
    await wait(450);
    expect(drafts().at(-1)).toEqual({ tab: "t", text: "first draft, longer", expect: { text: "first draft" } });
  });

  it("keeps a draft of several lines when the terminal reads it with spaces", async () => {
    const { port, type, input } = await opened("");
    port.answer("agents.session.draft", ({ tab, text }) => ({ tab, text: text.replace(/\s+/gu, " ") }));
    type("one\ntwo");
    await wait(450);
    input.blur();
    port.show(withInput("one two"));
    port.emit("agents.session.list", [{ tab: "t", input: { text: "one two" } }]);
    await settle();
    expect(input.value).toBe("one\ntwo");
  });

  it("states a refused draft for the person and names no tab", async () => {
    const { port, type, root } = await opened("");
    const cases: Array<[string, string]> = [
      ["tab tab-sblvog shows a question; answer it before the draft", "질문에 먼저 답해야 초안을 터미널에 넣는다."],
      ["the input line of tab tab-sblvog changed: it reads \"other\"", "터미널의 입력 줄이 바뀌었다: other"],
      ["the input line of tab tab-sblvog reads \"\", not the draft", "터미널이 초안을 받지 않았다."],
      ["the input line of tab tab-sblvog still reads \"x\"; codex works, and Ctrl+C would stop its turn", "codex 가 일하는 동안에는 입력 줄을 바꾸지 않는다."],
    ];
    for (const [refusal, line] of cases) {
      port.answer("agents.session.draft", () => { throw new Error(refusal); });
      type(`draft ${line.length}`);
      await wait(450);
      expect(root.querySelector('[data-part="draft-note"]')?.textContent).toBe(line);
    }
    expect(root.textContent).not.toContain("tab-sblvog");
  });

  it("clears the input line that holds the draft before it submits the draft", async () => {
    const { port, type, root } = await opened("");
    port.answer("agents.session.draft", ({ tab, text }) => ({ tab, text }));
    port.answer("agents.session.clear", () => null);
    type("send me");
    await wait(450);
    port.show(withInput("send me"));
    port.emit("agents.session.list", [{ tab: "t", input: { text: "send me" } }]);
    await settle();
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.send"]')!.click();
    await settle();
    const names = port.calls.map((call) => call.name).filter((name) => name === "agents.session.clear" || name === "agents.session.submit");
    expect(names).toEqual(["agents.session.clear", "agents.session.submit"]);
  });

  it("takes a command line such as /mcp, which becomes no prompt, once the input line is empty after its submit", async () => {
    const { port, type, root } = await opened("");
    port.answer("agents.session.draft", ({ tab, text }) => ({ tab, text }));
    type("/mcp");
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.send"]')!.click();
    await settle();
    expect(root.querySelectorAll('[data-expose="agent-gui.queue.chip"]').length).toBe(1);
    port.show(withInput(null));
    port.emit("agents.session.list", [{ tab: "t", input: null, last: "menu" }]);
    await settle();
    port.show(withInput(""));
    port.emit("agents.session.list", [{ tab: "t", input: { text: "" }, last: "menu" }]);
    await settle();
    expect(root.querySelectorAll('[data-expose="agent-gui.queue.chip"]').length).toBe(0);
  });

  it("takes a command line such as /mcp once the box that it opens stands in place of the input line, and holds the next line under it", async () => {
    const { port, type, root } = await opened("");
    port.answer("agents.session.draft", ({ tab, text }) => ({ tab, text }));
    type("/mcp");
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.send"]')!.click();
    await settle();
    const menu = withInput(null);
    menu.meta!.wait = waits["claude-mcp-menu-signin"];
    port.show(menu);
    port.emit("agents.session.list", [{ tab: "t", input: null, last: "menu" }]);
    await settle();
    await settle();
    const chips = () => [...root.querySelectorAll('[data-expose="agent-gui.queue.chip"]')].map((chip) => chip.textContent);
    expect(chips()).toEqual([]);
    const submits = port.calls.filter((call) => call.name === "agents.session.submit").length;
    type("next");
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.send"]')!.click();
    await settle();
    expect(port.calls.filter((call) => call.name === "agents.session.submit").length).toBe(submits);
  });
});
