// The stylesheet of the own shapes of agent-gui (docs/spec/gui.md#components): the frame, the bubbles, the call line, the code block, the
// sub line, the system row, the turn rule, the wait card and the footer, the shapes that the view component kit of core does not have. The
// kit styles its own components. Every color, radius, border width, font and size here is a theme token that core sets on the root of the
// view (window.sokTheme.tokens); a tint mixes a token with transparent. No color is written here (scripts/check-components.mjs). A token
// that the view may not receive (--bg4, --bg1, --fg2, --font-mono) falls back to a mix of the tokens that it receives, and to the generic
// mono family for the code font.
//
// Text layout (docs/spec/gui.md#text-layout): a label, a verb, a time, a count, a badge and a button keep one line and do not shrink; a
// target, a title and a path take one line and end in an ellipsis; a content wraps by word in the column right of its label; code, a
// command, an output and a diff keep their lines in the mono font and scroll sideways. Under 360 points a system row stacks its label over
// its text, and a call line hides its time.
import { el } from "./components-base";

const CSS = `
html, body { height: 100%; margin: 0; }
body { background: var(--card); }
[hidden] { display: none !important; }
.g-surface { height: 100%; }
.g-surface > .set-surface { height: 100%; }
.g-frame { display: flex; flex-direction: column; height: 100%; background: var(--card); }
.g-head { display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 12px; border-bottom: var(--bw) solid var(--rule); flex: none; }
.g-head > * { flex: none; }
.g-head__title { flex: 1 1 auto; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 650; font-size: calc(var(--size) * 14 / 13); color: var(--fg); }
.g-lines { flex: none; display: flex; flex-direction: column; }
.g-lines > * { padding: 6px 12px; border-bottom: var(--bw) solid var(--rule); }
.g-body { flex: 1; display: flex; min-height: 0; }
.g-conv { flex: 1; min-width: 0; overflow: auto; container-type: inline-size; }
.g-column { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.g-panel { width: 300px; flex: none; border-left: var(--bw) solid var(--rule); padding: 12px; overflow: auto; box-sizing: border-box; }
.g-row { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.g-bubble { max-width: 86%; border-radius: var(--r); padding: 8px 12px; box-sizing: border-box; }
.g-bubble--person { align-self: flex-end; background: color-mix(in srgb, var(--rail) 22%, var(--card)); border: var(--bw) solid color-mix(in srgb, var(--rail) 45%, transparent); border-bottom-right-radius: 3px; }
.g-bubble--agent { align-self: flex-start; background: var(--bg4, color-mix(in srgb, var(--fg) 6%, var(--card))); border: var(--bw) solid var(--edge); border-bottom-left-radius: 3px; }
.g-bubble__source { align-self: flex-end; }
.g-answer p { margin: 4px 0; }
.g-answer ul, .g-answer ol { margin: 4px 0; padding-left: 18px; }
.g-answer code { font: calc(var(--size) * 12 / 13) var(--font-mono, ui-monospace, monospace); background: var(--bg4, color-mix(in srgb, var(--fg) 6%, var(--card))); padding: 1px 5px; border-radius: 4px; }
.g-answer pre { background: var(--bg); border: var(--bw) solid var(--rule); border-radius: 7px; padding: 7px 10px; overflow-x: auto; }
.g-answer pre code { background: none; padding: 0; white-space: pre; }
.g-answer :not(pre) > code { overflow-wrap: anywhere; }
.g-answer table { border-collapse: collapse; }
.g-answer td, .g-answer th { border: var(--bw) solid var(--rule); padding: 2px 6px; }
.g-answer blockquote { margin: 4px 0; padding-left: 10px; border-left: 2px solid var(--edge); color: var(--fg2, color-mix(in srgb, var(--fg) 72%, var(--card))); }
.g-answer .link { text-decoration: underline; overflow-wrap: anywhere; }
.g-call { display: flex; align-items: center; gap: 8px; min-width: 0; }
.g-call > * { flex: none; white-space: nowrap; }
.g-call__target { flex: 1 1 auto; min-width: 0; overflow: hidden; }
.g-call__target > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0; }
.g-code-block { margin-left: 12px; background: var(--bg); border: var(--bw) solid var(--rule); border-radius: 7px; padding: 7px 10px; overflow-x: auto; }
.g-mono { font: calc(var(--size) * 12 / 13) / 1.45 var(--font-mono, ui-monospace, monospace); white-space: pre; color: var(--fg2, color-mix(in srgb, var(--fg) 72%, var(--card))); margin: 0; }
.g-diff__add { color: var(--ok); }
.g-diff__del { color: var(--no); }
.g-diff__note { color: var(--muted); }
.g-sub { margin-left: 12px; padding: 6px 10px; border-radius: 7px; }
.g-sub--err { background: color-mix(in srgb, var(--no) 8%, transparent); }
.g-text { white-space: pre-wrap; overflow-wrap: break-word; color: var(--fg); margin: 0; }
.g-sys { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.g-sys > :first-child { flex: none; white-space: nowrap; }
.g-sys > .g-text, .g-sys > .g-answer { flex: 1 1 auto; min-width: 0; }
.g-sys > .set-btn { flex: none; }
.g-turn { text-align: center; border-top: var(--bw) dashed var(--rule); padding-top: 6px; }
.g-rows { display: flex; flex-direction: column; gap: 6px; }
.g-older { align-self: center; }
.g-empty { text-align: center; padding: 8px; }
.g-wait { border: var(--bw) solid color-mix(in srgb, var(--focus) 55%, transparent); border-radius: var(--r); padding: 10px; }
.g-wait > .set-group { margin: 0; }
.g-choice { display: flex; align-items: center; gap: 12px; padding: 10px 14px; }
.g-choice + .g-choice { border-top: var(--bw) solid var(--edge); }
.g-choice__text { flex: 1 1 auto; min-width: 0; margin: 0; white-space: normal; overflow-wrap: break-word; font-weight: 600; color: var(--fg); }
.g-choice > .set-btn { flex: none; }
.g-choice__body { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.g-link { display: flex; align-items: center; gap: 8px; min-width: 0; margin: 6px 0; }
.g-link > :first-child { flex: 1 1 auto; min-width: 0; }
.g-link > .set-btn { flex: none; }
.g-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.g-foot { border-top: var(--bw) solid var(--rule); padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; flex: none; }
.g-status { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.g-status > * { flex: none; white-space: nowrap; margin: 0; }
.g-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.g-composer { display: flex; flex-direction: column; gap: 4px; }
.g-compose { display: flex; gap: 8px; align-items: flex-end; }
.g-compose > :first-child { flex: 1; min-width: 0; }
.g-compose > .set-btn { flex: none; }
/* The field grows with its text up to ten lines and then scrolls; it takes no resize grip, because WebKit draws the grip of a scrolling text
   area twice. */
.g-compose textarea { resize: none; max-height: calc(var(--size) * 1.45 * 10 + var(--space-1, 4px) * 2); }
@container (max-width: 359px) {
  .g-sys { flex-direction: column; align-items: stretch; gap: 4px; }
  .g-sys > :first-child { align-self: flex-start; }
  .g-call__time { display: none; }
}
@container (max-width: 259px) {
  .g-call__result { display: none; }
}
`;

/** Styles: the style element of the own shapes of agent-gui, which the page puts in the head of its document once. */
export function Styles(): HTMLStyleElement {
  return el("style", { "data-agent-gui": "" }, CSS);
}
