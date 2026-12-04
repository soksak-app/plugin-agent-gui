# Features

[한국어](features.ko.md)

Items use the states `[ ]` waiting, `[~]` active, `[o]` complete, `[!]` held and `[-]` closed.

- [o] G1 — P1: The plugin `agent-gui` loads in current core: a tab surface follows one agent terminal tab, and its logic is TypeScript modules with tests ([gui](spec/gui.md)). Input: the manifest `plugin.json`, the sources of `src/` and the recorded session `test/fixtures/session-replay.json`. Expected: `plugin.json` declares the id `agent-gui`, a tab surface with the parameter `tab`, `requires` `terminal`, the setting `terminalPlugin` and the dependency on the agents plugin; the input queue, the call summaries, the diffs and the subagent progress are modules of `src/` with tests on the recorded session; `make test` and `make check` run. Red: a manifest with the field `entry` is refused by the manifest reader with `plugin.json: unknown field entry`. Verified: `make test` (25 tests) and `make check` pass.
- [ ] G2 — P1: A GUI tab pairs with an agent terminal tab in the same card and follows its session through the agents exposure; [TUI] selects the terminal tab, and `agent-gui.show {tab}` opens or selects the GUI tab of a terminal tab.
- [ ] G3 — P1: The conversation of the GUI tab draws every item kind of the session, in pages for a large session, with an element name on each row.
- [ ] G4 — P1: The status line and the input of the GUI tab: the program state, the elapsed time and tokens of the turn, the context meter, the queue chips and the input through the input queue.
- [ ] G5 — P2: The session panel: environment, context, connectors, written files, pull requests, background tasks and goals as folding cards, a section that the agent does not report hidden.
- [ ] G6 — P1: The cards of a wait: permission, question and plan approval answered with `agents.session.answer`, and a wait that the GUI cannot answer sent to the terminal tab in one press.
- [ ] G7 — P2: The switch between the GUI and the terminal tab keeps the scroll place, the draft and the panel state, shows the lines typed in the terminal tab, and shows the end of the program and its return.
- [ ] G8 — P2: The terminal tab of an agent offers [GUI], which runs `agent-gui.show`, through a tab action that the terminal plugin exposes.
