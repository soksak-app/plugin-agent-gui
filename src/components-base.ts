// The base of the component set of agent-gui (docs/spec/gui.md#components): the helper with which its own shapes build their elements.
// Every text goes in as a text node, so no text of a session becomes markup. Only the component modules src/components*.ts create elements
// (scripts/check-components.mjs).

type Attributes = Record<string, string | number | boolean | null | undefined>;

/** An element of the tag with the class, the attributes and the children; a text child becomes a text node. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Attributes = {}, ...children: Array<Node | string | null | undefined | false>): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name === "class") element.className = String(value);
    else element.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    element.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return element;
}
