// Declarations of the host modules that the page imports at run time. The import map of the view provides them
// (core docs/spec/plugins.md#view-surfaces), and build.mjs leaves them external. Only the members that the page uses are declared.

interface Window {
  // The start values of the surface, which the host sets before the page runs (core docs/spec/native-surfaces.md#view-surfaces).
  sokSurface?: { surface: string; params: unknown; declarations: unknown } | null;
  webkit: { messageHandlers: Record<string, { postMessage(message: unknown): void }> };
}

declare module "@soksak/plugin-api/view" {
  export interface ViewBridge {
    commands: { register(name: string, run: (params: any) => unknown): Promise<void> };
    exposure: {
      register(kind: string, name: string): Promise<unknown>;
      reply(id: number, payload: unknown): Promise<unknown>;
      changed(name: string, value: unknown, version: number): Promise<unknown>;
    };
    runtime: {
      native: { on(name: string, listener: (event: any) => void): Promise<() => void> };
      settings: { read(): Promise<unknown>; on(listener: (value: unknown) => void): Promise<() => void> };
      // A status of the workbench or of a plugin of dependencies; the returned function ends the watch.
      status: { watch(name: string, listener: (value: unknown) => void, options?: { surface: string }): () => void };
      error(where: string, text: string): Promise<void>;
      // A command of core, of the plugin, of a plugin of dependencies or of the plugin of a category setting; with surface it runs on that
      // surface of the plugin of the command.
      command(name: string, params?: unknown, options?: { surface?: string }): Promise<any>;
    };
  }
  export function createViewBridge(options: { handler: unknown; report: (event: { kind: string; [key: string]: unknown }) => void }): ViewBridge;
}

declare module "@soksak/plugin-api" {
  // The manifest reader of core, which the manifest test calls; it throws the refusal of `sok plugin install`.
  export function validateManifest(manifest: unknown): unknown;
  export interface ExposeApi {
    command(name: string, run: (params: any) => unknown): Promise<void>;
    element(name: string, target: object | (() => object[])): Promise<void>;
    status(name: string, read: () => unknown, subscribe: (listener: (value: unknown) => void) => () => void): Promise<void>;
    // Runs the data-command elements of the root through their declared commands (core docs/spec/exposure.md#user-interface).
    delegate(root: Element, options?: { failed?: (error: unknown) => void }): Promise<Element>;
    bind(element: Element, name: string, params: Record<string, unknown> | ((event: Event) => Record<string, unknown>), options?: { event?: string; when?: (event: Event) => boolean; failed?: (error: unknown) => void }): Promise<Element>;
  }
  export function createExpose(port: {
    register(kind: string, name: string): Promise<void>;
    onRequest(answer: (request: unknown) => void): Promise<() => void>;
    reply(id: number, payload: unknown): Promise<unknown>;
    changed(name: string, value: unknown, version: number): Promise<unknown>;
    report(text: string): Promise<unknown>;
  }, load: () => unknown): ExposeApi;
  export function createBinder(run: (name: string, params: Record<string, unknown>, element: Element) => unknown, options: { check(name: string): void }): {
    delegate(root: Element): Element;
    audit(root: Element): Array<{ role: string | null; expose: string | null; command: string | null; text: string }>;
  };
}
