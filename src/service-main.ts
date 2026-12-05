// The page of the service of agent-gui (ui/service.html): it builds the service of src/service.ts over the view bridge. A service
// presents nothing, so it registers no element, and it serves no command (docs/spec/gui.md#service).
import { connect } from "./bridge";
import { startService } from "./service";

const page = connect("agent-gui service");
startService({ port: page.port, failed: page.failed });
