# 에이전트 GUI

[English](gui.md)

GUI 탭은 터미널 탭에서 도는 에이전트 세션의 대화를 그리고, 같은 카드에서 그 탭 옆에 선다. 세션에 쓰는 것은 여전히 터미널 하나다. GUI 는 agents 플러그인의 노출로 세션을 읽고, 같은 노출로 세션에 입력한다. GUI 는 세션 파일이나 에이전트의 폴더를 읽지 않는다.

## 매니페스트

플러그인 `agent-gui`(패키지 `soksak-plugin-agent-gui`)는 다음을 선언한다.

- 탭 표면 view 페이지 `ui/gui.html`. 탭은 매개변수 `tab`, 곧 짝을 짓는 터미널 탭을 받는다.
- 섹션 `agent-gui.actions`(view 페이지 `ui/actions.html`)와 이를 오른쪽 창 사이드바에 담는 사이드바 세트([섹션](#섹션));
- `requires` `["terminal"]` 과 범주 `terminal` 의 설정 `terminalPlugin`. GUI 탭은 이 터미널 플러그인의 탭과 짝을 짓는다.
- `dependencies` `{"@soksak/plugin-agents": ">=0.0.14"}`. view 는 자기 플러그인이 여기 적은 플러그인의 선언된 명령과 status 만 쓸 수 있다(core 의 view 표면 명세). GUI 는 `agents.session.read`, `agents.session.meta`, `agents.session.submit`, `agents.session.choices`, `agents.session.answer`, `agents.session.interrupt`, `agents.session.resume` 와 status `agents.session.list` 를 쓴다. 이 호출은 표면을 적지 않는다. core 는 의존 플러그인의 명령을 그 명령을 등록한 탭 표면에서 실행하고, 그런 탭 표면이 없으면 그 명령을 등록한 섹션 표면에서 실행하며, agents 플러그인은 섹션에서 등록한다.

## 데이터

모든 값은 agents 플러그인에서 온다.

- `agents.session.read {tab, from?, count?}` 는 페이지 `{tab, kind, session, title, total, from, next, items, tools}` 를 준다. 항목은 프롬프트(`user`), 답(`text`), thinking(`thinking`), 호출(`tool`, 호출 내용은 `tools[id]`), 턴 끝(`turn`), 시스템 행(`system` 과 `subtype`), 다른 세션의 메시지(`message`) 중 하나다.
- `agents.session.meta {tab}` 은 상태줄 값을 준다. 모델, 권한 모드, 컨텍스트 토큰, 백그라운드 작업, 에이전트가 대기열에 둔 프롬프트, 열린 턴.
- `agents.session.submit {tab, text}` 는 세션에 한 줄을 입력한다.
- `agents.session.choices {tab}` 는 기다리는 프로그램의 화면이 보이는 선택지 `{index, text, current}` 를 주고, `agents.session.answer {tab, index, text?}` 가 하나를 고른다([대기](#대기)).
- `agents.session.interrupt {tab}` 는 세션의 턴을 멈춘다([중지](#중지)).

`src/session.ts` 가 이 응답을 읽고, GUI 가 그리는 멤버가 없는 응답은 거절한다.

## 짝 짓기

GUI 탭은 매개변수 `tab` 에 터미널 탭을 적고, 그 탭의 카드에 선다(`src/pairing.ts`).

- `agent-gui.show {tab}` 은 터미널 탭을 담은 카드에 `core.layout.open {card, plugin: "agent-gui", params: {tab}}` 으로 그 탭의 GUI 탭을 연다. 이 명령은 창에 같은 params 의 탭이 있으면 그것을 고르므로, 터미널 탭 하나에 GUI 탭은 하나이고 두 번째 show 는 그 탭을 고른다. 탭은 설정 `terminalPlugin` 의 터미널 플러그인 탭이어야 한다. 창에 없는 탭, 다른 플러그인의 탭, 빈 설정은 거절한다. GUI 탭의 `{tab}` 을 돌려준다.
- `agent-gui.tui` 는 `core.layout.select {tab}` 으로 터미널 탭을 고른다. 머리의 `TUI` 버튼(element `agent-gui.tui`)이 이것을 실행한다.

모든 GUI 탭이 이 명령을 등록하고 [섹션](#섹션)도 `agent-gui.show` 를 등록하므로, 사이드바가 섹션을 담는 동안 명령이 돈다.

## 섹션

섹션 `agent-gui.actions`(`ui/actions.html`, `src/section.ts`)는 사이드바에 놓이는 이 플러그인의 view 이고 높이는 120 포인트다. 플러그인은 이 섹션을 담은 사이드바 세트 `agent-gui.agents` 를 선언하고 기본으로 오른쪽 창 사이드바에 연결한다. 사람은 어느 사이드바에나 둘 수 있다. 섹션은 창의 에이전트 탭, 곧 `terminalPlugin` 의 터미널 플러그인 탭 중 프로그램 상태가 에이전트 앱(`claude-code`, `codex`)인 탭을 제목과 `agent-gui.show {tab}` 을 실행하는 `GUI` 버튼(element `agent-gui.actions.open`)과 함께 보인다. 섹션이 `agent-gui.show` 를 제공하므로 GUI 탭이 없어도 명령이 돈다. 섹션은 [탭 액션](#탭-액션)을 돌린다. 섹션 view 는 사이드바가 접히거나 `tabs` 세트의 탭이 선택되지 않아도 계속 돌므로, 보이는 스페이스의 사이드바가 섹션을 담는 동안 액션이 있고, 어떤 사이드바도 담지 않으면 액션은 끝난다.

## 탭 액션

섹션은 설정 `terminalPlugin` 의 터미널 플러그인을 통해 `core.grid` 의 각 에이전트 탭에 라벨 `GUI` 의 액션 `agent-gui.show` 를 건다(`src/action-host.ts`). 그 탭의 표면에서 `<plugin>.action.set {tab, id: "agent-gui.show", label: "GUI", owner: "agent-gui"}`. 탭이 에이전트 앱을 도는 동안 한 번, 끝난 뒤 다시 돌면 다시, 거절된 설정은 `core.grid` 의 다음 값에서 다시 걸고, 거절 글은 view 의 오류 기록으로 간다. 플러그인 id 는 설정 값이며 고정된 이름이 아니고, 터미널 플러그인은 이 플러그인의 의존이 아니다. core 는 범주 설정이 가리키는 플러그인을 view 의 의존으로 다루고, 호출은 `runtime.command.run {name, params, surface}` 에 그 탭의 표면을 적으므로 설정이 그 탭에 닿는다.

섹션은 그런 탭마다 그 표면에서 `runtime.status.watch {name, surface}` 로 `<plugin>.actions` 를 지켜본다. 값은 `{actions, presses, sequence}` 이고, `presses` 는 마지막 누름들 `{tab, id, owner, seq, at}`, `sequence` 는 마지막 누름의 `seq` 다. 첫 값의 `sequence` 가 시작점이다. 뒤의 값마다 마지막으로 처리한 것보다 큰 `seq` 의 누름을 목록 순서대로 처리하므로, watch 가 뒤의 값으로 합친 누름도 처리된다. owner `agent-gui` 의 액션 `agent-gui.show` 누름은 `agent-gui.show` 처럼 그 탭의 GUI 탭을 열거나 고른다.

## 자동 GUI

설정 페이지 `agent-gui` 의 섹션 `자동 GUI` 에는 에이전트 앱마다 스위치가 있다. `claude-code` 의 `autoClaude`, `codex` 의 `autoCodex` 이고 둘 다 기본은 꺼짐이다. [섹션](#섹션)은 `core.grid` 의 탭이 에이전트 앱을 시작할 때 설정을 읽고, 그 앱의 스위치가 켜져 있으면 `agent-gui.show` 처럼 그 탭의 GUI 탭을 열어 고른다. 시작마다 한 번 연다. 같은 에이전트의 다음 값은 아무것도 열지 않고, 탭의 프로그램이 에이전트 앱을 떠난 뒤의 새 시작은 다시 연다. 섹션이 본 첫 값의 에이전트 탭은 그보다 먼저 시작했으므로 열지 않아서, 창을 다시 불러와도 GUI 탭이 열리지 않는다.

## 따라가기

GUI 탭은 터미널 탭의 세션을 따라간다(`src/follow.ts`). 두 status 를 지켜본다. 프로그램 상태와 함께 터미널 탭을 담은 `core.grid`, 그리고 agents 플러그인이 세션의 새 레코드를 읽으면 그 탭의 행이 바뀌는 `agents.session.list`. 프로그램 상태, 탭의 존재, 행이 바뀌면 세션을 다시 읽고, 같은 값이면 읽지 않는다. 읽는 동안 바뀌면 그 뒤에 한 번 더 읽는다.

첫 읽기는 `agents.session.read {tab, from: 0, count: 1}` 로 세션과 전체 수를 묻고, 마지막 200 항목을 싣는다. 다시 읽기는 실린 항목의 끝, 또는 아직 돌던 첫 실린 호출에서 시작하므로, 끝난 호출은 결과와 함께 다시 그려진다. agents 플러그인의 페이지는 도는 호출을 모두 담는다. 다른 세션(clear 뒤 등)이나 실린 항목보다 적은 전체 수가 오면 새 세션의 마지막 200 항목부터 다시 시작한다. `agent-gui.older` 는 첫 실린 항목 앞의 200 항목을 싣는다. 항목 뒤에 GUI 는 `agents.session.meta {tab}` 을 읽는다. 거절된 읽기는 읽기가 성공할 때까지 머리 아래 오류 줄에 그 글을 보인다.

머리는 세션 제목과 터미널 탭의 프로그램 상태를 보인다. `작업 중`, `응답 필요`, `대기`, `오류`, 프로그램이 에이전트 앱이 아니거나 프로그램 상태가 없는 탭은 `에이전트 끝남`([전환](#전환)), 창에 탭이 없으면 `터미널 탭 없음`. status `agent-gui.view` 는 `{tab, paired, session, title, program, from, total, queue, wait, panel, error}` 를 담는다.

## 대화

대화는 항목마다 element 이름 `agent-gui.row` 와 `data-kind` 를 가진 행 하나를 그린다(`src/rows.ts`, `src/conversation.ts`).

- **프롬프트**(`user`): 사람의 글. `/compact` 같은 명령은 인자와 함께 칩으로, 셸 줄은 `! <줄>` 로, 이미지 수를 보인다.
- **답**(`text`): markdown 을 요소로 그린다. 펜스 코드, 제목, 체크 표시가 있는 목록, 인용, 표, 구분선, 문단, 그리고 인라인 코드, 굵게, 기울임, 링크(주소는 title). 글은 결코 마크업이 되지 않는다.
- **thinking**: 접혀 있고 시간을 보인다.
- **호출**(`tool`): `<표시> <대상> <동사>` 줄에 짧은 결과와 호출 시간([호출](#호출)), 종류를 담은 `data-tool`, 상태를 담은 `data-state`. 동사는 종류와 상태를 따른다. `명령 실행 중`, `편집함`, `편집함 · 실패` 처럼. 줄 아래에 종류별로: 셸 호출은 명령과 출력, 쓰기는 경로와 diff, 읽기는 경로, 서브에이전트는 종류·백그라운드 표시·호출 수·토큰·시간·모델과 도는 동안의 마지막 호출, 접힌 지시와 결과([서브에이전트](#서브에이전트)), 할 일 호출은 목록, 플랜은 markdown, 질문은 질문·선택지·답, 보낸 메시지는 받는 쪽과 글, MCP 호출은 서버와 도구, 접힌 입력과 결과, 검색·웹·스킬·기타 도구는 접힌 결과. 실패한 호출은 오류 글을 보인다. 12줄보다 긴 출력은 처음 12줄을 보이고 나머지는 접는다.
- **묶음**: 잘 끝난 연속된 읽기와 검색은 접힌 한 행 `파일 N개 읽음 · 검색 M회` 가 된다. 사이의 빈 thinking 은 묶음을 끊지 않는다. `parent` 가 서브에이전트 호출인 호출은 행이 아니라 그 서브에이전트의 행 안에 그린다.
- **메시지**(`message`): 다른 세션의 메시지는 `←`, 이름과 폴더, 그 보고가 답하는 메시지와 함께. 세션이 보낸 메시지는 `→` 와 받는 쪽을 보이는 종류 `message` 의 호출이다.
- **턴**: 턴의 시간과 함께 `턴 완료`.
- **시스템**: 요약과 함께 백그라운드 작업 알림 `백그라운드 작업 완료`·`실패`·`중단됨`, 앞뒤 토큰과 함께 압축, 요약(recap), 터미널 제어 문자를 뺀 명령 출력, 오류와 훅 오류, 예약 실행, 목표, 계획 모드의 시작과 끝, 앱의 요청, 보낸 메시지의 전달.

행은 항목이 그대로인 동안 같은 키를 가진다. 프롬프트·답·호출·메시지의 식별자, 묶음의 첫 호출 식별자, 또는 항목의 인덱스. 다시 그리기는 내용이 바뀐 행만 새로 만들고 다른 행의 요소는 그대로 두므로, 사람이 연 접힌 블록은 열린 채로 남는다. 사람이 끝에 두는 동안 보기는 대화의 끝을 따라간다. 끝에서 24 포인트 안에서 끝나는 사람의 스크롤은 따라가기를 켜고, 그보다 위의 스크롤은 끈다. GUI 는 다른 무엇으로도 이를 정하지 않는다. 따라가는 동안 페이지의 그리기마다(행과 대화 아래 줄들을 그린 뒤) 그리고 자리를 차지하는 대기 카드처럼 대화의 크기가 바뀔 때마다 끝으로 스크롤한다. [재개](#재개) 뒤처럼 새로 짝을 지으면 다시 끝을 따라가고, 복원된 탭의 저장된 자리([전환](#전환))는 따라가기를 끈다. 첫 실린 항목이 세션의 첫 항목이 아니면 행 위에 `이전 항목 N개 더 보기` 버튼(element `agent-gui.older`)이 서고 `agent-gui.older` 를 실행한다([따라가기](#따라가기)).

## 호출

호출의 짧은 결과는 결과에 있는 것만 말한다(`src/summaries.ts`). 읽기의 줄 수, 쓰기의 `+추가 −삭제`, 검색의 결과 수, 셸 명령의 출력 줄 수, 백그라운드로 도는 명령의 `백그라운드`. 그런 수가 없는 호출과 아직 도는 호출은 요약이 없다.

쓰기 호출의 diff 는 그 구조화 패치이고, 각 hunk 의 시작부터 번호를 매기며, 마지막 줄바꿈 없음 같은 패치의 알림 줄도 보인다. 패치가 없는 호출은 옛 글과 새 글의 차이를 보이고(앞뒤의 같은 줄은 문맥), 쓴 내용만 있으면 추가 줄로 보인다.

## 서브에이전트

서브에이전트 호출은 종류, 설명, 백그라운드 여부를 보인다(`src/subagents.ts`). 호출 수와 토큰은 결과에서 온다. 도는 동안 호출 수는 페이지에서 `parent` 가 그 호출인 호출의 수이고, 마지막 호출은 그중 가장 늦은 것이다. 진행을 짐작하지 않는다.

## 입력 대기열

사람이 보낸 줄은 GUI 탭의 입력 대기열(`src/input-queue.ts`)에 들어가 세 층을 지난다.

1. **입력**: `agents.session.submit` 이 세션에 줄을 입력한다. 줄은 `injecting` 이다.
2. **수신**: 에이전트가 줄을 받는다. 대기열에 둔 프롬프트(meta 값의 `queue`)나 대화의 프롬프트로. 줄은 `awaiting` 이다.
3. **프롬프트**: 같은 글의 프롬프트가 대화에 나타나고, 줄은 대기열을 떠난다.

대기열은 공백을 접어 글을 비교한다. 한 번에 한 줄만 입력하므로 줄은 보낸 순서대로 세션에 닿는다. 프로그램이 사람을 기다리는 동안 줄은 `held` 이고, 기다림이 끝나면 대기열이 다시 돈다. 그래서 줄이 사람이 보지 않은 질문에 답하는 일은 없다. 거절된 입력은 한 번 더 시도하고, 그다음에는 거절 사유와 함께 `stuck` 으로 멈춘다. 입력된 줄은 다시 입력하지 않는다. 에이전트가 5초 안에 받지 않은 입력은 `stuck` 으로 멈추고, 사람이 지우거나 다시 보낸다. 사람이 터미널 탭에서 친 프롬프트는 같은 글의 보류 중인 줄을 확인하지 않는다.

중지 뒤 에이전트는 중지된 프롬프트를 입력 줄에 되돌려 놓고, 입력한 줄은 그 뒤에 입력되므로 에이전트는 둘을 한 프롬프트로 받는다. 그래서 프롬프트나 대기 프롬프트가 입력한 줄과 같거나, 그 줄을 앞이나 뒤에서 공백으로 다른 글과 이으면 그 줄을 확인한다. 멈춘 줄도 그렇다. 한 프롬프트는 이렇게 잇는 입력한 줄을 오래된 것부터 모두 확인하고, 다른 낱말 안의 글은 아무 줄도 확인하지 않는다. 그런 프롬프트는 GUI 의 줄이라 `터미널에서 입력` 을 보이지 않는다. agents 플러그인에는 에이전트의 입력 줄을 비우는 명령이 없으므로 GUI 는 입력 전에 되돌아온 글을 지우지 않고, 이어진 프롬프트가 사람이 대화에서 보는 그대로 에이전트에 닿는다. 내려졌다 복원된 탭은 awaiting 줄은 그대로 기다리고, 입력의 답을 받지 못한 줄은 stuck 으로, 나머지는 다시 보류한다.

## 상태줄

대화 아래 상태줄(element `agent-gui.status-line`, `src/status-line.ts`)은 다음을 보인다.

- 터미널 탭의 프로그램 상태 `작업 중`, `응답 필요`, `대기`, `에이전트 없음`. 작업 중이면 meta 값의 열린 턴이 시작한 뒤의 시간이 매초 늘어난다.
- meta 값의 컨텍스트 토큰과 미터, 컨텍스트 창에 대한 백분율. 창은 meta 값의 창이고, 없으면 200,000 토큰이며 그때 미터의 title 이 그것을 밝힌다.
- 도는 백그라운드 작업의 수, 권한 모드, 모델.

## 입력

입력 칸(element `agent-gui.input`)과 보내기 버튼(element `agent-gui.send`)은 `agent-gui.send {text}` 를 실행한다. Enter 는 보내고, Shift+Enter 는 줄을 바꾸며, 칸의 변경은 아무것도 실행하지 않는다. 보내기 버튼은 칸의 글을 params 로 가진다. 보내기는 `agents.session.submit` 이 한 줄만 받으므로 줄바꿈을 공백으로 이어 글을 [입력 대기열](#입력-대기열)에 넣고, 칸이 보낸 글을 담고 있으면 칸을 비운다. 다른 곳에서 온 보내기는 사람의 초안을 남긴다.

칸 위의 대기열 칩(element `agent-gui.queue.chip`)은 대기열의 각 줄과 상태를 보인다. `입력 중`, `대기열`, `응답 대기 중 보류`, `보류`, `다시 시도: <거절>`, `멈춤: <사유>`. 보류되었거나 멈춘 줄에는 `agent-gui.queue.remove {index}` 를 실행하는 지우기 버튼(element `agent-gui.queue.remove`)이 있다. 그 뒤로, 에이전트가 대기열에 두었고 GUI 의 줄이 대신하지 않는 프롬프트(사람이 터미널 탭에서 친 줄 등)마다 `에이전트 대기열` 칩이 선다. 대기열은 읽을 때마다 마지막으로 본 끝 뒤의 항목에 있는 프롬프트와 meta 값의 대기 프롬프트를 본다. 새 세션은 첫 실린 항목부터 프롬프트를 보인다.

## 대기

터미널 탭의 프로그램이 `blocked` 인 동안 대기 카드(`src/wait.ts`, element `agent-gui.wait`)가 입력 위에 선다. 상태가 `waiting` 인 마지막으로 불러온 호출이 대기를 정한다. 종류 `question` 의 호출은 질문이고 각 질문의 머리와 글을 보인다. 종류 `plan` 의 호출은 플랜 승인이고 플랜을 markdown 으로 보인다. 다른 호출은 권한 요청이고 호출의 이름과 대상을 보인다. 기다리는 호출이 없는 대기, 곧 로그인이나 MCP 서버의 양식은 GUI 가 답할 수 없는 대기다. 카드는 그렇게 말하고 선택지를 두지 않는다.

질문, 플랜 승인, 권한 요청이면 GUI 는 대기마다 한 번, 항목이 늘면 다시 `agents.session.choices {tab}` 을 읽고, 각 선택지 `{index, text, current}` 를 `agent-gui.answer {index, text}` 를 실행하는 버튼(element `agent-gui.wait.choice`)으로 보인다. 이 명령은 `agents.session.answer {tab, index, text}` 를 부르고 선택지를 다시 읽는다. 화면이 같은 호출의 다음 질문을 물을 수 있기 때문이다. 커서의 선택지는 굵다. 거절된 읽기는 `선택지를 읽지 못했다: <글>`, 빈 목록은 `화면에 선택지가 없다.` 를 보인다. 모든 카드에는 `agent-gui.tui` 를 실행하는 `터미널에서 답하기` 버튼(element `agent-gui.wait.terminal`)이 있다. `agent-gui.view` 는 대기의 종류를 `wait` 으로 알린다: `permission`, `question`, `plan`, `other`, `null`.

## 패널

세션 패널(`src/panel.ts`, element `agent-gui.panel`)은 대화 오른쪽에 서고 `agents.session.meta` 의 값을 접이식 카드로 이 순서로 보인다. 환경(폴더, git 폴더의 브랜치, worktree, 모델, 권한 모드, 추가 폴더), 사용량(컨텍스트 토큰, 압축, 턴, 비용, 바뀐 줄), MCP 서버(실패, 연결 중, 연결된 서버와 그 수), 파일(쓴 파일과 그 동작, 횟수), 풀 리퀘스트, 백그라운드 작업(각 작업과 상태), 요약(recap). 값이 없는 카드는 그리지 않고, meta 값이 없는 세션은 `세션 정보가 아직 없다.` 를 보인다. 패널은 처음에 보이고 카드 환경과 사용량이 열려 있다. 헤더의 `패널` 버튼(element `agent-gui.panel.toggle`)은 `agent-gui.panel {open}` 을 실행해 패널을 보이거나 숨기고, `open` 이 없으면 바꾼다. `agent-gui.view` 는 이를 `panel` 로 알린다. 패널은 meta 값이 바뀔 때만 다시 그리고, 각 카드의 접힘은 다시 그려도 유지된다.

## 중지

터미널 탭의 에이전트가 일하는 동안 `중지` 버튼(element `agent-gui.stop`)이 입력과 보내기 버튼 사이에 선다. 이는 `agent-gui.stop` 을 실행하고, 명령은 `agents.session.interrupt {tab}` 을 부른다. agents 플러그인은 사람이 터미널 탭에서 누르듯 그 탭이 보이는 소유 세션에 Escape 를 치고, 에이전트는 턴을 끝낸다. 거절은 명령의 오류이고 거절한 터미널 탭에 대해 버튼을 숨기므로, agents 플러그인이 멈출 수 없는 세션에는 아무 일도 하지 않는 버튼이 없다. 거절은 그 탭의 것이다. 그 뒤 GUI 가 따라가는 탭, 곧 [재개](#재개)한 세션의 탭은 에이전트가 일하는 동안 버튼을 보이고, 거절한 탭의 중지가 성공하면(노출에서 실행한 `agent-gui.stop` 등) 그 탭에서도 다시 보인다.

## 전환

GUI 탭은 같은 카드의 다른 탭이 보이는 동안 view 를 지키므로, 스크롤 위치, 초안, 패널, 접힘이 그대로 남는다. view 의 재시작과 메모리 절약을 위해 표면은 `unload` `{format: 1, maxBytes: 65536}` 를 선언하고, 바뀔 때마다 300 ms 뒤 `tab.state.write` 로 상태 `{draft, panel, cards, scroll, queue, terminal, tab}` 를 쓴다. `scroll` 은 대화 끝이면 `{end: true}`, 아니면 `{end: false, key, offset}` 으로 보이는 첫 행의 키와 그 위가 보기 위로 올라간 거리다. `queue` 는 입력 대기열의 줄, `terminal` 은 터미널 탭에서 친 프롬프트의 식별자 마지막 200개, `tab` 은 GUI 탭이 따라가는 터미널 탭이다([재개](#재개)). 시작할 때 탭은 `tab.state.read` 를 한 번 읽어 초안, 패널, 열린 카드, 대기열 줄을 다시 보이고, 저장된 `tab` 을 따라가며(입력 중이던 줄은 멈춤, [입력 대기열](#입력-대기열)), 대화가 저장된 행을 가지면 그리로 스크롤한다.

GUI 의 줄이 나타내지 않는 세션의 새 프롬프트는 터미널 탭에서 친 것이다. 그 행은 `터미널에서 입력` 을 보인다. 첫 읽기의 프롬프트는 지난 기록이라 표시하지 않는다.

터미널 탭이 에이전트 앱(`claude-code`, `codex`)을 돌지 않는 동안, 곧 에이전트가 셸로 나간 뒤에는 헤더가 `에이전트 끝남` 을 보이고 그 아래 줄(element `agent-gui.ended`)이 `에이전트가 끝났다. 터미널 탭에서 다시 시작하면 이어서 따라간다.` 를 말한다. 창에 그 탭이 없으면 `터미널 탭이 닫혔다. 대화는 마지막으로 읽은 데까지 보인다.` 를 말하고 입력은 꺼진다. 대화는 남는다. 이 줄에는 `재개` 버튼(element `agent-gui.ended.resume`, [재개](#재개))과 `터미널 탭으로` 버튼(element `agent-gui.ended.terminal`)이 있다. 탭에서 에이전트가 다시 돌면 프로그램 상태가 바뀌고, GUI 는 세션을 다시 읽어 따라가며, 새 세션이면 마지막 항목부터 읽는다. 거절된 읽기의 오류 줄에는 `다시 읽기` 버튼(element `agent-gui.reconnect`)이 있고, 이는 `agent-gui.reconnect` 를 실행해 세션을 곧바로 다시 읽는다.

속성 `hidden` 을 가진 요소는 클래스가 정한 display 와 상관없이 자리를 차지하지 않는다. 페이지와 섹션의 스타일이 다른 모든 규칙보다 앞서 `[hidden]` 을 숨기므로, 끝남 줄, 오류 줄, `재개`, `중지`, 대기 카드는 제 상태에서만 보인다.

## 재개

`agents.session.meta` 의 메타 값은 세션의 종류, 세션, 폴더 `cwd`, 에이전트 앱의 홈을 알리고, `agents.session.resume` 이 이 넷을 받는다. 터미널 탭이 에이전트 앱을 돌지 않거나 창에 터미널 탭이 없는 동안, GUI 가 마지막으로 읽은 메타 값이 넷을 모두 알리면 끝남 줄이 `재개` 버튼(element `agent-gui.ended.resume`)을 보인다. 이는 `agent-gui.resume` 을 실행하고, 명령은 그 값으로 `agents.session.resume {kind, session, cwd, home}` 을 부른다. agents 플러그인은 세션을 이어 가는 소유 터미널 세션을 열어 현재 카드의 새 터미널 탭에 보이고 `{session}` 을 돌려준다. GUI 는 `core.grid` 가 파라미터 `session` 이 그 소유 세션인 탭을 가질 때까지 길어야 10초 기다린 뒤 그 탭과 짝을 짓는다. status `agent-gui.view` 는 `tab` 에 그 탭을 알리고, 중지, 입력, 대기, [TUI] 가 그 탭에 작용하며, GUI 는 그 세션을 처음부터 읽고 첫 읽기의 프롬프트는 지난 기록으로 본다. 명령은 `{session, tab}` 을 돌려준다.

탭은 자기 파라미터를 바꿀 수 없으므로 GUI 탭의 파라미터 `tab` 은 처음 터미널 탭으로 남는다. 탭 상태가 따라가는 탭을 지니므로 다시 시작한 GUI 탭도 그 탭을 따라간다([전환](#전환)). 새 터미널 탭의 `agent-gui.show` 는 이 탭 옆에 그 탭만의 GUI 탭을 연다.

거절된 `agents.session.resume`, 세션 없는 답, 넷을 다 갖추지 못한 메타 값, 제때 탭을 보이지 않는 창은 명령의 오류이자 오류 줄의 `재개하지 못했다: <글>` 이다. GUI 탭은 짝을 그대로 둔다.

## 픽스처

테스트는 `test/fixtures/session-replay.json` 에서 대화를 읽는다. 녹화된 Claude Code 세션에 대해 agents 노출이 준 답이다. agents 플러그인 체크아웃에서 한 번 만든다. 그 mock window 가 마스킹된 타임라인 `test/mock/timelines/claude.jsonl` 을 재생하고, 녹화의 각 줄을 입력하며, 스크립트는 각 줄 전과 답 뒤에 `window.read({count: 1000})`, `window.meta()`, 행을 저장한다. mock 홈과 머신의 폴더는 `{mock}`, `{mock-slug}`, `{tasks}` 가 되고, 메타 값은 홈 `{mock}/home` 을 지닌다. 스크립트는 [영문 명세](gui.md#fixture)에 있다.

이 저장소의 테스트는 agents 플러그인의 어떤 것도 import 하지 않는다. 픽스처를 그 노출의 답으로 읽는다.
