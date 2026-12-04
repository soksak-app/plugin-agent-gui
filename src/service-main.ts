// The page of the service of agent-gui (ui/service.html): it builds the service of src/service.ts over the view bridge and registers
// agent-gui.show. A service presents nothing, so it registers no element (docs/spec/gui.md#service).
import { connect } from "./bridge";
import { startService } from "./service";

const page = connect("agent-gui service");
const service = startService({ port: page.port, failed: page.failed });
await Promise.all(Object.entries(service.commands).flatMap(([name, handler]) => [page.expose.command(name, handler), page.bridge.commands.register(name, handler)]));
