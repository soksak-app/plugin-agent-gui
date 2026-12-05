// @vitest-environment jsdom
// The composer of the GUI (docs/spec/gui.md#input): its field grows with its text up to its largest height and takes no resize grip, because
// WebKit draws the resize grip of a scrolling text area twice, which the instance showed at the corner of the field.
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { after } from "./replay";

describe("composer", () => {
  it("takes no resize grip and grows with its text", async () => {
    const { root, port } = openLook(after("Use the Bash tool"));
    port.emit("core.grid", gridWith());
    await settle();
    const input = root.querySelector<HTMLTextAreaElement>('[data-expose="agent-gui.input"]')!;
    expect(getComputedStyle(input).resize).toBe("none");
    // jsdom lays out nothing: the test gives the field the height of its text.
    Object.defineProperty(input, "scrollHeight", { get: () => 120, configurable: true });
    Object.defineProperty(input, "clientHeight", { get: () => 46, configurable: true });
    input.value = "one\ntwo\nthree\nfour";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const style = getComputedStyle(input);
    expect(input.style.height).toBe(`${120 + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0)}px`);
  });
});
