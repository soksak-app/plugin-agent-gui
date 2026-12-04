// Small helpers that build the elements of the page. Every text goes in as a text node, so no text of a session becomes markup.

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

/** Marks a control with its declared command, its fixed parameters and its element name (core docs/spec/exposure.md#user-interface). */
export function control<E extends HTMLElement>(element: E, command: string, expose: string, params?: Record<string, unknown>): E {
  element.dataset.command = command;
  element.dataset.expose = expose;
  if (params !== undefined && Object.keys(params).length > 0) element.dataset.params = JSON.stringify(params);
  return element;
}
