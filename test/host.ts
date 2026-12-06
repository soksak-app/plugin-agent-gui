// The test host of the pages: the window of jsdom, with the ResizeObserver that the window of the application has and jsdom lacks. The
// kit of core observes the width of a field of several lines; jsdom lays out nothing, so the observer takes its targets and reports
// nothing, as the test host of core does.
if (typeof window !== "undefined" && typeof window.ResizeObserver !== "function") {
  window.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}
