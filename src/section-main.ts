// The page of the section agent-gui.actions (ui/actions.html): it builds the section of src/section.ts over the view bridge and registers
// agent-gui.show and its elements (docs/spec/gui.md#section).
import { connect, register } from "./bridge";
import { startSection } from "./section";

const page = connect("agent-gui.actions");
const root = document.body;
const section = startSection({ port: page.port, root, failed: page.failed });
await register(page, root, section.commands, ["agent-gui.actions.open"]);
