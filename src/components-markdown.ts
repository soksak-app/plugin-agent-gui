// The component Markdown of agent-gui: the markdown of an answer and of a plan (docs/spec/gui.md#conversation), drawn as elements: fenced code, headings, lists, quotes, tables,
// rules and paragraphs, with inline code, strong, emphasis and links. Every text goes in as a text node, so no text becomes markup, and
// a link shows its address as its title without navigating.
import { el } from "./components-base";

const INLINE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)/gu;

/** The inline nodes of a line of text. */
export function inline(text: string): Node[] {
  const nodes: Node[] = [];
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > at) nodes.push(document.createTextNode(text.slice(at, match.index)));
    if (match[1] !== undefined) nodes.push(el("code", {}, match[2]));
    else if (match[3] !== undefined || match[4] !== undefined) nodes.push(el("strong", {}, ...inline(match[3] ?? match[4])));
    else if (match[5] !== undefined) nodes.push(el("em", {}, ...inline(match[5])));
    else nodes.push(el("span", { class: "link", title: match[7] }, ...inline(match[6])));
    at = match.index + match[0].length;
  }
  if (at < text.length) nodes.push(document.createTextNode(text.slice(at)));
  return nodes;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/gu, "").split("|").map((cell) => cell.trim());
const LIST = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/u;

/** The block elements of a markdown text. */
export function Markdown(text: string): HTMLElement {
  const root = el("div", { class: "md g-answer" });
  const lines = text.replace(/\r\n?/gu, "\n").split("\n");
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const fence = /^\s*(```|~~~)\s*([\w+-]*)/u.exec(line);
    if (fence !== null) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith(fence[1])) body.push(lines[index++]);
      index += 1;
      root.append(el("pre", { class: "code", "data-lang": fence[2] || null }, el("code", {}, body.join("\n"))));
      continue;
    }
    if (line.trim() === "") { index += 1; continue; }
    const heading = /^(#{1,6})\s+(.*)$/u.exec(line);
    if (heading !== null) {
      root.append(el(`h${Math.min(6, heading[1].length + 2)}` as "h3", {}, ...inline(heading[2])));
      index += 1;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/u.test(line)) { root.append(el("hr")); index += 1; continue; }
    if (line.trimStart().startsWith(">")) {
      const body: string[] = [];
      while (index < lines.length && lines[index].trimStart().startsWith(">")) body.push(lines[index++].trimStart().replace(/^>\s?/u, ""));
      root.append(el("blockquote", {}, Markdown(body.join("\n"))));
      continue;
    }
    if (line.includes("|") && index + 1 < lines.length && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/u.test(lines[index + 1])) {
      const head = cells(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lines[index].includes("|") && lines[index].trim() !== "") rows.push(cells(lines[index++]));
      root.append(el("table", {}, el("thead", {}, el("tr", {}, ...head.map((cell) => el("th", {}, ...inline(cell))))), el("tbody", {}, ...rows.map((row) => el("tr", {}, ...row.map((cell) => el("td", {}, ...inline(cell))))))));
      continue;
    }
    const list = LIST.exec(line);
    if (list !== null) {
      const ordered = /\d/u.test(list[2]);
      const items = el(ordered ? "ol" : "ul");
      while (index < lines.length) {
        const entry = LIST.exec(lines[index]);
        if (entry === null) {
          // A line indented under an entry continues it.
          if (/^\s{2,}\S/u.test(lines[index]) && items.lastElementChild !== null) {
            items.lastElementChild.append(" ", ...inline(lines[index].trim()));
            index += 1;
            continue;
          }
          break;
        }
        const check = /^\[([ xX])\]\s+(.*)$/u.exec(entry[3]);
        items.append(check === null ? el("li", {}, ...inline(entry[3])) : el("li", { class: check[1] === " " ? "task" : "task done" }, check[1] === " " ? "☐ " : "☑ ", ...inline(check[2])));
        index += 1;
      }
      root.append(items);
      continue;
    }
    const body: string[] = [];
    while (index < lines.length && lines[index].trim() !== "" && !/^(#{1,6}\s|\s*```|\s*~~~|\s*>)/u.test(lines[index]) && !LIST.test(lines[index])) body.push(lines[index++]);
    const paragraph = el("p");
    body.forEach((part, at) => {
      if (at > 0) paragraph.append(el("br"));
      paragraph.append(...inline(part));
    });
    root.append(paragraph);
  }
  return root;
}
