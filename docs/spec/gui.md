# Agent GUI

[한국어](gui.ko.md)

The GUI draws the conversation of an agent session that runs in a terminal tab over that tab, as a tab overlay of core: the tab stays one tab of its card, with its title, its place in the strip and its program, and the GUI covers its content while it is shown. The terminal stays the only writer of the session: the GUI reads the session through the exposure of the agents plugin and types into it through the same exposure. The GUI reads no session file and no folder of an agent.

## Manifest

The plugin `agent-gui` (package `soksak-plugin-agent-gui`) declares:

- the tab overlay `gui` with the label `GUI` over the terminal tabs that run an agent app, whose page is the view page `ui/gui.html` ([tab overlay](#tab-overlay));
- the service, the view page `ui/service.html` without presentation that each window that loads the plugin runs ([service](#service));
- `requires` `["terminal"]`, the category of the tabs that the overlay covers;
- `engines.soksak` `^0.0.74` with the plugin API 0.0.74 of core, the release that offers tab overlays;
- `dependencies` `{"@soksak/plugin-agents": ">=0.0.21"}`, the release that resumes a session in a given tab, because a view runs only the declared commands and statuses of a plugin that its own plugin lists there, as the view surfaces of core state. The GUI uses `agents.session.read`, `agents.session.meta`, `agents.session.submit`, `agents.session.choices`, `agents.session.answer`, `agents.session.interrupt`, `agents.session.clear`, `agents.session.resume`, `agents.session.warnings` of an agents plugin that serves it ([warnings](#warnings)) and the status `agents.session.list`. It runs them without a surface: core runs a command of a dependency on the service of that plugin when the service registered it, and otherwise on a surface of that plugin that registered it; the agents plugin registers them in its service.

The plugin declares no tab surface, so it adds no tab to a card and no entry to the add menu, and no setting of a terminal plugin: core offers the overlay on the tabs of every plugin of the category `terminal`, and the agents plugin writes to the session.

## Data

Every value comes from the agents plugin:

- `agents.session.read {tab, from?, count?}` gives a page `{tab, kind, session, title, total, from, next, items, tools}`. An item is a prompt (`user`), an answer (`text`), a thinking block (`thinking`), a call (`tool`, whose call is `tools[id]`), the end of a turn (`turn`), a system row (`system` with its `subtype`) or a message of another session (`message`).
- `agents.session.meta {tab}` gives the values of the status line: the model, the permission mode, the context tokens, the background tasks, the prompts that the agent queued, the open turn, the effort and the rate limits of the account, `status {effort, rateLimits}`, and with the relay of the agents plugin what the session waits for, `wait {kind, tool, message}`.
- `agents.session.submit {tab, text}` types one line into the session.
- `agents.session.choices {tab}` gives the choices `{index, text, current}` that the screen of a waiting program shows, and `agents.session.answer {tab, index, text?}` picks one ([wait](#wait)).
- `agents.session.interrupt {tab}` interrupts the turn of the session ([stop](#stop)).
- `agents.session.clear {tab}` empties the input line of the agent, such as the prompt that an interrupt put back there ([input queue](#input-queue)).
- `agents.session.resume {kind, session, cwd, home, tab}` resumes a session in the terminal tab whose agent ended ([resume](#resume)).

`src/session.ts` reads these replies and refuses a reply that lacks the members the GUI draws.

## Tab overlay

`plugin.json` declares the tab overlay `agent-gui.gui`, the member `tabOverlays` of the manifest of core:

```json
"tabOverlays": [{ "id": "gui", "label": "GUI", "on": { "category": "terminal", "apps": ["claude-code", "codex"] }, "composition": { "kind": "view", "page": "ui/gui.html" } }]
```

Core offers the overlay on every tab of a plugin of the category `terminal` whose program state names `claude-code` or `codex`, the agent apps of the [auto GUI](#auto-gui) (`AGENT_APPS` of `src/auto-gui.ts`), whatever sidebars the application or the person chose and with no page of this plugin running. The head of the card of such a tab draws the toggle `GUI` (element `core.tab.overlay`), whose press runs `core.tab.overlay {tab, overlay: "agent-gui.gui", shown}`; `core.grid` reports the overlay in the `overlays` of the tab with whether it is shown. The first show creates the surface `overlay/<tab>/agent-gui.gui`, whose start values hold `params` `{tab}`, the terminal tab that the GUI follows for its whole life (`src/main.ts`). The overlay lives as long as its tab: a hide keeps its view, and an open overlay stays an overlay of the tab when the program state of the tab changes, so an agent that exits and starts again in the same tab keeps its GUI ([switch](#switch)). A shown overlay takes the seat of the tab, which stays the shown tab of its card.

The toggle of core moves between the GUI and the terminal of the tab. Inside the GUI, `agent-gui.tui` hides the overlay with `core.tab.overlay {tab, overlay: "agent-gui.gui", shown: false}`, so the tab shows its terminal; the buttons `터미널에서 답하기` of the [wait](#wait) card and `터미널 보기` of the ended line ([switch](#switch)) run it. The GUI draws no toggle of its own.

An overlay makes none of the view calls that present a tab, `tab.*` included, because core refuses them to a tab overlay: the tab keeps its own title, and the GUI writes no tab state.

## Service

The plugin declares the service `{"page": "ui/service.html"}` (`src/service.ts`, `src/service-main.ts`): a view of the plugin without presentation that core runs once in each window that loads the plugin, from the start of the window or the load of the plugin until the plugin is disabled or removed or the window closes, whatever the layout, the sidebars and the sidebar sets of the application. Its surface is `service/<window>/agent-gui`. It watches `core.grid` and runs the [auto GUI](#auto-gui) on its values, so the GUI shows over a tab that starts an agent with no GUI open in the window. It serves no command, draws nothing, registers no element and sends nothing to the terminal plugin.

The plugin has no section and no sidebar set: the toggle of the GUI on each agent tab is drawn by core from the declaration ([tab overlay](#tab-overlay)), and the auto GUI is a capability of the plugin, so it belongs to the service and does not depend on a sidebar.

## Auto GUI

The settings page `agent-gui` holds a switch for each agent app in the section `자동 GUI`: `autoClaude` for `claude-code` and `autoCodex` for `codex`, both off by default. The [service](#service) reads the settings when a tab of `core.grid` starts an agent app and offers the overlay `agent-gui.gui`: when the switch of that app is on and the overlay is hidden, it shows the GUI over the tab with `core.tab.overlay {tab, overlay: "agent-gui.gui", shown: true}`. It shows it once for each start: a later value with the same agent shows nothing, so a GUI that the person hid stays hidden, and a new start after the program of the tab left the agent app, such as an agent that exited and started again in the tab, shows it again. The agent tabs of the first value that the service sees were started before it and show nothing; a reload of the window shows again the overlay that a tab stored as shown. A refused show goes to the error log of the service with `auto GUI <tab>: <text>`.

## Following

The GUI follows the session of its terminal tab (`src/follow.ts`). It watches two statuses: `core.grid`, which holds the terminal tab with its program state, and `agents.session.list`, whose row of the tab changes when the agents plugin reads a new record of the session. A change of the program state, of the presence of the tab or of the row reads the session again; the same value reads nothing. While a read runs, a change makes one more read after it. The agents plugin follows only a tab whose program is an agent app (`claude-code`, `codex`) and refuses the read of another tab, so the GUI reads nothing while the terminal tab runs none, such as after the agent exited to the shell.

The first read asks `agents.session.read {tab, from: 0, count: 1}` for the session and its total, then loads the last 200 items. A read again starts at the end of the loaded items, or at the first loaded call that was still running, so a call that ended is drawn with its result; a page of the agents plugin holds every running call. The agents plugin names the `generation` of the items of a page: the items only grow while it stays, so a read again goes on from the end of the loaded items, and a page of another generation, such as after the records of a turn took back the interrupt that the tracker gave it, starts over from the last 200 items of the session; `agent-gui.older` of another generation reads the session again. With an agents plugin that names no generation, a read again also takes the last loaded item before its start, and a read with another session, such as after a clear, with a total below the loaded items, or whose item at that index is not the loaded one (another kind or identifier, or for an item without an identifier, such as a notice or the end of a turn, another content, because two notices may have the same time), starts over from the last 200 items of the session, so the conversation is the history that the last page gives, each item once, also when the agents plugin placed an item among the earlier ones, such as a notice of the screen read before the records of the session file. `agent-gui.older` loads the 200 items before the first loaded item. After the items the GUI reads `agents.session.meta {tab}`. While the terminal tab runs an agent app, a read that the agents plugin refuses because it has not read the session yet, `the session of tab <tab> is not read yet` for a tab whose session it has not located, such as Codex that asks a question at its start before it writes its session, or `tab <tab> runs no agent of a known kind` for a tab that it does not follow yet, is no error: the line under the header says `에이전트가 아직 세션을 기록하지 않았다. 기록이 생기면 대화를 보인다.` and the GUI reads the session again at the change of the row of the tab in `agents.session.list` that its read brings. Another refused read shows `세션을 읽지 못했다: <text>` in the error line under the header until a read succeeds, and a refused command, such as a resume, shows its text there. A text shown to the person names a terminal tab as `this tab`, never by its identifier (`src/person.ts`), also in the note of a refused read of the choices of a wait; `agent-gui.view` reports the text of the refusal as it came. A read that ends while the terminal tab runs no agent app, such as one that the end of the agent refused with `tab <tab> runs no agent of a known kind`, shows no error: the ended line states the end ([switch](#switch)), and the conversation stays as it was read last.

The header shows the title of the session and the program state of the terminal tab: `작업 중`, `응답 필요`, `대기`, `오류`, `에이전트 끝남` for a tab whose program is no agent app or that has no program state ([switch](#switch)), and `터미널 탭 없음` while `core.grid` does not hold the tab, such as before its first value. The status `agent-gui.view` holds `{tab, paired, session, title, program, from, total, queue, wait, panel, error}`; a request without a surface takes the GUI that is shown over the active tab of the focused card.

## Notices

The agents plugin gives a notice and marks a session unread when its turn ends while its terminal tab is not the shown tab of its card. A shown GUI covers its tab, which stays the shown tab of its card, so the session the person reads in the GUI gives no notice and stays read, and the GUI of a tab that another tab of the card hides lets its notices through. The GUI declares no viewer and marks no session seen.

## Conversation

The conversation draws one row for each item, with the element name `agent-gui.row` and `data-kind` (`src/rows.ts`, `src/conversation.ts`):

- **Prompt** (`user`): the text of the person; a command such as `/compact` as a chip with its arguments; a shell line as `! <line>`; the count of its images.
- **Answer** (`text`): markdown, drawn as elements: fenced code, headings, lists with check marks, quotes, tables, rules and paragraphs, with inline code, strong, emphasis and links, whose address is their title. A text is never markup.
- **Thinking**: folded, with its time.
- **Call** (`tool`): the line `<mark> <object> <verb>` with the short result and the time of the call ([calls](#calls)), `data-tool` with the kind and `data-state` with the state. The verb follows the kind and the state, such as `명령 실행 중`, `편집함` and `편집함 · 실패`. Under the line, by kind: the command and its output for a shell call; the path and the diff for a write; the path for a read; the type, the background mark, the calls, the tokens, the time and the model of a subagent, with the last call of a running one, its instruction and its result folded ([subagents](#subagents)); the list of a todo call; the plan as markdown; the questions, the options and the answer of a question; the receiver and the text of a sent message; the server and the tool of an MCP call with its input and result folded; and the folded result of a search, a web call, a skill or another tool. A call that the person refused at its permission question is `denied` and did not run: its verb says so, such as `명령 실행 안 함 · 거절됨`, and under its body it says `사람이 거절해 실행하지 않았다.`, with the words that the person added to the refusal, and none of the text that the agent gives the model, such as `The user doesn't want to proceed with this tool use. …`; a call that a rule or a hook denied shows the reason of the denial. A failed or stopped call shows the error text of its result after its body, whatever its kind, without the wrapper `<tool_use_error>` that Claude Code puts around it for the model; a shell call that wrote an output shows that output instead. A folded result shows only the result of a call that ended well. An output longer than 12 lines shows its first 12 lines and folds the rest.
- **Group**: consecutive reads and searches that ended well form one folded row, `파일 N개 읽음 · 검색 M회`; an empty thinking block between them does not break the group. A call whose `parent` is a subagent call is drawn in the row of that subagent, not as a row.
- **Message** (`message`): a message of another session, with `←`, its name and its folder, and the message that its report answers; a message that the session sends is the call of kind `message` with `→` and its receiver.
- **Interrupt** (`system` with `subtype` `interrupt`, `data-kind` `interrupt`): the end of a turn that an interrupt stopped, `중단됨` with its reason: `사람이 중단했다` for the reason `interrupted`, which the person gives with Escape in the terminal tab or with [`agent-gui.stop`](#stop), else the reason that the agent gives, as it gives it; `data-reason` holds the reason. The agents plugin gives an interrupt as this item, so it is never a prompt of the person: the text that the agent wrote for it is not the line of a person. A call that the interrupt stopped has the state `stopped` and the verb `중단됨`.
- **Turn**: `턴 완료` with the time of the turn, and `턴 중단됨` for the turn that the interrupt before it stopped; `data-end` holds `end` or `interrupt`.
- **Warning** (`system` with `subtype` `warning`, `data-kind` `warning`): a notice that the agent app showed only on its screen, which the agents plugin gives once, such as the startup warning of a model that the account refuses or that the agent does not know: `⚠ 경고` beside its text; a count of warnings, `data.count`, whose warnings the terminal tab lists with f2, says `<count>개 · 내용은 터미널 탭에서 f2 로 본다`.
- **System**: a background task notice `백그라운드 작업 완료`, `실패` or `중단됨` with its summary; a compaction with its tokens before and after; a recap; a command output without the control sequences of a terminal; an error and a hook error; a scheduled run; a goal; the start and end of the plan mode; a request of the application; the delivery of a sent message.

A label and a time stay on one line: an error row (`data-kind` `error`) shows `오류` or `훅 오류` beside its text, which takes the room that is left, and in the line of a call the mark and the short result with the time stay on one line while the verb takes the room that is left and breaks its words. The error line under the header has a class of its own, so no row takes its style.

A row has a key that stays while its item stays: the identifier of its prompt, answer, call or message, the identifier of the first call of a group, or the index of its item. A redraw builds again only the rows whose content changed and keeps the element of every other row, so a folded block that the person opened stays open. The view follows the end of the conversation while the person keeps it there: a scroll of the person that ends within 24 points of the end follows it, a scroll above that stops following, and the GUI decides it from nothing else. While it follows, each draw of the page, after the rows and the lines under the conversation, and each change of the size of the conversation, such as the card of a wait that takes room, scroll to the end; a [resume](#resume) follows the end again. While the first loaded item is not the first item of the session, the button `이전 항목 N개 더 보기` (element `agent-gui.older`) stands above the rows and runs `agent-gui.older` ([following](#following)).

## Calls

A call has a short result that states only what its result holds (`src/summaries.ts`): the line count of a read, `+added −removed` of a write, the match count of a search, the output line count of a shell command or `백그라운드` for a command that runs in the background. A call without such a count, or one that still runs, has no summary.

The diff of a writing call is its structured patch, numbered from the start of each hunk, with the note lines of the patch such as a missing final newline. A call without a patch shows the change from its old to its new text, the common lines at the start and the end kept as context, or the content that it wrote as added lines.

## Subagents

A subagent call shows its type, its description and whether it runs in the background (`src/subagents.ts`). The count of its calls and its tokens come from its result; while it runs, the count is the number of calls of the page whose `parent` is the call, and its last call is the latest of them. No progress is estimated.

## Input queue

A line that the person sends enters the input queue of the GUI (`src/input-queue.ts`) and passes three layers:

1. **Submit**: `agents.session.submit` types the line into the session. The line is `injecting`.
2. **Take**: the agent holds the line, as a prompt that it queued (the `queue` of the meta values) or as a prompt of the conversation. The line is `awaiting`.
3. **Prompt**: a prompt with the same text appears in the conversation, and the line leaves the queue.

The queue compares texts with their white space collapsed. Only one line is submitted at a time, so the lines reach the session in the order of the sends. A line is `held` while the program waits for the person, and the queue runs again when the wait ends, so a line never answers a question that the person did not see. A refused submit is tried once more and then stops the line as `stuck` with the refusal. A line that was typed is never typed again: a submit that the agent does not take within five seconds stops the line as `stuck`, and the person removes it or sends it again. A prompt that the person types in the terminal tab confirms no held line of the same text.

After an interrupt the agent puts the interrupted prompt back into its input line, and a line submitted after it would be typed after that text, so the agent would take both as one prompt. After an interrupt of [`agent-gui.stop`](#stop) the GUI therefore calls `agents.session.clear {tab}` of the interrupted tab before the submit of the next line, and submits the line only after the clear answered, so the line reaches the agent alone; a refused clear is a refused submit of that line, so the line is tried once more, clear first, and then stops as `stuck` with the refusal, and nothing is typed while the input line still holds the restored text. The clear belongs to the first line after an interrupt alone: the lines after it, also a line that the person sends again after the stuck one, are submitted as before, so a refused clear stops one line and not the queue. An interrupt that the person makes in the terminal tab is not seen by the GUI, so a prompt or a queued prompt confirms a submitted line, also a stuck one, when it equals the line or joins it to other text by white space at its start or at its end; one prompt confirms each submitted line that it joins in this way, the oldest first, and a text inside other words confirms none. An injecting or awaiting line is confirmed before a stuck line, so a line sent again after a stuck line of the same text is the line of its prompt, and the stuck line stays until the person removes it. Such a prompt is a line of the GUI and shows no `터미널에서 입력`.

## Status line

The status line under the conversation (element `agent-gui.status-line`, `src/status-line.ts`) shows:

- the program state of the terminal tab, `작업 중`, `응답 필요`, `대기` or `에이전트 없음`, and while it works the time since the start of the open turn of the meta values, which advances each second;
- the context tokens of the meta values with a meter and its percentage of the context window: the window of the meta values, else 200,000 tokens, which the title of the meter then names;
- the count of the running background tasks, the permission mode and the model. The permission mode is named as the agent app shows it to the person, by the kind of the session, with its identifier as the title of the element: for Claude Code `default` is `수동 모드`, `auto` `자동 모드`, `acceptEdits` `편집 자동 수락`, `plan` `계획 모드`, `bypassPermissions` `권한 확인 안 함` and `dontAsk` `묻지 않음`; for Codex the sandbox `read-only` is `읽기 전용`, `workspace-write` `작업 폴더 쓰기` and `danger-full-access` `전체 접근`; another mode is shown as the agent gives it. The [panel](#panel) names the mode in the same way;
- the effort of the model, `추론 <effort>`, and the part of each window of the rate limits of the account that is left, with the plan of the account, such as `월간 70% 남음 · <plan>`, from `status {effort, rateLimits}` of the meta values, which the agents plugin gives for both kinds in one shape, `rateLimits` `{plan, windows: [{name, minutes, usedPercent, resetsAt}]}`. A window is named by its length, `5시간` for 300 minutes, `일간`, `주간` and `월간`, else by its name, and the title of the element holds the time at which each window starts again. Without a status the line shows neither.

## Input

The input field (element `agent-gui.input`) and the send button (element `agent-gui.send`) run `agent-gui.send {text}`: Enter sends, Shift+Enter breaks the line, and a change of the field runs nothing. The send button carries the text of the field as its params. A send adds the text to the [input queue](#input-queue) with its line breaks joined into spaces, because `agents.session.submit` takes one line, and empties the field when the field holds the sent text; a send from elsewhere keeps the draft of the person.

Over the field the chips of the queue (element `agent-gui.queue.chip`) show each line of the queue with its state: `입력 중`, `대기열`, `응답 대기 중 보류`, `보류`, `다시 시도: <refusal>` and `멈춤: <reason>`. A held or stuck line has a remove button (element `agent-gui.queue.remove`), which runs `agent-gui.queue.remove {index}`. After them, a chip `에이전트 대기열` shows each prompt that the agent queued and that no line of the GUI stands for, such as a line that the person typed in the terminal tab. The queue sees the prompts of the items after the end that it saw last, and the queued prompts of the meta values, at each read; a new session shows its prompts from its first loaded item.

## Warnings

A warning count of the conversation (`system` `warning` whose `data.count` is a number) names warnings that the agent app lists only in a panel of its screen, such as the warnings panel of Codex that F2 opens. `agent-gui.warnings {index, open?}` reads them for the item at `index` with `agents.session.warnings {tab}` of the agents plugin, which opens the panel in the terminal tab, reads each warning and closes it, and keeps them for the row of that item as `{phase: "open", warnings: [{category, text}]}`; `open` false folds them again as `{phase: "idle"}`. A refusal is kept as `{phase: "failed", reason}` with the reason for the person: `에이전트가 작업 중이다. 끝나면 다시 시도한다.` for an agent that works, `에이전트가 답을 기다린다. 답한 뒤 다시 시도한다.` for one that waits for an answer, `화면에 입력 줄이 없다. 입력 줄이 보이면 다시 시도한다.`, `보일 경고가 없다.`, `화면이 바뀌었다. 다시 시도한다.`, `이 에이전트는 경고 목록이 없다.`, else the text of the refusal with `this tab` for the identifier of the tab. The command refuses an item that is no warning count with `item <index> is no warning count`. The row that shows the read warnings is drawn with the component set of core when it exists ([conversation](#conversation)).

## Wait

While the program of the terminal tab is `blocked`, the card of the wait (`src/wait.ts`, element `agent-gui.wait`) stands above the input. The call that waits names the wait: while the program is `blocked`, the last loaded call that is still open, `waiting` or `running`, waits for the answer of the person, because the agents plugin gives a call that waits for a permission running, as its session file holds no wait. The conversation draws that call with the state `waiting`, the mark `?` and the verb `허락 대기 중`, or `응답 대기 중` for a question or a plan, and draws it running again once the program works. The kind of the call names the wait: a call of the kind `question` is a question, which shows the header and the text of each question; a call of the kind `plan` is a plan approval, which shows the plan as markdown; another call is a permission request, which shows what the screen of the agent asks: the kind of the request by the kind of the call (`셸 명령`, `파일 읽기`, `파일 편집`, `검색`, `웹 요청`, `MCP 도구 · <server> · <tool>`, `스킬`, `서브에이전트`, else the name of the tool), the description of the call, what it acts on (the command, the path, the address or the pattern) and the question `진행할까요?`, `이 편집을 할까요?` for an edit and `이 파일을 쓸까요?` for a write. While no loaded call names the wait, the `wait {kind, tool, message}` of the meta values, which the relay of the agents plugin gives, names a permission request by its tool and shows its message, such as `Bash: touch probe-file.txt`. A wait without an open call is of the kind `other`: a sign-in, a question of the agent app at its start or a form of an MCP server. While the screen shows a list of choices, the card titled `응답 필요` says `에이전트가 화면의 선택을 기다린다.`; without one it says that the GUI cannot answer the wait and holds no choice.

For every wait, whatever its kind, the GUI reads `agents.session.choices {tab}` once the session is read, or once the agents plugin answered that it has not read the session yet, such as for the trust of a new folder that Claude Code asks or the review of the hooks that Codex asks at its start before it writes its session, once for each wait, again when the items grow, and shows each choice `{index, text, current}` as a button (element `agent-gui.wait.choice`) that runs `agent-gui.answer {index, text}`, which calls `agents.session.answer {tab, index, text}` and reads the choices again, because the screen may ask the next question of the same call. The choice at the cursor is bold. A refused read shows `선택지를 읽지 못했다: <text>`, and an empty list of a question, a plan approval or a permission request `화면에 선택지가 없다.`. Every card holds the button `터미널에서 답하기` (element `agent-gui.wait.terminal`), which runs `agent-gui.tui`. `agent-gui.view` reports the kind of the wait as `wait`: `permission`, `question`, `plan`, `other` or `null`.

## Panel

The session panel (`src/panel.ts`, element `agent-gui.panel`) stands right of the conversation and shows the values of `agents.session.meta` as folding cards, in this order: 환경 (the folder, the branch of a git folder, a worktree, the model, the permission mode and the added folders), 사용량 (the context tokens, the compactions, the turns, the cost and the changed lines), MCP 서버 (the failed, the pending and the connected servers, with their count), 파일 (the written files with their operation and their count), 풀 리퀘스트, 백그라운드 작업 (each task with its state) and 요약 (the recap). A card without a value is not drawn, and a session without meta values shows `세션 정보가 아직 없다.`. The panel is shown at the start with the cards 환경 and 사용량 open. The button `패널` in the header (element `agent-gui.panel.toggle`) runs `agent-gui.panel {open}`, which shows or hides the panel, and without `open` switches it; `agent-gui.view` reports it as `panel`. The panel is drawn again only when the meta values change, and the fold of each card is kept across draws.

## Stop

While the agent of the terminal tab works, the button `중지` (element `agent-gui.stop`) stands between the input and the send button. It runs `agent-gui.stop`, which calls `agents.session.interrupt {tab}`: the agents plugin types Escape into the owned session that the terminal tab shows, as the person presses it there, and the agent ends its turn. The next line of the [input queue](#input-queue) clears the input line first, because the agent puts the interrupted prompt back there. A refusal is the error of the command and hides the button, so a session that the agents plugin cannot interrupt shows no button that does nothing. The refusal belongs to the agent that refused it: an agent that starts again in the tab, such as a [resumed](#resume) one, shows the button while it works, and an interrupt that succeeds, such as `agent-gui.stop` run from the exposure, shows it again.

## Switch

A hidden GUI keeps its view: the overlay surface stays while its tab lives, and the memory saver never unloads it, so the scroll place, the draft, the input queue, the panel and the folds stay as they were across a hide and a show, which read nothing. A restart of the view, such as after the end of its process or a reload of the window, starts the GUI anew from the session, because an overlay has no tab state.

A new prompt of the session that no line of the GUI stands for was typed in the terminal tab: its row shows `터미널에서 입력`. The prompts of the first read after the agent starts in the tab are history and are not marked.

While the terminal tab runs no agent app (`claude-code`, `codex`), such as after the agent exited to the shell of the tab, the header shows `에이전트 끝남` and the line under it (element `agent-gui.ended`) says `에이전트가 끝났다. 이 탭에서 다시 시작하거나 재개하면 이어서 따라간다.`; while `core.grid` holds no such tab, it says `창에 터미널 탭이 없다. 대화는 마지막으로 읽은 데까지 보인다.` and the input is disabled. The conversation stays. The line holds the button `재개` (element `agent-gui.ended.resume`, [resume](#resume)) and the button `터미널 보기` (element `agent-gui.ended.terminal`), which runs `agent-gui.tui`. When an agent runs in the tab again, the program state changes and the GUI reads the session again: the same session, as after `claude --continue` or a resume, from the end of the loaded items, and a new session from its last items. The error line of a refused read holds the button `다시 읽기` (element `agent-gui.reconnect`), which runs `agent-gui.reconnect` and reads the session again at once.

An element with the attribute `hidden` takes no room, whatever display its class sets: the style of the page hides `[hidden]` before every other rule, so the ended line, the error line, `재개`, `중지` and the card of the wait show only in their state.

## Resume

The meta values of `agents.session.meta` name the kind, the session, the folder `cwd` and the home of the agent app of the session, which `agents.session.resume` takes. While the terminal tab runs no agent app and the last meta values that the GUI read name all four, the ended line shows the button `재개` (element `agent-gui.ended.resume`). It runs `agent-gui.resume`, which calls `agents.session.resume {kind, session, cwd, home, tab}` with those values and the terminal tab of the GUI. The agents plugin types the command line of the resume at the prompt of the shell of that tab and returns `{card, tab}` of the same tab, so the agent starts again under the GUI, which keeps following the tab: the next value of `core.grid` names the agent app, and the GUI reads the session again ([switch](#switch)) and follows the end of the conversation. The command returns `{card, tab}`.

A refused `agents.session.resume`, such as for a tab whose terminal session ended with its program, a reply that names another tab, or meta values without the four values is the error of the command and of the error line: `재개하지 못했다: <text>`. The GUI keeps following its tab.

## Fixture

The tests read the conversation from `test/fixtures/session-replay.json`, the failed call, the refusal, the wait of a permission and the relayed status from `test/fixtures/refusal-claude.json`, the error of a Codex turn and the warnings of its screen from `test/fixtures/error-codex.json`, the startup warning of Claude Code from `test/fixtures/warning-claude.json`, the generation of a page from `test/fixtures/generation-claude.json`, the effort and the rate limits of Codex from `test/fixtures/status-codex.json`, and the interrupts from `test/fixtures/interrupt-claude.json` and `test/fixtures/interrupt-codex.json`, made in the same way from the timelines `claude-interrupt.jsonl` and `codex-interrupt.jsonl` of the agents plugin 0.0.19, in which the person interrupts two turns with Escape and then types a line whose turn ends. `session-replay.json` holds the answers that the agents exposure gave for a recorded Claude Code session, in which claude exits after `Say hello in one word.` and starts again in the same tab with `--continue` before `Say bye in one word.`, the same session. It is made once in a checkout of the agents plugin: its mock window replays the masked timeline `test/mock/timelines/claude.jsonl`, the test types each line of the recording, and before each line and after the answer the script stores `window.read({count: 1000})`, `window.meta()` and the row. The folders of the mock home and of the machine become `{mock}`, `{mock-slug}` and `{tasks}`; the meta values hold the home `{mock}/home`. The script:

```js
// node make-fixture.mjs > session-replay.json, run in the agents checkout
const { parseTimeline } = await import("./test/mock/replay.mjs");
const { createMockWindow } = await import("./test/mock/window.mjs");
const window = createMockWindow(parseTimeline(readFileSync("test/mock/timelines/claude.jsonl", "utf8")), { app: "claude-code" });
// with a screen: at each change of the program state, window.tracker.screenNoticed("tab", screenNotices(kind, rows), time, screenEffort(kind, rows))
const look = async () => window.row() && { row: window.row(), page: await window.read({ count: 1000 }), meta: await window.meta() };
for (let text; (text = await window.toPrompt()) !== null;) {
  const before = await look();
  await window.submit(text);
  turns.push({ text, before, after: await look() });
}
```

`refusal-claude.json`, `error-codex.json`, `warning-claude.json` and `status-codex.json` are made in the same way in a checkout of the agents plugin 0.0.22 that gives the status in one shape, and each turn also holds `blocked`: the look of each wait of the program, the last one while its call runs, with the program state of the tab. `refusal-claude.json` replays a timeline recorded with the recorder of the agents plugin from Claude Code 2.1.337 with the relay, started with `--model haiku --permission-mode default`: the line `Read the file /nonexistent-dir/x.txt with the Read tool and tell me what happened.`, whose permission question the recorder answers with `1. Yes` and whose read fails with `File does not exist.`; the line `Run the shell command: touch probe-file.txt`, whose permission question the recorder answers with `4. No`, the answer of the scenario for that question; and the line `Say ok in one word.`. The cleaner of the agents plugin masked it before the fixture was made. `error-codex.json` replays the timeline `codex-error.jsonl` of the agents plugin 0.0.22, in which Codex 0.174.0 answers `Say ok in one word.` with the refusal of its model `gpt-4.1`. With a screen of the recording, the script gives the notices of that screen to the tracker at each change of the program state, as the service of the agents plugin does: `error-codex.json` with the screen `codex-warnings.json` and `warning-claude.json`, of the timeline `claude-error.jsonl` in which Claude Code starts with the model `claude-nonexistent-9`, with the screen `claude-warnings.json` of the agents plugin. `status-codex.json` holds the last turn of the timeline `codex.jsonl` of the agents plugin, whose meta values name the effort `high` and the monthly window of the rate limits with the plan. `generation-claude.json` holds three looks of the timeline `claude-interrupt-early.jsonl`, replayed with the agents plugin that names the generation, each taken after an entry of the timeline that changed the page: the generation 0 with 22 items and a running call, the generation 1 with 22 items after the records took back the interrupt, and the generation 1 with 24 items. A look is copied when it is taken, because the tracker changes its calls in place:

```js
// node make-gui-fixture.mjs <timeline> <app>, run in the agents checkout whose mock window returns its step() as step, which applies the next entry
const look = async () => window.row() && structuredClone({ row: window.row(), page: await window.read({ count: 1000 }), meta: await window.meta() });
for (let text; (text = await window.toPrompt()) !== null;) {
  const before = await look(), blocked = [];
  let entry = await window.submitUntil(text, () => true), waiting = null;
  while (entry !== null && entry.op !== "idled" && !(entry.op === "step" && !["text", "idle", "sleep", "keys"].includes(entry.step.type))) {
    const program = window.grid().cards[0].tabs[0].program;
    const now = program?.state === "blocked" ? await look() : null;
    if (now !== null && Object.values(now.page.tools).some((tool) => tool.state === "running")) waiting = { program, look: now };
    else if (waiting !== null) { blocked.push(waiting); waiting = null; }
    entry = await window.step();
  }
  turns.push({ text, before, blocked, after: await look() });
}
```

The tests of this repository import nothing of the agents plugin; they read the fixture as the answers of its exposure.
