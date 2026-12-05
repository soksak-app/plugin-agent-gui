// The card of a wait (docs/spec/gui.md#wait): while the program of the terminal tab is blocked, the card names what the agent waits for and
// shows the choices of agents.session.choices as buttons that answer with agents.session.answer, for every kind of wait. A wait without
// choices, such as a sign-in or a form of an MCP server, gets only the button to the terminal tab.
import { control, el } from "./dom";
import type { SessionView } from "./follow";
import { markdown } from "./markdown";
import type { Tool } from "./session";
import { objectOf } from "./verbs";

export type WaitKind = "permission" | "question" | "plan" | "other";

export interface Choice {
  index: number;
  text: string;
  current: boolean;
}

export interface Wait {
  kind: WaitKind;
  /** The call that waits, or null for a wait that no call of the session names. */
  tool: Tool | null;
}

export const WAIT_CSS = `
.wait { margin: 0 10px 6px; padding: 8px 10px; border-radius: 8px; border: 1px solid #d68910; background: color-mix(in srgb, #d68910 8%, transparent); }
.wait .wait-title { font-weight: 600; margin-bottom: 4px; }
.wait .wait-body { max-height: 14em; overflow-y: auto; font-size: 12px; }
.wait .choices { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.wait .choices button { font: inherit; font-size: 12px; padding: 2px 10px; }
.wait .choices button[data-current] { font-weight: 600; }
.wait .note { font-size: 12px; opacity: .75; margin-top: 4px; }
`;

/**
 * The call that waits for the answer of the person: while the program of the tab is blocked, the last loaded call that is still open. The
 * agents plugin gives such a call running, because the session file holds no wait; the program state of the tab says that it waits.
 */
export function waitingCall(view: SessionView): Tool | null {
  if (!view.paired || view.program?.state !== "blocked") return null;
  let tool: Tool | null = null;
  for (const item of view.items) {
    if (item?.kind !== "tool") continue;
    const call = view.tools[item.id];
    if (call?.state === "waiting" || call?.state === "running") tool = call;
  }
  return tool;
}

/** The wait of the view: null while the program is not blocked; else the call that waits, by its kind. */
export function waitOf(view: SessionView): Wait | null {
  if (!view.paired || view.program?.state !== "blocked") return null;
  const tool = waitingCall(view);
  if (tool === null) return { kind: "other", tool: null };
  return { kind: tool.kind === "question" ? "question" : tool.kind === "plan" ? "plan" : "permission", tool };
}

const TITLES: Record<WaitKind, string> = { permission: "권한 요청", question: "질문", plan: "플랜 승인", other: "터미널에서 응답 필요" };

function body(wait: Wait, choices: Choice[] | null): Node[] {
  const input = wait.tool?.input ?? {};
  if (wait.kind === "question") {
    const questions = Array.isArray(input.questions) ? input.questions : [];
    return questions.map((question: any) => el("div", {}, el("strong", {}, String(question?.header ?? "")), " ", String(question?.question ?? "")));
  }
  if (wait.kind === "plan") return typeof input.plan === "string" ? [markdown(input.plan)] : [];
  if (wait.kind === "permission") {
    const object = objectOf(wait.tool!);
    return [el("div", {}, `${wait.tool!.name}${object === null ? "" : ` · ${object}`}`)];
  }
  if (choices !== null && choices.length > 0) return [el("div", {}, "에이전트가 화면의 선택을 기다린다.")];
  return [el("div", {}, "에이전트가 GUI 가 답할 수 없는 입력을 기다린다. 터미널 탭에서 답한다.")];
}

/**
 * Draws the card of the wait: its title and body, a button for each choice and the button to the terminal tab. choices is null while
 * agents.session.choices did not answer, and refused holds the text of its refusal.
 */
export function drawWait(card: HTMLElement, wait: Wait | null, choices: Choice[] | null, refused: string | null): void {
  card.hidden = wait === null;
  if (wait === null) {
    card.replaceChildren();
    return;
  }
  card.dataset.kind = wait.kind;
  const buttons = (choices ?? []).map((choice) => {
    const button = control(el("button", { type: "button" }, choice.text), "agent-gui.answer", "agent-gui.wait.choice", { index: choice.index, text: choice.text });
    if (choice.current) button.dataset.current = "";
    return button;
  });
  const note = refused !== null ? `선택지를 읽지 못했다: ${refused}` : wait.kind !== "other" && choices !== null && choices.length === 0 ? "화면에 선택지가 없다." : null;
  card.replaceChildren(
    el("div", { class: "wait-title" }, wait.kind === "other" && buttons.length > 0 ? "응답 필요" : TITLES[wait.kind]),
    el("div", { class: "wait-body" }, ...body(wait, choices)),
    el("div", { class: "choices" }, ...buttons, control(el("button", { type: "button" }, "터미널에서 답하기"), "agent-gui.tui", "agent-gui.wait.terminal")),
    ...(note === null ? [] : [el("div", { class: "note" }, note)]),
  );
}
