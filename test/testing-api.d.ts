// The view test host of the plugin API release that package.json pins (core docs/spec/native-surfaces.md#view-surfaces); only the members
// that the tests use are declared.
declare module "@soksak/plugin-api/testing" {
  export interface OpenedView {
    load(url: URL): Promise<unknown>;
    settled(): Promise<void>;
    close(): Promise<void>;
    /** Each call of the view in order. */
    calls: Array<{ command: string; params: any }>;
    /** What the test host observed: the commands that ran with their surface, the error lines of the view and its tab reports. */
    observed: { commands: Array<{ name: string; params: any; surface?: string }>; errors: string[]; tab: { title?: string | null } };
    change: { status(name: string, value: unknown, surface?: string): Promise<void> };
    /** Runs a command of the page as the host runs a command of a view, and resolves with its result. */
    request(command: string, params: unknown): Promise<unknown>;
    /** The names of the exposure entries of the kind that the plugin of the view registered, in order. */
    registered(kind: "status" | "command" | "element"): string[];
  }
  /** The start values of the service of the plugin in the window (core docs/spec/plugins.md#services). */
  export function serviceStart(plugin: string, options?: { window?: string; project?: unknown }): { surface: string; params: null; origin: { directory: null }; project: unknown; section: null; dialog: null };
  export function openView(name: string, options: Record<string, unknown>): Promise<OpenedView>;
}
