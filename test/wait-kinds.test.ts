// @vitest-environment jsdom
// The waits that agents A150 to A154 read from the screen (docs/spec/gui.md#wait): the sign-in box of an MCP server with its address and
// the field for the address that the browser reached, an address that an MCP server asks to open, a permission whose choices take a text
// (amend), and the form of an MCP server (elicitation) of claude and of codex. The meta values hold the `wait` that agents reads from its
// recorded screens (test/fixtures/waits-agents.json).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { gridWith, settle } from "./mock-port";
import { openLook } from "./open-page";
import { after } from "./replay";

const { waits } = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures", "waits-agents.json"), "utf8")) as { waits: Record<string, any> };

async function waiting(name: string, app = "claude-code") {
  const look = structuredClone(after("Say ok."));
  look.meta!.wait = waits[name];
  const opened = openLook(look);
  opened.port.answer("agents.session.choices", () => []);
  opened.port.answer("agents.session.respond", (params) => ({ tab: "t", action: params.action, done: true, screen: { title: null, question: null } }));
  opened.port.emit("core.grid", gridWith({ state: "blocked", pid: 1, app }));
  await settle();
  await settle();
  const card = opened.root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]')!;
  const responds = () => opened.port.calls.filter((call) => call.name === "agents.session.respond").map((call) => call.params);
  const change = (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    element.value = value;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return { ...opened, card, responds, change };
}

describe("waits of the screen", () => {
  it("shows the sign-in box of an MCP server with its whole address and answers its field with text", async () => {
    const { card, responds, change, port } = await waiting("claude-mcp-signin");
    expect(card.querySelector(".wait-title")!.textContent).toBe("Authenticate with signin");
    const link = card.querySelector<HTMLElement>('[data-part="link"]')!;
    expect(link.title).toBe(waits["claude-mcp-signin"].links[0]);
    // The rows of the box that the address fills are not the description.
    expect(card.querySelector(".description")?.textContent ?? "").not.toContain("xmHRnbF");
    port.answer("runtime.clipboard.writeText", () => null);
    card.querySelector<HTMLButtonElement>('[data-expose="agent-gui.wait.link"]')!.click();
    await settle();
    expect(port.calls.find((call) => call.name === "agent-gui.copy" || call.name === "runtime.clipboard.writeText")?.params).toEqual(waits["claude-mcp-signin"].links[0]);
    change(card.querySelector<HTMLInputElement>('[data-expose="agent-gui.wait.field"]')!, "http://localhost:59037/callback?code=x");
    await settle();
    expect(responds()).toEqual([{ tab: "t", action: "text", text: "http://localhost:59037/callback?code=x", expect: { title: "Authenticate with signin", question: "Waiting for you to sign in with your browser…" } }]);
  });

  it("shows the address that an MCP server asks to open beside its choices", async () => {
    const { card } = await waiting("claude-url");
    expect(card.querySelector<HTMLElement>('[data-part="link"]')!.title).toBe("http://127.0.0.1:9/sign-in");
    expect([...card.querySelectorAll(".g-choice__text")].map((node) => node.textContent)).toEqual(["Accept", "Decline"]);
  });

  it("gives each choice that takes a text its own field, which answers with amend", async () => {
    const { card, responds, change } = await waiting("claude-permission");
    const fields = [...card.querySelectorAll<HTMLInputElement>('[data-expose="agent-gui.wait.field"]')];
    expect(fields.map((field) => field.closest<HTMLElement>("[data-choice]")?.dataset.choice)).toEqual(["0", "3"]);
    change(fields[1], "use a temp folder");
    await settle();
    expect(responds()).toEqual([{ tab: "t", action: "amend", index: 3, text: "use a temp folder", expect: { title: "Bash command", question: "Do you want to proceed?" } }]);
  });

  it("fills the field of the choice that Tab opened with its placeholder", async () => {
    const { card } = await waiting("claude-permission-amend");
    const field = card.querySelector<HTMLInputElement>('[data-choice="0"] [data-expose="agent-gui.wait.field"]')!;
    expect(field.placeholder).toBe("and tell Claude what to do next");
  });

  it("draws the form of claude with a field for each of its fields and sends it with 보내기", async () => {
    const { card, responds, change } = await waiting("claude-form-start");
    expect(card.querySelector(".wait-title")!.textContent).toBe("MCP server “ask” requests your input");
    const labels = [...card.querySelectorAll<HTMLElement>("[data-field]")].map((field) => field.dataset.field);
    expect(labels).toEqual(["Name", "Size", "Gift wrap"]);
    expect(card.querySelector('[data-field="Name"] .set-row__name')!.textContent).toBe("Name *");
    change(card.querySelector<HTMLInputElement>('[data-field="Name"] input')!, "ada");
    await settle();
    card.querySelector<HTMLButtonElement>('[data-expose="agent-gui.wait.form"][data-submit="accept"]')!.click();
    await settle();
    expect(responds().at(-1)).toMatchObject({ tab: "t", action: "form", values: { Name: "ada" }, submit: "accept" });
    card.querySelector<HTMLButtonElement>('[data-expose="agent-gui.wait.form"][data-submit="decline"]')!.click();
    await settle();
    expect(responds().at(-1)).toMatchObject({ action: "form", submit: "decline" });
  });

  it("draws a toggle field as a toggle and a choice field with its options as a select", async () => {
    const gift = await waiting("claude-form-gift");
    expect(gift.card.querySelector('[data-field="Gift wrap"] [role="switch"]')).not.toBeNull();
    const large = await waiting("claude-form-large");
    expect(large.card.querySelector('[data-field="Size"] .set-select-w')).not.toBeNull();
  });

  it("draws the one field that codex shows with its place in the form", async () => {
    const { card } = await waiting("codex-form-gift", "codex");
    expect([...card.querySelectorAll<HTMLElement>("[data-field]")].map((field) => field.dataset.field)).toEqual(["Gift wrap"]);
    expect(card.textContent).toContain("1/3");
    expect(card.querySelectorAll("[data-choice]")).toHaveLength(0);
  });

  it("reads the wait again after an answer, because the next question of the screen changes no record and no row", async () => {
    const { port, card } = await waiting("claude-permission");
    const metas = () => port.calls.filter((call) => call.name === "agents.session.meta").length;
    const before = metas();
    // The answer brings the next box of the same call, an address that the MCP server asks to open.
    port.answer("agents.session.respond", (params) => {
      const look = structuredClone(after("Say ok."));
      look.meta!.wait = waits["claude-url"];
      port.show(look);
      return { tab: "t", action: params.action, done: true, screen: { title: null, question: null } };
    });
    card.querySelector<HTMLButtonElement>('[data-expose="agent-gui.wait.choice"]')!.click();
    await settle();
    await settle();
    expect(metas()).toBeGreaterThan(before);
    const next = port.calls.length > 0 ? document.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]')! : card;
    expect(next.querySelector(".wait-title")!.textContent).toBe("MCP server “ask” wants to open a URL");
  });

  it("titles a form of an MCP server by its box while the call that asks it still waits", async () => {
    const look = structuredClone(after("Use the Bash tool"));
    const call = Object.values(look.page!.tools).find((tool) => tool.kind === "bash")!;
    call.state = "running";
    look.meta!.wait = waits["claude-form-start"];
    const { port, root } = openLook(look);
    port.answer("agents.session.choices", () => []);
    port.emit("core.grid", gridWith({ state: "blocked", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    const card = root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]')!;
    expect(card.querySelector(".wait-title")!.textContent).toBe("MCP server “ask” requests your input");
    expect(card.querySelectorAll("[data-field]")).toHaveLength(3);
  });

  it("shows the menu of /mcp, which claude draws while its program state stays idle", async () => {
    const { card } = await waiting("claude-mcp-menu-signin", "claude-code").then(async (opened) => {
      opened.port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
      await settle();
      await settle();
      return { card: opened.root.querySelector<HTMLElement>('[data-expose="agent-gui.wait"]') };
    });
    expect(card).not.toBeNull();
    expect([...card!.querySelectorAll(".g-choice__text")].map((node) => node.textContent)).toContain("⚠ signin needs sign-in");
  });

  it("draws no row of buttons that are its choices as the description of the box", async () => {
    const { card } = await waiting("claude-url");
    expect(card.querySelector(".description")).toBeNull();
  });

  it("says nothing of a start question under a menu of /mcp, and draws no spinner row of its question as its description", async () => {
    const look = structuredClone(after("Say ok."));
    look.page!.items = [];
    look.page!.total = 0;
    look.meta!.wait = waits["claude-mcp-menu-signin"];
    const menu = openLook(look);
    menu.port.answer("agents.session.choices", () => []);
    menu.port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    expect(menu.root.textContent).not.toContain("시작 질문");
    const signin = structuredClone(waits["claude-mcp-signin"]);
    signin.lines[1] = "· Waiting for you to sign in with your browser…";
    const look2 = structuredClone(after("Say ok."));
    look2.meta!.wait = signin;
    const box = openLook(look2);
    box.port.answer("agents.session.choices", () => []);
    box.port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    expect(box.root.querySelector('[data-expose="agent-gui.wait"] .description')?.textContent ?? "").not.toContain("Waiting for you to sign in");
  });

  it("draws no choice of the menu of /mcp, whose columns the screen pads, in the description", async () => {
    const { card } = await waiting("claude-mcp-menu-signin");
    const description = card.querySelector(".description")?.textContent ?? "";
    expect(description).not.toContain("easel");
    expect(description).not.toContain("needs sign-in");
  });

  it("tells no key or selection of the terminal in the description of the sign-in box, as the card copies the address itself", async () => {
    for (const hold of ["Hold Option while selecting to use your terminal's native copy",
      "Hold Shift (Option in iTerm2, Fn in Terminal.app) while selecting to use your terminal's native copy"]) {
      const signin = structuredClone(waits["claude-mcp-signin"]);
      signin.lines = signin.lines.map((line: string) => line.startsWith("Hold ") ? hold : line);
      const look = structuredClone(after("Say ok."));
      look.meta!.wait = signin;
      const box = openLook(look);
      box.port.answer("agents.session.choices", () => []);
      box.port.emit("core.grid", gridWith({ state: "blocked", pid: 1, app: "claude-code" }));
      await settle();
      await settle();
      const description = box.root.querySelector('[data-expose="agent-gui.wait"] .description')?.textContent ?? "";
      expect(description).toBe("Browser didn't open? Use the URL below to sign in If the redirect page shows a connection error, paste the URL from your browser's address bar");
    }
  });

  it("reads the wait once after an answer, with no timed reads, and the next box from the row that names it", async () => {
    const { port, root } = await waiting("claude-mcp-menu-signin");
    port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    const metas = () => port.calls.filter((call) => call.name === "agents.session.meta").length;
    // The answer closes the menu; the screen shows no box at first, and the sign-in box a moment later, which the row names.
    port.answer("agents.session.respond", (params) => {
      const none = structuredClone(after("Say ok."));
      none.meta!.wait = null;
      port.show(none);
      return { tab: "t", action: params.action, done: true, screen: { title: "MCP servers", question: null } };
    });
    root.querySelector<HTMLButtonElement>('[data-expose="agent-gui.wait.choice"]')!.click();
    await settle();
    await settle();
    const after_answer = metas();
    await new Promise((resolve) => setTimeout(resolve, 600));
    await settle();
    expect(metas()).toBe(after_answer);
    const next = structuredClone(after("Say ok."));
    next.meta!.wait = waits["claude-mcp-signin"];
    port.show(next);
    port.emit("agents.session.list", [{ tab: "t", wait: { kind: "mcp", title: "Authenticate with signin", question: null } }]);
    await settle();
    await settle();
    expect(root.querySelector('[data-expose="agent-gui.wait"] .wait-title')?.textContent).toBe("Authenticate with signin");
  });

  it("shows the next box after an answer in the terminal tab from the row that names it", async () => {
    const { port, root } = await waiting("claude-permission");
    port.emit("agents.session.list", [{ tab: "t", wait: { kind: "permission", title: null, question: "Do you want to proceed?" } }]);
    await settle();
    const next = structuredClone(after("Say ok."));
    next.meta!.wait = waits["claude-url"];
    port.show(next);
    port.emit("agents.session.list", [{ tab: "t", wait: { kind: "elicitation", title: "MCP server “ask” wants to open a URL", question: null } }]);
    await settle();
    await settle();
    expect(root.querySelector('[data-expose="agent-gui.wait"] .wait-title')?.textContent).toBe("MCP server “ask” wants to open a URL");
  });

  it("shows the box of the screen after a reload once the row names it, when the first read came before the agents plugin read the screen", async () => {
    const look = structuredClone(after("Say ok."));
    look.meta!.wait = null;
    const opened = openLook(look);
    opened.port.answer("agents.session.choices", () => []);
    opened.port.emit("core.grid", gridWith({ state: "idle", pid: 1, app: "claude-code" }));
    await settle();
    await settle();
    expect(opened.root.querySelector('[data-expose="agent-gui.wait"]')).toBeNull();
    const menu = structuredClone(after("Say ok."));
    menu.meta!.wait = waits["claude-mcp-menu-signin"];
    opened.port.show(menu);
    opened.port.emit("agents.session.list", [{ tab: "t", wait: { kind: "mcp", title: "MCP servers", question: null } }]);
    await settle();
    await settle();
    expect(opened.root.querySelector('[data-expose="agent-gui.wait"] .wait-title')?.textContent).toBe("MCP servers");
  });
});
