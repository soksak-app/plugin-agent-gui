# Agent GUI

[한국어](gui.ko.md)

A GUI tab draws the conversation of an agent session that runs in a terminal tab, and stands beside that tab in the same card. The terminal stays the only writer of the session: the GUI reads the session through the exposure of the agents plugin and types into it through the same exposure. The GUI reads no session file and no folder of an agent.

## Manifest

The plugin `agent-gui` (package `soksak-plugin-agent-gui`) declares:

- a tab surface, the view page `ui/gui.html`, whose tab takes the parameter `tab`: the terminal tab that it pairs with;
- the tab action `gui` with the label `GUI` on the terminal tabs that run an agent app, which core draws and runs ([tab action](#tab-action));
- the service, the view page `ui/service.html` without presentation that each window that loads the plugin runs ([service](#service));
- `requires` `["terminal"]` and the setting `terminalPlugin` of the category `terminal`, the terminal plugin whose tabs a GUI tab pairs with;
- `dependencies` `{"@soksak/plugin-agents": ">=0.0.19"}`, the release that gives an interrupt as a system item, because a view runs only the declared commands and statuses of a plugin that its own plugin lists there, as the view surfaces of core state. The GUI uses `agents.session.read`, `agents.session.meta`, `agents.session.submit`, `agents.session.choices`, `agents.session.answer`, `agents.session.interrupt`, `agents.session.clear`, `agents.session.resume`, `agents.session.seen` and the status `agents.session.list`. It runs them without a surface: core runs a command of a dependency on the service of that plugin when the service registered it, and otherwise on a surface of that plugin that registered it; the agents plugin registers them in its service.

## Data

Every value comes from the agents plugin:

- `agents.session.read {tab, from?, count?}` gives a page `{tab, kind, session, title, total, from, next, items, tools}`. An item is a prompt (`user`), an answer (`text`), a thinking block (`thinking`), a call (`tool`, whose call is `tools[id]`), the end of a turn (`turn`), a system row (`system` with its `subtype`) or a message of another session (`message`).
- `agents.session.meta {tab}` gives the values of the status line: the model, the permission mode, the context tokens, the background tasks, the prompts that the agent queued and the open turn.
- `agents.session.submit {tab, text}` types one line into the session.
- `agents.session.choices {tab}` gives the choices `{index, text, current}` that the screen of a waiting program shows, and `agents.session.answer {tab, index, text?}` picks one ([wait](#wait)).
- `agents.session.interrupt {tab}` interrupts the turn of the session ([stop](#stop)).
- `agents.session.clear {tab}` empties the input line of the agent, such as the prompt that an interrupt put back there ([input queue](#input-queue)).
- `agents.session.seen {tab}` marks the session of the tab seen in the list of the agents plugin ([seen](#seen)).

`src/session.ts` reads these replies and refuses a reply that lacks the members the GUI draws.

## Pairing

A GUI tab names its terminal tab in its parameter `tab` and stands in the card of that tab (`src/pairing.ts`):

- `agent-gui.show {tab}` opens the GUI tab of the terminal tab with `core.layout.open {card, plugin: "agent-gui", params: {tab}}` in the card that holds the terminal tab. That command selects the tab of the plugin with the same params when the window has one, so a terminal tab has one GUI tab, and a second show selects it. The tab must be a tab of the terminal plugin of the setting `terminalPlugin`: a tab that the window does not hold, a tab of another plugin and an empty setting are refused. It returns `{tab}` of the GUI tab.
- `agent-gui.tui` selects the terminal tab with `core.layout.select {tab}`. The button `TUI` of the header (element `agent-gui.tui`) runs it.

Every GUI tab registers these commands, and the [service](#service) registers `agent-gui.show` too, so it runs in every window that loads the plugin, with no GUI tab open. The [tab action](#tab-action) needs neither: core opens the GUI tab from the declaration.

## Service

The plugin declares the service `{"page": "ui/service.html"}` (`src/service.ts`, `src/service-main.ts`): a view of the plugin without presentation that core runs once in each window that loads the plugin, from the start of the window or the load of the plugin until the plugin is disabled or removed or the window closes, whatever the layout, the sidebars and the sidebar sets of the application. Its surface is `service/<window>/agent-gui`. It serves `agent-gui.show`, so the command runs with no GUI tab open, and a request without a surface takes the service. It watches `core.grid` and runs the [auto GUI](#auto-gui) on its values. It draws nothing, registers no element and sends nothing to the terminal plugin.

The plugin has no section and no sidebar set: the list of agent tabs with a `GUI` button that a section showed before is the [tab action](#tab-action) that core draws on each agent tab, and the command and the auto GUI that the section ran are capabilities of the plugin, so they belong to the service and do not depend on a sidebar that shows the section.

## Tab action

`plugin.json` declares a tab action, the member `tabActions` of the manifest of core, which core draws and runs:

```json
"tabActions": [{ "id": "gui", "label": "GUI", "on": { "category": "terminal", "apps": ["claude-code", "codex"] }, "open": { "params": { "tab": "$tab" } } }]
```

Core draws the button `GUI` (element `core.tab.action` with `{tab, action: "agent-gui.gui"}`) on every tab of a plugin of the category `terminal` whose program state names `claude-code` or `codex`, and a press runs `core.tab.action {tab, action}`, which runs `core.layout.open {card, plugin: "agent-gui", params: {tab}}` in the card of that tab. That opening selects the GUI tab of the terminal tab when the card has it and adds it otherwise, as `agent-gui.show` does. The button exists whenever its tab runs an agent app, whatever sidebars the application or the person chose and with no page of this plugin running, and it leaves the tab when the program of the tab leaves the agent app, such as after the agent exited to the shell. The apps of `on.apps` are the agent apps of the [auto GUI](#auto-gui) (`AGENT_APPS` of `src/auto-gui.ts`).

The declaration names the category, not a plugin, so the button shows on the agent tabs of every terminal plugin, and the GUI tab follows the tab that its parameter names, whose plugin the setting `terminalPlugin` does not limit. The setting limits `agent-gui.show` and the auto GUI.

The button `TUI` of the header of the GUI tab returns to the terminal tab ([pairing](#pairing)).

## Auto GUI

The settings page `agent-gui` holds a switch for each agent app in the section `자동 GUI`: `autoClaude` for `claude-code` and `autoCodex` for `codex`, both off by default. The [service](#service) reads the settings when a tab of `core.grid` starts an agent app: when the switch of that app is on, it opens the GUI tab of the tab as `agent-gui.show` does, which selects it. It opens it once for each start: a later value with the same agent opens nothing, and a new start after the program of the tab left the agent app opens it again. The agent tabs of the first value that the service sees were started before it and open nothing, so a reload of the window or of the service does not open GUI tabs.

## Following

A GUI tab follows the session of its terminal tab (`src/follow.ts`). It watches two statuses: `core.grid`, which holds the terminal tab with its program state, and `agents.session.list`, whose row of the tab changes when the agents plugin reads a new record of the session. A change of the program state, of the presence of the tab or of the row reads the session again; the same value reads nothing. While a read runs, a change makes one more read after it. The agents plugin follows only a tab whose program is an agent app (`claude-code`, `codex`) and refuses the read of another tab, so the GUI reads nothing while the terminal tab runs none, such as after the agent exited to the shell.

The first read asks `agents.session.read {tab, from: 0, count: 1}` for the session and its total, then loads the last 200 items. A read again starts at the end of the loaded items, or at the first loaded call that was still running, so a call that ended is drawn with its result; a page of the agents plugin holds every running call. A read with another session, such as after a clear, or with a total below the loaded items starts over from the last 200 items of the new session. `agent-gui.older` loads the 200 items before the first loaded item. After the items the GUI reads `agents.session.meta {tab}`. A refused read shows its text in the error line under the header until a read succeeds. A read that ends while the terminal tab runs no agent app, such as one that the end of the agent refused with `tab <tab> runs no agent of a known kind`, shows no error: the ended line states the end ([switch](#switch)), and the conversation stays as it was read last.

The header shows the title of the session and the program state of the terminal tab: `작업 중`, `응답 필요`, `대기`, `오류`, `에이전트 끝남` for a tab whose program is no agent app or that has no program state ([switch](#switch)), and `터미널 탭 없음` when the window no longer holds the tab. The status `agent-gui.view` holds `{tab, paired, session, title, program, from, total, queue, wait, panel, error}`.

The tab of the GUI tab shows the title of the session that it follows through the tab report `tab.title`: the title of the session, else the name of the agent app of the terminal tab (`Claude Code`, `Codex`), without control characters and cut to 256 characters. The GUI sends a title when it changes and none while it knows neither, so the tab keeps its name until then.

## Seen

The agents plugin marks a session unread when its turn ends while its terminal tab is not the shown tab of its card, and the row of the tab in `agents.session.list` holds `unread`. The GUI tab stands in that card, so while the person reads the session in the GUI tab the terminal tab is hidden and each answer leaves the session unread. The GUI tab therefore marks it seen: while the GUI tab is the shown tab of its card (`active` of its own tab in `core.grid`, the tab of the surface of its start values) and the row of the tab that it follows holds `unread` true, it calls `agents.session.seen {tab}`. It calls once for each unread value: a value that is still unread calls nothing again, and the next unread value after a read one, such as the end of the next turn, calls again. A GUI tab that becomes shown marks an unread session at once, and a hidden GUI tab marks nothing. A [resume](#resume) to another tab marks the session of that tab when it is unread. A refusal goes to the error log of the view with `agents.session.seen: <text>`.

## Conversation

The conversation draws one row for each item, with the element name `agent-gui.row` and `data-kind` (`src/rows.ts`, `src/conversation.ts`):

- **Prompt** (`user`): the text of the person; a command such as `/compact` as a chip with its arguments; a shell line as `! <line>`; the count of its images.
- **Answer** (`text`): markdown, drawn as elements: fenced code, headings, lists with check marks, quotes, tables, rules and paragraphs, with inline code, strong, emphasis and links, whose address is their title. A text is never markup.
- **Thinking**: folded, with its time.
- **Call** (`tool`): the line `<mark> <object> <verb>` with the short result and the time of the call ([calls](#calls)), `data-tool` with the kind and `data-state` with the state. The verb follows the kind and the state, such as `명령 실행 중`, `편집함` and `편집함 · 실패`. Under the line, by kind: the command and its output for a shell call; the path and the diff for a write; the path for a read; the type, the background mark, the calls, the tokens, the time and the model of a subagent, with the last call of a running one, its instruction and its result folded ([subagents](#subagents)); the list of a todo call; the plan as markdown; the questions, the options and the answer of a question; the receiver and the text of a sent message; the server and the tool of an MCP call with its input and result folded; and the folded result of a search, a web call, a skill or another tool. A failed call shows its error text. An output longer than 12 lines shows its first 12 lines and folds the rest.
- **Group**: consecutive reads and searches that ended well form one folded row, `파일 N개 읽음 · 검색 M회`; an empty thinking block between them does not break the group. A call whose `parent` is a subagent call is drawn in the row of that subagent, not as a row.
- **Message** (`message`): a message of another session, with `←`, its name and its folder, and the message that its report answers; a message that the session sends is the call of kind `message` with `→` and its receiver.
- **Interrupt** (`system` with `subtype` `interrupt`, `data-kind` `interrupt`): the end of a turn that an interrupt stopped, `중단됨` with its reason: `사람이 중단했다` for the reason `interrupted`, which the person gives with Escape in the terminal tab or with [`agent-gui.stop`](#stop), else the reason that the agent gives, as it gives it; `data-reason` holds the reason. The agents plugin gives an interrupt as this item, so it is never a prompt of the person: the text that the agent wrote for it is not the line of a person. A call that the interrupt stopped has the state `stopped` and the verb `중단됨`.
- **Turn**: `턴 완료` with the time of the turn, and `턴 중단됨` for the turn that the interrupt before it stopped; `data-end` holds `end` or `interrupt`.
- **System**: a background task notice `백그라운드 작업 완료`, `실패` or `중단됨` with its summary; a compaction with its tokens before and after; a recap; a command output without the control sequences of a terminal; an error and a hook error; a scheduled run; a goal; the start and end of the plan mode; a request of the application; the delivery of a sent message.

A row has a key that stays while its item stays: the identifier of its prompt, answer, call or message, the identifier of the first call of a group, or the index of its item. A redraw builds again only the rows whose content changed and keeps the element of every other row, so a folded block that the person opened stays open. The view follows the end of the conversation while the person keeps it there: a scroll of the person that ends within 24 points of the end follows it, a scroll above that stops following, and the GUI decides it from nothing else. While it follows, each draw of the page, after the rows and the lines under the conversation, and each change of the size of the conversation, such as the card of a wait that takes room, scroll to the end; a new pairing, such as after a [resume](#resume), follows the end again, and the saved place of a restored tab ([switch](#switch)) stops following. While the first loaded item is not the first item of the session, the button `이전 항목 N개 더 보기` (element `agent-gui.older`) stands above the rows and runs `agent-gui.older` ([following](#following)).

## Calls

A call has a short result that states only what its result holds (`src/summaries.ts`): the line count of a read, `+added −removed` of a write, the match count of a search, the output line count of a shell command or `백그라운드` for a command that runs in the background. A call without such a count, or one that still runs, has no summary.

The diff of a writing call is its structured patch, numbered from the start of each hunk, with the note lines of the patch such as a missing final newline. A call without a patch shows the change from its old to its new text, the common lines at the start and the end kept as context, or the content that it wrote as added lines.

## Subagents

A subagent call shows its type, its description and whether it runs in the background (`src/subagents.ts`). The count of its calls and its tokens come from its result; while it runs, the count is the number of calls of the page whose `parent` is the call, and its last call is the latest of them. No progress is estimated.

## Input queue

A line that the person sends enters the input queue of the GUI tab (`src/input-queue.ts`) and passes three layers:

1. **Submit**: `agents.session.submit` types the line into the session. The line is `injecting`.
2. **Take**: the agent holds the line, as a prompt that it queued (the `queue` of the meta values) or as a prompt of the conversation. The line is `awaiting`.
3. **Prompt**: a prompt with the same text appears in the conversation, and the line leaves the queue.

The queue compares texts with their white space collapsed. Only one line is submitted at a time, so the lines reach the session in the order of the sends. A line is `held` while the program waits for the person, and the queue runs again when the wait ends, so a line never answers a question that the person did not see. A refused submit is tried once more and then stops the line as `stuck` with the refusal. A line that was typed is never typed again: a submit that the agent does not take within five seconds stops the line as `stuck`, and the person removes it or sends it again. A prompt that the person types in the terminal tab confirms no held line of the same text.

After an interrupt the agent puts the interrupted prompt back into its input line, and a line submitted after it would be typed after that text, so the agent would take both as one prompt. After an interrupt of [`agent-gui.stop`](#stop) the GUI therefore calls `agents.session.clear {tab}` of the interrupted tab before the submit of the next line, and submits the line only after the clear answered, so the line reaches the agent alone; a refused clear is a refused submit of that line, so the line is tried once more, clear first, and then stops as `stuck` with the refusal, and nothing is typed while the input line still holds the restored text. The clear belongs to the first line after an interrupt alone: the lines after it, also a line that the person sends again after the stuck one, are submitted as before, so a refused clear stops one line and not the queue. An interrupt that the person makes in the terminal tab is not seen by the GUI, so a prompt or a queued prompt confirms a submitted line, also a stuck one, when it equals the line or joins it to other text by white space at its start or at its end; one prompt confirms each submitted line that it joins in this way, the oldest first, and a text inside other words confirms none. An injecting or awaiting line is confirmed before a stuck line, so a line sent again after a stuck line of the same text is the line of its prompt, and the stuck line stays until the person removes it. Such a prompt is a line of the GUI and shows no `터미널에서 입력`. A tab that is unloaded and restored keeps an awaiting line awaiting, makes a line whose submit had not answered stuck, and holds the rest again.

## Status line

The status line under the conversation (element `agent-gui.status-line`, `src/status-line.ts`) shows:

- the program state of the terminal tab, `작업 중`, `응답 필요`, `대기` or `에이전트 없음`, and while it works the time since the start of the open turn of the meta values, which advances each second;
- the context tokens of the meta values with a meter and its percentage of the context window: the window of the meta values, else 200,000 tokens, which the title of the meter then names;
- the count of the running background tasks, the permission mode and the model.

## Input

The input field (element `agent-gui.input`) and the send button (element `agent-gui.send`) run `agent-gui.send {text}`: Enter sends, Shift+Enter breaks the line, and a change of the field runs nothing. The send button carries the text of the field as its params. A send adds the text to the [input queue](#input-queue) with its line breaks joined into spaces, because `agents.session.submit` takes one line, and empties the field when the field holds the sent text; a send from elsewhere keeps the draft of the person.

Over the field the chips of the queue (element `agent-gui.queue.chip`) show each line of the queue with its state: `입력 중`, `대기열`, `응답 대기 중 보류`, `보류`, `다시 시도: <refusal>` and `멈춤: <reason>`. A held or stuck line has a remove button (element `agent-gui.queue.remove`), which runs `agent-gui.queue.remove {index}`. After them, a chip `에이전트 대기열` shows each prompt that the agent queued and that no line of the GUI stands for, such as a line that the person typed in the terminal tab. The queue sees the prompts of the items after the end that it saw last, and the queued prompts of the meta values, at each read; a new session shows its prompts from its first loaded item.

## Wait

While the program of the terminal tab is `blocked`, the card of the wait (`src/wait.ts`, element `agent-gui.wait`) stands above the input. The last loaded call in the state `waiting` names the wait: a call of the kind `question` is a question, which shows the header and the text of each question; a call of the kind `plan` is a plan approval, which shows the plan as markdown; another call is a permission request, which shows the name and the object of the call. A wait without a waiting call is of the kind `other`: a session whose calls the agents plugin reads without its relay, a sign-in or a form of an MCP server. While the screen shows a list of choices, the card titled `응답 필요` says `에이전트가 화면의 선택을 기다린다.`; without one it says that the GUI cannot answer the wait and holds no choice.

For every wait, whatever its kind, the GUI reads `agents.session.choices {tab}` once the session is read, once for each wait, again when the items grow, and shows each choice `{index, text, current}` as a button (element `agent-gui.wait.choice`) that runs `agent-gui.answer {index, text}`, which calls `agents.session.answer {tab, index, text}` and reads the choices again, because the screen may ask the next question of the same call. The choice at the cursor is bold. A refused read shows `선택지를 읽지 못했다: <text>`, and an empty list of a question, a plan approval or a permission request `화면에 선택지가 없다.`. Every card holds the button `터미널에서 답하기` (element `agent-gui.wait.terminal`), which runs `agent-gui.tui`. `agent-gui.view` reports the kind of the wait as `wait`: `permission`, `question`, `plan`, `other` or `null`.

## Panel

The session panel (`src/panel.ts`, element `agent-gui.panel`) stands right of the conversation and shows the values of `agents.session.meta` as folding cards, in this order: 환경 (the folder, the branch of a git folder, a worktree, the model, the permission mode and the added folders), 사용량 (the context tokens, the compactions, the turns, the cost and the changed lines), MCP 서버 (the failed, the pending and the connected servers, with their count), 파일 (the written files with their operation and their count), 풀 리퀘스트, 백그라운드 작업 (each task with its state) and 요약 (the recap). A card without a value is not drawn, and a session without meta values shows `세션 정보가 아직 없다.`. The panel is shown at the start with the cards 환경 and 사용량 open. The button `패널` in the header (element `agent-gui.panel.toggle`) runs `agent-gui.panel {open}`, which shows or hides the panel, and without `open` switches it; `agent-gui.view` reports it as `panel`. The panel is drawn again only when the meta values change, and the fold of each card is kept across draws.

## Stop

While the agent of the terminal tab works, the button `중지` (element `agent-gui.stop`) stands between the input and the send button. It runs `agent-gui.stop`, which calls `agents.session.interrupt {tab}`: the agents plugin types Escape into the owned session that the terminal tab shows, as the person presses it there, and the agent ends its turn. The next line of the [input queue](#input-queue) clears the input line first, because the agent puts the interrupted prompt back there. A refusal is the error of the command and hides the button for the terminal tab that refused it, so a session that the agents plugin cannot interrupt shows no button that does nothing. The refusal belongs to that tab: a tab that the GUI follows after it, such as the tab of a [resumed](#resume) session, shows the button while its agent works, and an interrupt of the refused tab that succeeds, such as `agent-gui.stop` run from the exposure, shows it again there.

## Switch

A GUI tab keeps its view while another tab of its card is shown, so the scroll place, the draft, the panel and the folds stay as they were. For a restart of the view and for the memory saver, the surface declares `unload` `{format: 1, maxBytes: 65536}` and writes its state with `tab.state.write`: a change of the draft or of the scroll place, which comes in bursts, 300 ms after the last one, and every other change, such as of the queue, the panel, the open cards, the terminal prompts or the followed tab, at once with the pending ones, because a reload of the view ends the page without a warning and a removed line would come back; a write that waits when the page ends is written then. The state is `{draft, panel, cards, scroll, queue, terminal, tab}`, where `scroll` is `{end: true}` at the end of the conversation or `{end: false, key, offset}`, the key of the first row in view and the distance of its top above the view, `queue` holds the lines of the input queue and `terminal` the identifiers of the prompts typed in the terminal tab, the last 200, and `tab` the terminal tab that the GUI tab follows ([resume](#resume)). At the start the tab reads `tab.state.read` once and shows the draft, the panel, the open cards and the queue lines again, follows the saved `tab` (a line that was being typed is stuck, [input queue](#input-queue)), and scrolls to the saved row when the conversation holds it.

A new prompt of the session that no line of the GUI stands for was typed in the terminal tab: its row shows `터미널에서 입력`. The prompts of the first read are history and are not marked.

While the terminal tab runs no agent app (`claude-code`, `codex`), such as after the agent exited to the shell, the header shows `에이전트 끝남` and the line under it (element `agent-gui.ended`) says `에이전트가 끝났다. 터미널 탭에서 다시 시작하면 이어서 따라간다.`; while the window holds no such tab, it says `터미널 탭이 닫혔다. 대화는 마지막으로 읽은 데까지 보인다.` and the input is disabled. The conversation stays. The line holds the button `재개` (element `agent-gui.ended.resume`, [resume](#resume)) and the button `터미널 탭으로` (element `agent-gui.ended.terminal`). When an agent runs in the tab again, the program state changes, the GUI reads the session again and follows it, a new session from its last items. The error line of a refused read holds the button `다시 읽기` (element `agent-gui.reconnect`), which runs `agent-gui.reconnect` and reads the session again at once.

An element with the attribute `hidden` takes no room, whatever display its class sets: the style of the page hides `[hidden]` before every other rule, so the ended line, the error line, `재개`, `중지` and the card of the wait show only in their state.

## Resume

The meta values of `agents.session.meta` name the kind, the session, the folder `cwd` and the home of the agent app of the session, which `agents.session.resume` takes. While the terminal tab runs no agent app or the window holds no terminal tab, and the last meta values that the GUI read name all four, the ended line shows the button `재개` (element `agent-gui.ended.resume`). It runs `agent-gui.resume`, which calls `agents.session.resume {kind, session, cwd, home}` with those values. The agents plugin opens a terminal tab of the current card whose session resumes the session and returns `{card, tab}` of that tab. The GUI pairs with the tab of the reply at once, also before `core.grid` shows it: the status `agent-gui.view` names it in `tab`, the stop, the input, the wait and [TUI] act on it, and the GUI reads its session from the start, its prompts of the first read as history. The command returns `{card, tab}`.

The parameter `tab` of the GUI tab keeps the first terminal tab, because a tab cannot change its own parameters; the tab state holds the followed tab, so a restarted GUI tab follows it again ([switch](#switch)). The header, the tab title and `agent-gui.view` name the followed tab and its session. `agent-gui.show` of the new terminal tab opens a GUI tab of its own beside this one.

A refused `agents.session.resume`, a reply without a tab or meta values without the four values is the error of the command and of the error line: `재개하지 못했다: <text>`. The GUI tab keeps its pairing.

## Fixture

The tests read the conversation from `test/fixtures/session-replay.json`, and the interrupts from `test/fixtures/interrupt-claude.json` and `test/fixtures/interrupt-codex.json`, made in the same way from the timelines `claude-interrupt.jsonl` and `codex-interrupt.jsonl` of the agents plugin 0.0.19, in which the person interrupts two turns with Escape and then types a line whose turn ends. `session-replay.json` holds the answers that the agents exposure gave for a recorded Claude Code session. It is made once in a checkout of the agents plugin: its mock window replays the masked timeline `test/mock/timelines/claude.jsonl`, the test types each line of the recording, and before each line and after the answer the script stores `window.read({count: 1000})`, `window.meta()` and the row. The folders of the mock home and of the machine become `{mock}`, `{mock-slug}` and `{tasks}`; the meta values hold the home `{mock}/home`. The script:

```js
// node make-fixture.mjs > session-replay.json, run in the agents checkout
const { parseTimeline } = await import("./test/mock/replay.mjs");
const { createMockWindow } = await import("./test/mock/window.mjs");
const window = createMockWindow(parseTimeline(readFileSync("test/mock/timelines/claude.jsonl", "utf8")), { app: "claude-code" });
const look = async () => window.row() && { row: window.row(), page: await window.read({ count: 1000 }), meta: await window.meta() };
for (let text; (text = await window.toPrompt()) !== null;) {
  const before = await look();
  await window.submit(text);
  turns.push({ text, before, after: await look() });
}
```

The tests of this repository import nothing of the agents plugin; they read the fixture as the answers of its exposure.
