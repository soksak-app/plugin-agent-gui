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
    bind(element: Element, name: string, params: unknown, options?: unknown): Element;
    delegate(root: Element): Element;
    audit(root: Element): Array<{ role: string | null; expose: string | null; command: string | null; text: string }>;
  };
}

// The view component kit of core (core docs/spec/plugins.md#view-component-kit): the components that core draws in its settings tab, which
// the import map serves to a view. Only the components and the props that the page uses are declared.
declare module "@soksak/plugin-api/ui" {
  type Nodes = Node[];
  interface Bound { command: string; params?: Record<string, unknown>; expose: string }
  export type Tone = "ok" | "warn" | "err" | "acc" | "neutral";
  export interface Kit {
    Surface(props: { children: Nodes }): HTMLElement;
    Section(props: {
      label?: string | null; description?: string | null; rows?: Nodes | null; card?: Node | null; content?: Node | null; before?: Nodes; after?: Nodes;
      fold?: ({ folded: boolean; end?: Nodes; summary?: Node | null } & Bound) | null;
    }): HTMLElement;
    setFolded(section: HTMLElement, folded: boolean): void;
    Row(props: { label?: string; description?: string | Node | null; control?: Node | null; extras?: Nodes; badges?: Nodes; wide?: boolean; indent?: boolean }): HTMLElement;
    Caption(props: { text: string; help?: boolean }): HTMLElement;
    Value(props: { text: string; mono?: boolean }): HTMLElement;
    Path(props: { text: string }): HTMLElement;
    Button(props: { label: string; variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "md" | "sm"; icon?: string | null; iconOnly?: boolean; disabled?: boolean; title?: string | null } & Bound): HTMLButtonElement;
    IconButton(props: { icon: string; label: string; disabled?: boolean } & Bound): HTMLButtonElement;
    Toggle(props: { now: boolean; label: string; disabled?: boolean; valueName?: string } & Bound): HTMLElement;
    Select(props: { options: Array<[string, string] | [string, string, string]>; now: string; label?: string | null; disabled?: boolean; valueName?: string } & Bound): HTMLElement;
    Text(props: { now?: string; label: string; multiline?: boolean; rows?: number; placeholder?: string | null; maxLength?: number | null; mono?: boolean; disabled?: boolean; validate?: ((text: string) => string | null) | null; valueName?: string } & Bound): HTMLElement;
    Badge(props: { text: string; tone?: Tone; icon?: string | null; title?: string | null }): HTMLElement;
    Chip(props: { text: string; missing?: string | null; remove?: ({ label: string } & Bound) | null }): HTMLElement;
    Toast(props: { text: string; actions?: Nodes }): HTMLElement;
    Icon(name: string): HTMLElement;
    DesignIcon(name: string): HTMLElement;
  }
  export function createUi(options: {
    root: Document | ShadowRoot;
    binder: { bind(element: Element, command: string, params: unknown, options?: unknown): unknown };
    report: (error: unknown) => void;
  }): Kit;
  export const UI_STYLE: string;
}
