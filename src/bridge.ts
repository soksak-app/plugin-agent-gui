// The view bridge of a page of the plugin (core docs/spec/native-surfaces.md#view-surfaces): the port of src/port.ts over the bridge and
// the registration of the commands, the status and the elements that plugin.json declares, which the GUI tab and the service share.
import { createExpose, type ExposeApi } from "@soksak/plugin-api";
import { createViewBridge, type ViewBridge } from "@soksak/plugin-api/view";
import type { Port } from "./port";

export interface PageBridge {
  bridge: ViewBridge;
  expose: ExposeApi;
  port: Port;
  /** Writes a failure of the page to the error log of the view. */
  failed: (text: string) => void;
  start: { surface: string; params: unknown; declarations: unknown };
}

export function connect(where: string): PageBridge {
  const bridge: ViewBridge = createViewBridge({
    handler: window.webkit.messageHandlers["sok-view"],
    report: (event) => { if (event.kind !== "open-calls") void bridge.runtime.error("view calls", JSON.stringify(event)); },
  });
  const failed = (text: string) => void bridge.runtime.error(where, text);
  const start = window.sokSurface;
  if (start === null || start === undefined) throw new Error(`${where} has no start values: window.sokSurface is missing`);
  // Commands go through the command layer of the bridge, statuses and elements through its exposure.
  const expose = createExpose({
    register: (kind, name) => (kind === "command" ? Promise.resolve() : bridge.exposure.register(kind, name).then(() => undefined)),
    onRequest: (answer) => bridge.runtime.native.on("exposure-request", answer),
    reply: bridge.exposure.reply,
    changed: bridge.exposure.changed,
    report: (text) => bridge.runtime.error(where, text),
  }, () => start.declarations);
  const port: Port = {
    // A call with a surface runs the command on that surface of its plugin, such as a terminal tab of the plugin of the setting
    // terminalPlugin; a call without one runs where core routes it, which for a command of another plugin is the service of that plugin
    // when the service registered it, else a tab surface or a section surface that registered it (core docs/spec/exposure.md#choosing-a-surface).
    call: (name, params, options) => bridge.runtime.command(name, params, options?.surface === undefined ? {} : { surface: options.surface }),
    watch: (name, listener, options) => bridge.runtime.status.watch(name, listener, options?.surface === undefined ? undefined : { surface: options.surface }),
    settings: async () => ((await bridge.runtime.settings.read()) ?? {}) as Record<string, unknown>,
  };
  return { bridge, expose, port, failed, start };
}

/** Registers the commands with the exposure and the bridge, and the elements of the names under the root. */
export async function register(page: PageBridge, root: Element, commands: Record<string, (params: any) => unknown>, elements: string[]): Promise<void> {
  await Promise.all([
    ...Object.entries(commands).flatMap(([name, handler]) => [page.expose.command(name, handler), page.bridge.commands.register(name, handler)]),
    ...elements.map((name) => page.expose.element(name, () => [...root.querySelectorAll(`[data-expose="${name}"]`)])),
  ]);
  await page.expose.delegate(root, { failed: (error) => page.failed(error instanceof Error ? error.message : String(error)) });
}
