// Checks that no source decides by time where an event decides (docs/spec/gui.md#timers): every setTimeout, setInterval and
// requestAnimationFrame of src/, and every loop whose condition compares a time, carries a reason in the comment block directly above it,
// in the form that core holds its timers to. The reason is one of three, with the event that it stands on, and has at least ten
// characters:
//
//   // timer after <event>: ...    a coalesce or a delay after an event, such as the edits of a field
//   // timer bound <event>: ...    an upper bound of the wait for an event that may not come
//   // timer clock <event>: ...    the time itself is the input, such as the elapsed time since the start of a turn
//
// A timer without a reason is a finding with its file and line, and so is a comment that opens with the word timer in another form; the
// check fails until the site waits for an event or names its reason.
//
//   node scripts/check-timers.mjs [folder]
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("../", import.meta.url).pathname;
const SRC = process.argv[2] ?? join(ROOT, "src");
const TIMER = /\b(setTimeout|setInterval|requestAnimationFrame)\s*\(/u;
const CLOCK = /\b(Date\.now|performance\.now|now)\s*\(/u;
const REASON = /^\s*\/\/\s*timer (after|bound|clock) [^:\s][^:]*: .{10,}$/u;
// A comment that opens as a reason, the word timer and a colon, with or without a kind, and is no reason: a reason in another form.
const MARKER = /^\s*\/\/\s*timer(?:\s+(?:after|bound|clock|port)\b[^:]*)?:/iu;

/** The condition of a while or a for that opens on the line, or null: the text inside its parentheses, for a for its middle part. */
function condition(line) {
  const head = /\b(while|for)\s*\(/u.exec(line);
  if (head === null) return null;
  let depth = 1, at = head.index + head[0].length;
  const start = at;
  for (; at < line.length && depth > 0; at += 1) {
    if (line[at] === "(") depth += 1;
    else if (line[at] === ")") depth -= 1;
  }
  const inside = line.slice(start, depth === 0 ? at - 1 : at);
  if (head[1] === "while") return inside;
  const parts = inside.split(";");
  return parts.length === 3 ? parts[1] : "";
}
const comment = (line) => /^\s*(\/\/|\/\*|\*)/u.test(line);

const files = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? files(join(folder, entry.name)) : /\.(ts|mjs|js)$/u.test(entry.name) && !entry.name.endsWith(".d.ts") ? [join(folder, entry.name)] : []);

const findings = [];
for (const file of files(SRC).sort()) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (MARKER.test(line) && !REASON.test(line)) {
      findings.push(`${relative(ROOT, file)}:${index + 1}: timer marker without the form "// timer after|bound|clock <event>: <reason>": ${line.trim()}`);
      return;
    }
    if (comment(line)) return;
    const timer = TIMER.exec(line)?.[1] ?? (CLOCK.test(condition(line) ?? "") ? "a loop that compares a time" : null);
    if (timer === null) return;
    // The comment block directly above the line.
    let reason = false;
    for (let at = index - 1; at >= 0 && comment(lines[at]); at -= 1) if (REASON.test(lines[at])) reason = true;
    if (!reason) findings.push(`${relative(ROOT, file)}:${index + 1}: ${timer} without a reason; wait for an event, or name the reason above it as "// timer after <event>: ...", "// timer bound <event>: ..." or "// timer clock <event>: ..."`);
  });
}
if (findings.length > 0) {
  for (const finding of findings) console.error(finding);
  process.exit(1);
}
console.log("Timer checks passed");
