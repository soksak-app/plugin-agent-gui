// @vitest-environment jsdom
// The warnings of a warning count of Codex (docs/spec/gui.md#warnings), read on the request of the person through agents.session.warnings
// of the agents plugin, on the recorded answers of the agents exposure for Codex started with the model gpt-4.1. The reply is the one that
// the agents plugin read from the recorded warnings panel of that Codex, and the refusals are its texts.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { CODEX_ERROR } from "./replay";

const READ = {
  tab: "t",
  warnings: [
    { index: 1, category: "Startup", text: "Configured service tier `priority` is not advertised as supported for model `gpt-4.1` and will be omitted from requests." },
    { index: 2, category: "Warning", text: "Your ChatGPT model list doesn't include `gpt-4.1`. Check the spelling or use /model to choose another model." },
  ],
};

async function codex(state = "idle") {
  const look = CODEX_ERROR.turns[0].after!;
  const opened = openLook(look);
  opened.port.emit("core.grid", gridWith({ state, pid: 1, app: "codex" }));
  await settle();
  const count = look.page!.items.findIndex((item) => item.kind === "system" && item.subtype === "warning" && typeof item.data?.count === "number");
  expect(count).toBeGreaterThanOrEqual(0);
  return { ...opened, count };
}

describe("warnings of a warning count", () => {
  it("reads the warnings of the count with agents.session.warnings and folds them again", async () => {
    const { page, port, count } = await codex();
    port.answer("agents.session.warnings", () => READ);
    expect(await page.commands["agent-gui.warnings"]({ index: count })).toEqual({ phase: "open", warnings: READ.warnings.map(({ category, text }) => ({ category, text })) });
    expect(port.calls.filter((call) => call.name === "agents.session.warnings")).toEqual([{ name: "agents.session.warnings", params: { tab: "t" } }]);
    expect(await page.commands["agent-gui.warnings"]({ index: count, open: false })).toEqual({ phase: "idle" });
  });

  it("states a refusal for the person, without the identifier of the tab", async () => {
    const { page, port, count } = await codex("working");
    const cases: Array<[string, string]> = [
      ["the codex of tab tab-74sfpj works; read its warnings when it is idle", "에이전트가 작업 중이다. 끝나면 다시 시도한다."],
      ["the codex of tab tab-74sfpj waits for an answer; read its warnings after the answer", "에이전트가 답을 기다린다. 답한 뒤 다시 시도한다."],
      ["the screen of tab tab-74sfpj shows no input line of codex", "화면에 입력 줄이 없다. 입력 줄이 보이면 다시 시도한다."],
      ["the codex of tab tab-74sfpj drew no warnings panel for F2; it shows no warning", "보일 경고가 없다."],
      ["the codex of tab tab-74sfpj drew no warnings panel for F2, and its screen changed; look at the tab", "화면이 바뀌었다. 다시 시도한다."],
    ];
    for (const [refusal, line] of cases) {
      port.answer("agents.session.warnings", () => { throw new Error(refusal); });
      expect(await page.commands["agent-gui.warnings"]({ index: count })).toEqual({ phase: "failed", reason: line });
    }
  });

  it("refuses an item that is no warning count", async () => {
    const { page } = await codex();
    await expect(page.commands["agent-gui.warnings"]({ index: 0 })).rejects.toThrow("item 0 is no warning count");
  });

  it("draws the button of the count, the warnings that it reads, the fold and a refusal with 다시 시도", async () => {
    const { root, port } = await codex();
    const row = () => root.querySelector<HTMLElement>('[data-kind="warning"][data-phase]')!;
    const button = () => row().querySelector<HTMLButtonElement>('[data-expose="agent-gui.warnings"]')!;
    expect(button().textContent).toBe("경고 보기");
    port.answer("agents.session.warnings", () => READ);
    button().click();
    await settle();
    expect(row().dataset.phase).toBe("open");
    expect([...row().querySelectorAll(".warnings .warning")].map((entry) => [entry.querySelector(".category")!.textContent, entry.querySelector(".text")!.textContent])).toEqual(READ.warnings.map(({ category, text }) => [category, text]));
    expect(button().textContent).toBe("접기");
    button().click();
    await settle();
    expect(row().dataset.phase).toBe("idle");
    port.answer("agents.session.warnings", () => { throw new Error("the codex of tab tab-74sfpj works; read its warnings when it is idle"); });
    button().click();
    await settle();
    expect(row().dataset.phase).toBe("failed");
    expect(row().querySelector(".text")!.textContent).toBe("읽지 못했다: 에이전트가 작업 중이다. 끝나면 다시 시도한다.");
    expect(button().textContent).toBe("다시 시도");
    expect(root.textContent).not.toContain("tab-74sfpj");
  });
});
