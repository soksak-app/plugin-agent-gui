// @vitest-environment jsdom
// The conversation of a GUI tab (docs/spec/gui.md#conversation), drawn from the answers of the agents exposure for the recorded session and,
// for the item kinds that the recording does not hold, from items in the form of the session model of the agents plugin.
import { describe, expect, it } from "vitest";
import { createConversation, OUTPUT_LINES } from "../src/conversation";
import type { SessionView } from "../src/follow";
import { markdown } from "../src/markdown";
import { buildRows } from "../src/rows";
import type { Item, Tool } from "../src/session";
import { REPLAY, after, toolNamed } from "./replay";
import { open } from "./open-page";
import { gridWith, settle } from "./mock-port";

const viewOf = (items: Item[], tools: Record<string, Tool>, start = 0): SessionView => ({
  tab: "t", paired: true, program: null, kind: "claude", session: "s", title: null, total: start + items.length, start, items, tools, meta: null, error: null,
});

function draw(view: SessionView) {
  const container = document.createElement("main");
  const conversation = createConversation(container);
  conversation.draw(view);
  return { container, conversation, rows: [...container.querySelectorAll<HTMLElement>('[data-expose="agent-gui.row"]')] };
}

const lookView = (text: string) => {
  const page = after(text).page!;
  return viewOf(page.items, page.tools);
};

const call = (kind: Tool["kind"], name: string, input: Record<string, unknown>, result: Record<string, unknown> | null = { text: "" }, extra: Partial<Tool> = {}): Tool => ({
  id: `${name}-${Math.random()}`, name, kind, input, parent: null, message: null, state: "done", start: "2026-01-01T00:00:00.000Z", end: "2026-01-01T00:00:01.500Z", result, ...extra,
});
const toolItems = (...tools: Tool[]) => ({ items: tools.map((tool): Item => ({ kind: "tool", id: tool.id, time: "2026-01-01T00:00:00Z" })), tools: Object.fromEntries(tools.map((tool) => [tool.id, tool])) });

describe("conversation of the recorded session", () => {
  it("draws a row with the element name agent-gui.row for each row of every look", () => {
    for (const turn of REPLAY.turns) {
      const page = turn.after?.page;
      if (page == null) continue;
      const { rows } = draw(viewOf(page.items, page.tools));
      expect(rows).toHaveLength(buildRows(page.items, page.tools).length);
      for (const row of rows) expect(row.dataset.kind).toMatch(/^(user|text|thinking|tool|group|turn|system|task|error|message)$/u);
    }
  });

  it("draws the prompt, the shell call with its command, the written file with its diff, the read and the end of the turn", () => {
    const { container } = draw(lookView("Use the Bash tool"));
    expect(container.querySelector(".row.user .prompt")?.textContent).toMatch(/^Use the Bash tool to run `ls -la`/u);
    const bash = container.querySelector('.row[data-tool="bash"]')!;
    expect(bash.querySelector(".verb")?.textContent).toBe("List files in the working directory 명령 실행함");
    expect(bash.querySelector(".command")?.textContent).toBe("$ ls -la");
    const edit = container.querySelector(`.row[data-id="${toolNamed("Edit").id}"]`)!;
    expect(edit.querySelector(".verb")?.textContent).toBe("notes.txt 편집함");
    expect(edit.querySelector(".meta")?.textContent).toMatch(/^\+1 −1 · \d+\.\d초$/u);
    expect([...edit.querySelectorAll("table.diff tr")].map((row) => row.className)).toEqual(["del", "note", "add", "note"]);
    expect(container.querySelector('.row[data-tool="read"] .meta')?.textContent).toMatch(/^1줄/u);
    expect(container.querySelector(".row.turn")?.textContent).toBe("턴 완료 · 11.2초");
  });

  it("folds a thinking block with its time", () => {
    const { container } = draw(lookView("Use the Bash tool"));
    const thinking = container.querySelector(".row.thinking details")!;
    expect(thinking.hasAttribute("open")).toBe(false);
    expect(thinking.querySelector("summary")?.textContent).toBe("생각 · 1.0초");
  });

  it("draws the background subagent, the background shell call and the notices of their ends", () => {
    const { container } = draw(lookView("Run `sleep 8"));
    const agent = container.querySelector('.row[data-tool="agent"]')!;
    expect(agent.querySelector(".verb")?.textContent).toBe("List files in working directory 서브에이전트 실행함");
    expect(agent.querySelector(".facts")?.textContent).toMatch(/^Explore · 백그라운드/u);
    const background = [...container.querySelectorAll('.row[data-tool="bash"]')].find((row) => row.querySelector(".command")?.textContent === "$ sleep 8; echo done")!;
    expect(background.querySelector(".meta")?.textContent).toMatch(/^백그라운드/u);
    expect([...container.querySelectorAll(".row.task .label")].map((label) => label.textContent)).toEqual(["백그라운드 작업 완료", "백그라운드 작업 완료"]);
  });

  it("draws the question with its options and the answer", () => {
    const { container } = draw(lookView("Use the AskUserQuestion"));
    const question = container.querySelector('.row[data-tool="question"]')!;
    expect(question.querySelectorAll(".options li")).toHaveLength(2);
    expect(question.querySelector(".answer")?.textContent).toMatch(/^Your questions have been answered/u);
  });

  it("draws a slash command as a chip, the compaction with its tokens, and a command output without terminal control sequences", () => {
    const { container } = draw(lookView("Say ok."));
    expect([...container.querySelectorAll('.row.user[data-command-kind="slash"] .chip')].map((chip) => chip.textContent)).toContain("/compact");
    expect(container.querySelector('.row[data-subtype="compact"]')?.textContent).toBe("대화를 압축함 · 54.3k → 19.6k 토큰");
    for (const output of container.querySelectorAll('.row[data-subtype="command-output"]')) expect(output.textContent).not.toMatch(/\u001b/u);
  });

  it("builds only the rows that changed at a redraw", () => {
    const first = lookView("Use the Bash tool");
    const container = document.createElement("main");
    const conversation = createConversation(container);
    conversation.draw(first);
    conversation.draw(first);
    expect(conversation.built()).toBe(0);
    const next = lookView("Run `sleep 8");
    conversation.draw(next);
    expect(conversation.built()).toBe(buildRows(next.items, next.tools).length - buildRows(first.items, first.tools).length);
  });
});

describe("conversation of the other item kinds", () => {
  it("groups consecutive reads and searches that ended, across empty thinking", () => {
    const a = { ...toolNamed("Read"), id: "a" };
    const b = { ...toolNamed("Read"), id: "b" };
    const c = call("search", "Grep", { pattern: "x" }, { text: "f.ts\n" });
    const { items, tools } = toolItems(a, b, c);
    items.splice(1, 0, { kind: "thinking", id: "th", time: "", text: "", durationMs: 1, model: null });
    const { container } = draw(viewOf(items, tools));
    const group = container.querySelector(".row.group")!;
    expect(group.getAttribute("data-count")).toBe("3");
    expect(group.querySelector("summary")?.textContent).toBe("파일 2개 읽음 · 검색 1회");
    expect(container.querySelectorAll(".row")).toHaveLength(1);
  });

  it("draws a running call with its running verb and no summary, and a failed one with its error", () => {
    const running = call("bash", "Bash", { command: "make", description: "Build" }, null, { state: "running", end: null });
    const failed = call("edit", "Edit", { file_path: "/p/a.ts", old_string: "a", new_string: "b" }, { text: "String to replace not found" }, { state: "failed" });
    const { container } = draw(viewOf(...Object.values(toolItems(running, failed)) as [Item[], Record<string, Tool>]));
    const [first, second] = container.querySelectorAll(".row.tool");
    expect(first.querySelector(".verb")?.textContent).toBe("Build 명령 실행 중");
    expect(first.querySelector(".meta")).toBeNull();
    expect(second.querySelector(".verb")?.textContent).toBe("a.ts 편집함 · 실패");
    expect(second.querySelector(".output.error")?.textContent).toBe("String to replace not found");
  });

  it("shows the progress of a running subagent from its calls, which are not rows of their own", () => {
    const agent = call("agent", "Agent", { description: "Look around", subagent_type: "Explore", prompt: "look" }, null, { state: "running", end: null });
    const child = { ...toolNamed("Read"), id: "child", parent: agent.id };
    const { items, tools } = toolItems(agent, child);
    const { container } = draw(viewOf(items, tools));
    expect(container.querySelectorAll(".row")).toHaveLength(1);
    expect(container.querySelector(".row .facts")?.textContent).toBe("Explore · 호출 1회");
    expect(container.querySelector(".row .last")?.textContent).toBe("⎿ notes.txt 읽음");
  });

  it("draws a message of another session and a message that the session sends", () => {
    const sent = call("message", "SendMessage", { to: "peer" }, { text: "" }, { message: { channel: "session", to: "peer", text: "done here" } });
    const { items, tools } = toolItems(sent);
    items.unshift({ kind: "message", id: "m", time: "", direction: "in", channel: "soksak", from: "/work/b", name: "reviewer", text: "please check", answers: "q1" });
    const { container } = draw(viewOf(items, tools));
    const incoming = container.querySelector('.row.message[data-direction="in"]')!;
    expect(incoming.querySelector(".from")?.textContent).toBe("← reviewer (/work/b)");
    expect(incoming.querySelector(".answers")?.textContent).toBe("답할 메시지 q1");
    const outgoing = container.querySelector('.row[data-tool="message"]')!;
    expect(outgoing.querySelector(".to")?.textContent).toBe("→ peer");
    expect(outgoing.querySelector(".message .text")?.textContent).toBe("done here");
  });

  it("draws a todo list, a plan, an MCP call, a web call and a skill", () => {
    const todo = call("todo", "TodoWrite", { todos: [{ content: "one", status: "completed" }, { content: "two", status: "in_progress" }] });
    const plan = call("plan", "ExitPlanMode", { plan: "# Plan\n\n1. step" });
    const mcp = call("mcp", "mcp__files__list", { path: "/" }, { text: "a\nb" });
    const web = call("web", "WebFetch", { url: "https://example.org/x" }, { text: "page" });
    const skill = call("skill", "Skill", { skill: "review" });
    const { container } = draw(viewOf(...Object.values(toolItems(todo, plan, mcp, web, skill)) as [Item[], Record<string, Tool>]));
    expect([...container.querySelectorAll(".todos li")].map((entry) => entry.textContent)).toEqual(["☑ one", "◐ two"]);
    expect(container.querySelector(".plan h3")?.textContent).toBe("Plan");
    expect(container.querySelector(".mcp .server")?.textContent).toBe("files · list");
    expect(container.querySelector('.row[data-tool="mcp"] .verb')?.textContent).toBe("list 도구 사용함");
    expect(container.querySelector('.row[data-tool="web"] .verb')?.textContent).toBe("https://example.org/x 웹 확인함");
    expect(container.querySelector('.row[data-tool="skill"] .verb')?.textContent).toBe("review 스킬 사용함");
  });

  it("draws the system rows: errors, hook errors, goals, plan mode, requests and deliveries", () => {
    const system = (subtype: string, text: string | null, data: Record<string, unknown> | null = null): Item => ({ kind: "system", subtype, time: "", text, data });
    const { container } = draw(viewOf([
      system("error", "overloaded", { status: 529 }), system("hook-error", "exit 1", { hook: "PreToolUse" }), system("goal", "tests pass", { met: true }),
      system("plan-mode", null), system("request", "open the file"), system("delivery", "", { to: "peer", delivered: false }),
    ], {}));
    expect([...container.querySelectorAll(".row")].map((row) => row.textContent)).toEqual([
      "오류overloaded", "훅 오류 (PreToolUse)exit 1", "목표: tests pass · 달성", "계획 모드 시작", "앱 요청: open the file", "메시지 보류됨 → peer",
    ]);
  });

  it("draws a shell line of the person and a prompt with images", () => {
    const { container } = draw(viewOf([
      { kind: "user", id: "1", time: "", text: "git status", command: "!", images: 0 },
      { kind: "user", id: "2", time: "", text: "look", command: null, images: 2 },
    ], {}));
    expect(container.querySelector(".shell")?.textContent).toBe("! git status");
    expect(container.querySelector(".images")?.textContent).toBe("이미지 2개");
  });

  it("folds a long output after its first lines", () => {
    const long = call("bash", "Bash", { command: "seq 30" }, { stdout: Array.from({ length: 30 }, (_, index) => String(index)).join("\n") });
    const { container } = draw(viewOf(...Object.values(toolItems(long)) as [Item[], Record<string, Tool>]));
    expect(container.querySelector(".output details summary")?.textContent).toBe(`${30 - OUTPUT_LINES}줄 더`);
  });
});

describe("markdown", () => {
  it("draws headings, fences, lists, tables, quotes and inline marks", () => {
    const md = markdown("## Title\n\nSome **bold** and *em* with `code` and [a link](https://x.org).\n\n```ts\nconst a = 1;\n```\n\n- one\n- [x] two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n> quoted");
    expect(md.querySelector("h4")?.textContent).toBe("Title");
    expect(md.querySelector("strong")?.textContent).toBe("bold");
    expect(md.querySelector("em")?.textContent).toBe("em");
    expect(md.querySelector("p code")?.textContent).toBe("code");
    expect(md.querySelector(".link")?.getAttribute("title")).toBe("https://x.org");
    expect(md.querySelector("pre code")?.textContent).toBe("const a = 1;");
    expect([...md.querySelectorAll("li")].map((entry) => entry.textContent)).toEqual(["one", "☑ two"]);
    expect([...md.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual(["1", "2"]);
    expect(md.querySelector("blockquote")?.textContent).toBe("quoted");
  });

  it("keeps markup in a text as text", () => {
    const md = markdown('<img src=x onerror="alert(1)"> **<b>x</b>**');
    expect(md.querySelector("img")).toBeNull();
    expect(md.textContent).toBe('<img src=x onerror="alert(1)"> <b>x</b>');
  });
});

describe("large sessions", () => {
  it("draws the button of the earlier items, which runs agent-gui.older and draws them above", async () => {
    const { port, root, binder } = open("Say ok.");
    // A follower of the page with the default window loads the whole short session, so the test reads a longer one: the recorded page
    // repeated to 260 items.
    const look = structuredClone(after("Say ok."));
    const base = look.page!.items;
    look.page!.items = Array.from({ length: 260 }, (_, index) => base[index % base.length]);
    port.show(look);
    port.emit("core.grid", gridWith());
    await settle();
    const button = root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.older"]')!;
    expect(button.textContent).toBe("이전 항목 60개 더 보기");
    expect(binder.audit(root)).toEqual([]);
    button.click();
    await settle();
    expect(root.querySelector('[data-expose="agent-gui.older"]')).toBeNull();
    expect(port.calls.filter((entry) => entry.name === "agents.session.read").at(-1)?.params).toEqual({ tab: "t", from: 0, count: 60 });
  });
});
