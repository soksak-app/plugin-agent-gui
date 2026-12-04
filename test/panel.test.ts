// @vitest-environment jsdom
// The session panel (docs/spec/gui.md#panel): the cards of agents.session.meta of the recorded replay, the cards without a value left
// out, the fold state kept across draws and the panel shown and hidden through agent-gui.panel.
import { describe, expect, it } from "vitest";
import { panelCards } from "../src/panel";
import type { Meta } from "../src/session";
import { gridWith, settle } from "./mock-port";
import { open } from "./open-page";
import { after } from "./replay";

const metaOf = (text: string) => after(text).meta as unknown as Meta;
const keys = (meta: Meta) => panelCards(meta).map((card) => card.key);

describe("session panel", () => {
  it("draws the cards of the meta values and leaves out those without a value", () => {
    expect(keys(metaOf("Use the Bash tool"))).toEqual(["environment", "usage", "connectors", "files"]);
    expect(keys(metaOf("Run `sleep 8"))).toEqual(["environment", "usage", "connectors", "files", "tasks"]);
    expect(keys(metaOf("Say hello"))).toEqual(["environment", "usage", "connectors"]);
    expect(panelCards(null)).toEqual([]);
  });

  it("names the place, the usage, the files and the tasks", () => {
    const text = (key: string, meta: Meta) => panelCards(meta).find((card) => card.key === key)!.body.map((node) => node.textContent).join("|");
    expect(text("environment", metaOf("Use the Bash tool"))).toBe("폴더{mock}/project모델claude-opus-4-7권한 모드default".replace("claude-opus-4-7", metaOf("Use the Bash tool").model ?? "").replace("default", metaOf("Use the Bash tool").permissionMode ?? ""));
    expect(text("files", metaOf("Use the Bash tool"))).toBe("notes.txt · 생성 ×2");
    expect(text("tasks", metaOf("Run `sleep 8"))).toMatch(/· 완료/u);
    expect(text("usage", metaOf("Say bye"))).toMatch(/비용\$0\.0049/u);
  });

  it("keeps the fold of a card across draws and shows and hides the panel through agent-gui.panel", async () => {
    const { port, page, root } = open();
    port.emit("core.grid", gridWith());
    await settle();
    const card = (key: string) => root.querySelector<HTMLDetailsElement>(`[data-card="${key}"]`)!;
    expect(card("environment").open).toBe(true);
    expect(card("files").open).toBe(false);
    card("files").open = true;
    card("files").dispatchEvent(new Event("toggle"));
    port.show(after("Run `sleep 8"));
    port.emit("agents.session.list", [{ tab: "t", last: 2 }]);
    await settle();
    expect(card("tasks")).not.toBeNull();
    expect(card("files").open).toBe(true);
    const toggle = root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.panel.toggle"]')!;
    expect(toggle.dataset.command).toBe("agent-gui.panel");
    toggle.click();
    await settle();
    expect(root.querySelector<HTMLElement>('[data-expose="agent-gui.panel"]')!.hidden).toBe(true);
    expect(page.status().panel).toBe(false);
    expect(await page.commands["agent-gui.panel"]({ open: true })).toEqual({ open: true });
    expect(root.querySelector<HTMLElement>('[data-expose="agent-gui.panel"]')!.hidden).toBe(false);
  });
});
