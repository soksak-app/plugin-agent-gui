# Agent GUI

[한국어](gui.ko.md)

A GUI tab draws the conversation of an agent session that runs in a terminal tab, and stands beside that tab in the same card. The terminal stays the only writer of the session: the GUI reads the session through the exposure of the agents plugin and types into it through the same exposure. The GUI reads no session file and no folder of an agent.

## Manifest

The plugin `agent-gui` (package `soksak-plugin-agent-gui`) declares:

- a tab surface, the view page `ui/gui.html`, whose tab takes the parameter `tab`: the terminal tab that it pairs with;
- `requires` `["terminal"]` and the setting `terminalPlugin` of the category `terminal`, the terminal plugin whose tabs a GUI tab pairs with;
- `dependencies` `{"@soksak/plugin-agents": ">=0.0.14"}`, because a view runs only the declared commands and statuses of a plugin that its own plugin lists there, as the view surfaces of core state. The GUI uses `agents.session.read`, `agents.session.meta`, `agents.session.submit` and the status `agents.session.list`.

## Data

Every value comes from the agents plugin:

- `agents.session.read {tab, from?, count?}` gives a page `{tab, kind, session, title, total, from, next, items, tools}`. An item is a prompt (`user`), an answer (`text`), a thinking block (`thinking`), a call (`tool`, whose call is `tools[id]`), the end of a turn (`turn`), a system row (`system` with its `subtype`) or a message of another session (`message`).
- `agents.session.meta {tab}` gives the values of the status line: the model, the permission mode, the context tokens, the background tasks, the prompts that the agent queued and the open turn.
- `agents.session.submit {tab, text}` types one line into the session.

`src/session.ts` reads these replies and refuses a reply that lacks the members the GUI draws.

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

The queue compares texts with their white space collapsed. Only one line is submitted at a time, so the lines reach the session in the order of the sends. A line is `held` while the program waits for the person, and the queue runs again when the wait ends, so a line never answers a question that the person did not see. A refused submit is tried once more and then stops the line as `stuck` with the refusal. A line that was typed is never typed again: a submit that the agent does not take within five seconds stops the line as `stuck`, and the person removes it or sends it again. A prompt that the person types in the terminal tab confirms no held line of the same text. A tab that is unloaded and restored keeps an awaiting line awaiting, makes a line whose submit had not answered stuck, and holds the rest again.

## Fixture

The tests read the conversation from `test/fixtures/session-replay.json`, the answers that the agents exposure gave for a recorded Claude Code session. It is made once in a checkout of the agents plugin: its mock window replays the masked timeline `test/mock/timelines/claude.jsonl`, the test types each line of the recording, and before each line and after the answer the script stores `window.read({count: 1000})`, `window.meta()` and the row. The folders of the mock home and of the machine become `{mock}`, `{mock-slug}` and `{tasks}`. The script:

```js
// node make-fixture.mjs > session-replay.json, run in the agents checkout
const { parseTimeline } = await import("./test/mock/replay.mjs");
const { createMockWindow } = await import("./test/mock/window.mjs");
const window = createMockWindow(parseTimeline(readFileSync("test/mock/timelines/claude.jsonl", "utf8")), { app: "claude-code" });
const look = () => window.row() && { row: window.row(), page: window.read({ count: 1000 }), meta: window.meta() };
for (let text; (text = await window.toPrompt()) !== null;) {
  const before = look();
  await window.submit(text);
  turns.push({ text, before, after: look() });
}
```

The tests of this repository import nothing of the agents plugin; they read the fixture as the answers of its exposure.
