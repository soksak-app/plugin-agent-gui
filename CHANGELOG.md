# Changelog

[한국어](CHANGELOG.ko.md)

## Unreleased

- G83: The dependency of `plugin.json` on the agents plugin is `>=0.0.22`, the first agents version with `agents.session.draft` (A154) and `agents.session.respond` (A147), which the page calls.
- G82: The version is 0.0.8, for core `^0.0.76` and the agents plugin `>=0.0.22`, so the release run publishes the work since 0.0.7: the calls drawn with their errors, waits, refusals and permission requests (G37 to G43), the effort and the usage left (G44), the warnings of the screen (G45, G51), the history and the generation of the page (G47, G50), the answers of waits, sign-ins, addresses and forms (G52, G63, G65 to G70), the GUI drawn with the component kit of core (G54), the draft shared with the input line (G62), a screen that agents cannot read (G72, G73), a stuck line decided by events (G74), the take that a submit answers (G76) and the timer reasons (G75, G77). `engines.soksak` stays `^0.0.76`, which accepts core 0.0.76.
- G80: A push to main runs only the checks; a person starts a release with `gh workflow run release.yml -R soksak-app/plugin-agent-gui --ref main`.

## 0.0.7

- G34: The GUI is the tab overlay `agent-gui.gui` over the terminal tabs of claude-code and codex, shown and hidden by the toggle `GUI` that core draws in the head of the card, instead of a tab of its own. It lives as long as its tab, follows an agent that exits and starts again there, resumes a session in the same tab with `agents.session.resume {kind, session, cwd, home, tab}`, and the auto GUI shows it with `core.tab.overlay`. `agent-gui.show`, `agent-gui.resume.open`, the tab action, the TUI button, the tab state and the setting `terminalPlugin` are removed.
- G35: An interrupt of a turn is drawn as the row `중단됨` with its reason and the turn after it as `턴 중단됨`, not as a prompt of the person.
- G36: Version 0.0.7 is released, for core `^0.0.74` with the plugin API 0.0.74 and the agents plugin `>=0.0.21`.

## 0.0.6

- G30: After the agent of the terminal tab ended, the GUI tab reads nothing and shows no error; the ended line states the end and the conversation stays.
- G31: A refused `agents.session.clear` after a stop stops only the first line after it; later lines are submitted as before.
- G32: A change of the queue is written to the tab state at once, so a removed line does not come back after a reload, and a line sent again after a stuck one leaves the queue at its prompt.
- G33: Version 0.0.6 is released, for core `^0.0.72` with the plugin API 0.0.72 and the agents plugin `>=0.0.18`.

## 0.0.5

- G25: The first line after a stop clears the input line of the agent with `agents.session.clear` before its submit, so it is no longer joined to the prompt that the interrupt put back.
- G26: While the GUI tab is shown, an unread session of the followed tab is marked seen with `agents.session.seen`, so it does not stay `새 응답` in the agents list.
- G27: `agent-gui.show` and the auto GUI run in the service of the plugin in every window; the section `agent-gui.actions` and its sidebar set are removed.
- G28: A resume follows the terminal tab that `agents.session.resume` answers.
- G29: Version 0.0.5 is released, for core `^0.0.72` with the plugin API 0.0.72 and the agents plugin `>=0.0.18`.

## 0.0.4

- G23: The [GUI] button of the agent terminal tabs is the tab action `gui` of `plugin.json`, which core draws and runs whatever sidebars are chosen; the section no longer sets, clears or follows actions through the terminal plugin.
- G24: Version 0.0.4 is released, for core `^0.0.71` with the plugin API 0.0.71.

## 0.0.3

- G15: Every element with the attribute `hidden` takes no room, so a running agent shows no ended line and no empty error line.
- G16: A refused `agents.session.interrupt` hides `중지` only for the tab that refused it; a followed tab of a resumed session and an interrupt that succeeds show it again.
- G17: The conversation follows its end while the person keeps it there, also when the room under it changes and after a resume.
- G18: The input queue confirms a line that the agent takes joined to the prompt that an interrupt put back into its input line, so the line is no longer marked stuck.
- G19: The card of a wait reads `agents.session.choices` for every kind of wait and shows the choices of the screen also for a wait that names no call.
- G20: The GUI tab shows the title of the session that it follows, else the name of the agent, through `tab.title`.
- G21: The section clears the [GUI] action of a terminal tab whose agent ended with `<plugin>.action.clear`.
- G22: Version 0.0.3 is released, for core `^0.0.69` with the plugin API 0.0.69.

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
