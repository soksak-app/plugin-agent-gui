// The texts of the agents plugin and of core as the GUI shows them to the person (docs/spec/gui.md#following): a refusal names a terminal
// tab by its identifier, such as tab tab-74sfpj or surface tab-74sfpj, which is no name that the person knows; the GUI names it as this tab.

/** A text of a refusal for the person: each terminal tab that it names by its identifier becomes this tab. */
export function forPerson(text: string): string {
  return text.replace(/\btab (?!overlay\b)[A-Za-z0-9_-]+/gu, "this tab").replace(/(?<![\w-])tab-[a-z0-9]+(?![\w-])/gu, "this tab");
}
