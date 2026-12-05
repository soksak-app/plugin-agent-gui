// Checks that no source decides by time where an event decides (docs/spec/gui.md#timers): every setTimeout, setInterval and
// requestAnimationFrame of src/, and every loop that compares a time, carries a reason in the comment block directly above it. The reason
// is one of three, with the event that it stands on:
//
//   // timer: coalesce after <event>: ...      a coalesce or a delay after an event, such as the edits of a field
//   // timer: bound of <event>: ...            an upper bound of the wait for an event that may not come
//   // timer: time input since <event>: ...    the time itself is the input, such as the elapsed time since the start of a turn
//
// A timer without a reason, or with another word, is a finding with its file and line; the check fails until the site waits for an
// event or names its reason.
//
//   node scripts/check-timers.mjs [folder]
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("../", import.meta.url).pathname;
const SRC = process.argv[2] ?? join(ROOT, "src");
const TIMER = /\b(setTimeout|setInterval|requestAnimationFrame)\s*\(/u;
// A loop whose head compares a time: a while or a for whose condition reads a clock.
const TIME_LOOP = /\b(while|for)\s*\(.*\b(Date\.now|performance\.now|now)\s*\(/u;
const REASON = /^\s*\/\/\s*timer:\s*(coalesce after|bound of|time input since)\s+[^:\s][^:]*:\s*\S/u;
const comment = (line) => /^\s*(\/\/|\/\*|\*)/u.test(line);

const files = (folder) => readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? files(join(folder, entry.name)) : /\.(ts|mjs|js)$/u.test(entry.name) && !entry.name.endsWith(".d.ts") ? [join(folder, entry.name)] : []);

const findings = [];
for (const file of files(SRC).sort()) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (comment(line)) return;
    const timer = TIMER.exec(line)?.[1] ?? (TIME_LOOP.test(line) ? "a loop that compares a time" : null);
    if (timer === null) return;
    // The comment block directly above the line.
    let reason = false;
    for (let at = index - 1; at >= 0 && comment(lines[at]); at -= 1) if (REASON.test(lines[at])) reason = true;
    if (!reason) findings.push(`${relative(ROOT, file)}:${index + 1}: ${timer} without a reason; wait for an event, or name the reason above it as "// timer: coalesce after <event>: ...", "// timer: bound of <event>: ..." or "// timer: time input since <event>: ..."`);
  });
}
if (findings.length > 0) {
  for (const finding of findings) console.error(finding);
  process.exit(1);
}
console.log("Timer checks passed");
