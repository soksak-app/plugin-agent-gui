// Checks that every visible object of the GUI is drawn by a component (docs/spec/gui.md#components): only the component modules
// src/components*.ts create an element (createElement, the el helper, innerHTML, insertAdjacentHTML) or write a style, and no source writes a
// color of its own (a hex color, rgb(), hsl() or a named color): the colors are the theme tokens of core. Every finding names its file and
// line; the check fails until the site is drawn by a component.
//
//   node scripts/check-components.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = new URL("../src/", import.meta.url).pathname;
const COMPONENT = /^components.*\.ts$/u;
const CREATES = /\bcreateElement\(|\bcreateElementNS\(|(?<![.\w])el\(|\.innerHTML\s*=|\.outerHTML\s*=|\.insertAdjacentHTML\(/u;
const STYLES = /\.style\.[A-Za-z]+\s*=(?!=)|\.style\.setProperty\(|\.style\.cssText\s*=|setAttribute\(\s*["']style["']/u;
// A color of its own: a hex color, a color function or a named color in a stylesheet. transparent, currentColor and inherit name no color.
const COLORS = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|:\s*(red|green|blue|black|white|gray|grey|orange|yellow|purple|pink|brown)\b/u;
const comment = (line) => /^\s*(\/\/|\/\*|\*)/u.test(line);

const findings = [];
for (const file of readdirSync(SRC).filter((name) => name.endsWith(".ts")).sort()) {
  const component = COMPONENT.test(file);
  readFileSync(join(SRC, file), "utf8").split("\n").forEach((line, index) => {
    if (comment(line)) return;
    const where = `src/${file}:${index + 1}`;
    if (!component && CREATES.test(line)) findings.push(`${where}: creates an element outside a component module`);
    if (!component && STYLES.test(line)) findings.push(`${where}: writes a style outside a component module`);
    if (COLORS.test(line)) findings.push(`${where}: writes a color of its own; use a theme token`);
  });
}
if (findings.length > 0) {
  for (const finding of findings) console.error(finding);
  process.exit(1);
}
console.log("Component checks passed");
