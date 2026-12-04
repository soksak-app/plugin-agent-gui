// The view test host of the plugin API release that package.json pins (core docs/spec/native-surfaces.md#view-surfaces); only the members
// that the tests use are declared.
declare module "@soksak/plugin-api/testing" {
  export interface OpenedView {
    load(url: URL): Promise<unknown>;
    settled(): Promise<void>;
    close(): Promise<void>;
    /** Each call of the view in order. */
    calls: Array<{ command: string; params: any }>;
    /** What the test host observed: the commands that ran with their surface, and the error lines of the view. */
    observed: { commands: Array<{ name: string; params: any; surface?: string }>; errors: string[] };
    change: { status(name: string, value: unknown, surface?: string): Promise<void> };
  }
  export function openView(name: string, options: Record<string, unknown>): Promise<OpenedView>;
}
