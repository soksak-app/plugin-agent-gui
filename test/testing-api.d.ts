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
  }
  export function openView(name: string, options: Record<string, unknown>): Promise<OpenedView>;
}
