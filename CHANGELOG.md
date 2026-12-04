# Changelog

[한국어](CHANGELOG.ko.md)

## 0.0.2

- G13: The ended line offers `재개`, which runs `agent-gui.resume`: it resumes the session of the last meta values with `agents.session.resume` and follows the terminal tab that shows the returned owned session; the tab state keeps the followed tab, and the replay fixture holds the home of the meta values.
- G9: The GUI tab runs the session commands of the agents plugin by name, which core 0.0.69 serves from the section of the agents plugin.
- G12: The section sets the [GUI] action and follows `<plugin>.actions` on the surface of each agent tab, through `runtime.command.run` and `runtime.status.watch` with the surface of the tab.
- G14: Version 0.0.2 is released, for core `^0.0.69` with the plugin API 0.0.69.

## 0.0.1

- G1: The plugin is `agent-gui` of the package `soksak-plugin-agent-gui`, with the current manifest, TypeScript sources, an esbuild bundle and vitest tests.
- G2: A GUI tab follows the session of its terminal tab through `agents.session.read` and `agents.session.meta`, reads again at each change of `core.grid` or `agents.session.list`, and serves `agent-gui.show` and `agent-gui.tui` with the status `agent-gui.view`. It sets the action `agent-gui.show` on each agent tab through the terminal plugin of `terminalPlugin` and opens the GUI tab of a pressed one.
- G3: The conversation draws every item kind of the session: prompts, markdown answers, thinking, calls by kind with diffs and outputs, groups, subagents, background task notices, messages, turns and system rows, and keeps the rows that did not change.
- G4: The status line shows the program state with the elapsed time of the turn, the context meter, the background tasks, the mode and the model, and the input sends lines through the input queue with chips for each line and for the prompts that the agent queued.
- G10: The section `agent-gui.actions`, in a default right window sidebar set, lists the agent tabs, serves `agent-gui.show`, sets the [GUI] action on each agent tab of `core.grid` and follows the presses of `<plugin>.actions` of each tab; the GUI tab no longer sets actions.
- G5: The session panel right of the conversation shows the values of `agents.session.meta` as folding cards, and `agent-gui.panel` shows or hides it.
- G6: The card of a wait shows a permission request, a question or a plan approval with the choices of `agents.session.choices`, answers with `agent-gui.answer`, and sends another wait to the terminal tab.
- G7: The GUI tab writes its draft, panel, scroll place and queue to its tab state and shows them again after a restart, marks prompts typed in the terminal tab, shows the end of the agent and of the terminal tab, follows the tab again when an agent returns, and reads again from `다시 읽기`.
- G8: The settings `autoClaude` and `autoCodex` open the GUI tab of a terminal tab when that agent starts in it.
- G11: The button `중지` beside the input runs `agent-gui.stop`, which calls `agents.session.interrupt {tab}`; a refusal hides it.
