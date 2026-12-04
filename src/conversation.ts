// The conversation of a GUI tab (docs/spec/gui.md#conversation): one row for each loaded item.
import { el } from "./dom";
import type { SessionView } from "./follow";

export function drawConversation(container: HTMLElement, view: SessionView): void {
  container.replaceChildren(...view.items.map((item) => el("div", { class: `row ${item.kind}`, "data-expose": "agent-gui.row", "data-kind": item.kind }, "text" in item ? item.text ?? "" : "")));
}
