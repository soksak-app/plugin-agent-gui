// @vitest-environment jsdom
// The card of a permission request (docs/spec/gui.md#wait) on the recorded answers of the agents exposure while Claude Code asked for the
// permission of a command and of a read, with the choices that its screen showed: the card names the kind of the request, the description
// and the command or the path of the call, and the question, as the screen asks it.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { REFUSAL } from "./replay";

// The choices of the screen of the recording for the command; the read offered three.
const COMMAND = ["1. Yes", "2. Yes, and always allow access to {project-path} from this project", "3. Yes, and switch to auto mode · auto mode handles these prompts for you", "4. No"];
const READ = ["1. Yes", "2. Yes, allow reading from /nonexistent-dir during this session", "3. No"];

async function card(turn: number, choices: string[]) {
  const { program, look } = REFUSAL.turns[turn].blocked![0];
  const opened = openLook(look);
  opened.port.answer("agents.session.choices", () => choices.map((text, index) => ({ index, text, current: index === 0 })));
  opened.port.emit("core.grid", gridWith(program));
  await settle();
  await settle();
  return { ...opened, card: opened.root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]')! };
}

describe("permission card", () => {
  it("names the kind, the description, the command and the question of a command", async () => {
    const { card: element } = await card(1, COMMAND);
    expect(element.dataset.kind).toBe("permission");
    expect(element.querySelector(".wait-title")!.textContent).toBe("권한 요청");
    expect(element.querySelector(".request")!.textContent).toBe("셸 명령");
    expect(element.querySelector(".description")!.textContent).toBe("Create empty probe-file.txt in current directory");
    expect(element.querySelector(".subject")!.textContent).toBe("touch probe-file.txt");
    expect(element.querySelector(".question")!.textContent).toBe("진행할까요?");
    expect([...element.querySelectorAll('[data-expose="agent-gui.wait.choice"]')].map((button) => (button as HTMLElement).title)).toEqual(COMMAND);
  });

  it("names the kind, the path and the question of a read", async () => {
    const { card: element } = await card(0, READ);
    expect(element.querySelector(".request")!.textContent).toBe("파일 읽기");
    expect(element.querySelector(".description")).toBeNull();
    expect(element.querySelector(".subject")!.textContent).toBe("/nonexistent-dir/x.txt");
    expect(element.querySelector(".question")!.textContent).toBe("진행할까요?");
  });

  it("states the request of the relayed wait while no call of it is loaded", async () => {
    const { program, look } = REFUSAL.turns[1].blocked![0];
    // The page before the call of the request: the relay of the agents plugin already names it.
    const early = structuredClone(look);
    const bash = Object.values(early.page!.tools).find((tool) => tool.name === "Bash")!;
    early.page!.items = early.page!.items.filter((item) => !(item.kind === "tool" && item.id === bash.id));
    delete early.page!.tools[bash.id];
    expect(early.meta!.wait).toMatchObject({ kind: "permission", tool: "Bash", message: "Bash: touch probe-file.txt" });
    const opened = openLook(early);
    opened.port.answer("agents.session.choices", () => []);
    opened.port.emit("core.grid", gridWith(program));
    await settle();
    await settle();
    const element = opened.root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]')!;
    expect(element.dataset.kind).toBe("permission");
    expect(element.querySelector(".subject")!.textContent).toBe("Bash: touch probe-file.txt");
    expect(element.querySelector(".question")!.textContent).toBe("진행할까요?");
  });
});
