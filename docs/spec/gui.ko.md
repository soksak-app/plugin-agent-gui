# 에이전트 GUI

[English](gui.md)

GUI 는 터미널 탭에서 도는 에이전트 세션의 대화를 core 의 탭 오버레이로 그 탭 위에 그린다. 탭은 제목, 탭 줄의 자리, 프로그램과 함께 카드의 탭 하나로 남고, GUI 는 보이는 동안 그 내용을 덮는다. 세션에 쓰는 것은 여전히 터미널 하나다. GUI 는 agents 플러그인의 노출로 세션을 읽고, 같은 노출로 세션에 입력한다. GUI 는 세션 파일이나 에이전트의 폴더를 읽지 않는다.

## 매니페스트

플러그인 `agent-gui`(패키지 `soksak-plugin-agent-gui`)는 다음을 선언한다.

- 에이전트 앱을 도는 터미널 탭 위의 라벨 `GUI` 의 탭 오버레이 `gui`. 페이지는 view 페이지 `ui/gui.html` 이다([탭 오버레이](#탭-오버레이)).
- 플러그인을 불러온 창마다 하나씩 도는, 그리는 것이 없는 view 페이지 `ui/service.html` 의 서비스([서비스](#서비스)).
- `requires` `["terminal"]`. 오버레이가 덮는 탭의 범주다.
- `engines.soksak` `^0.0.74` 와 core 의 플러그인 API 0.0.74. 탭 오버레이를 주는 출시다.
- `dependencies` `{"@soksak/plugin-agents": ">=0.0.21"}`. 주어진 탭에서 세션을 재개하는 출시다. view 는 자기 플러그인이 여기 적은 플러그인의 선언된 명령과 status 만 쓸 수 있다(core 의 view 표면 명세). GUI 는 그것을 제공하는 agents 플러그인의 `agents.session.warnings`([경고](#경고)), `agents.session.read`, `agents.session.meta`, `agents.session.submit`, `agents.session.choices`, `agents.session.answer`, `agents.session.interrupt`, `agents.session.clear`, `agents.session.resume` 과 status `agents.session.list` 를 쓴다. 이 호출은 표면을 적지 않는다. core 는 의존 플러그인의 명령을 그 플러그인의 서비스가 등록했으면 서비스에서, 아니면 그 명령을 등록한 그 플러그인의 표면에서 실행하며, agents 플러그인은 서비스에서 등록한다.

플러그인은 탭 표면을 선언하지 않으므로 카드에 탭을 더하지 않고 추가 메뉴에도 없으며, 터미널 플러그인 설정도 없다. core 가 범주 `terminal` 의 모든 플러그인 탭에 오버레이를 주고, 세션에 쓰는 것은 agents 플러그인이다.

## 데이터

모든 값은 agents 플러그인에서 온다.

- `agents.session.read {tab, from?, count?}` 는 페이지 `{tab, kind, session, title, total, from, next, items, tools}` 를 준다. 항목은 프롬프트(`user`), 답(`text`), thinking(`thinking`), 호출(`tool`, 호출 내용은 `tools[id]`), 턴 끝(`turn`), 시스템 행(`system` 과 `subtype`), 다른 세션의 메시지(`message`) 중 하나다.
- `agents.session.meta {tab}` 은 상태줄 값을 준다. 모델, 권한 모드, 컨텍스트 토큰, 백그라운드 작업, 에이전트가 대기열에 둔 프롬프트, 열린 턴, 추론 노력과 계정의 속도 제한 `status {effort, rateLimits}`, 그리고 agents 플러그인의 relay 가 있으면 세션이 기다리는 것 `wait {kind, tool, message}`.
- `agents.session.submit {tab, text}` 는 세션에 한 줄을 입력한다.
- `agents.session.choices {tab}` 는 기다리는 프로그램의 화면이 보이는 선택지 `{index, text, current}` 를 주고, `agents.session.answer {tab, index, text?}` 가 하나를 고른다([대기](#대기)).
- `agents.session.interrupt {tab}` 는 세션의 턴을 멈춘다([중지](#중지)).
- `agents.session.clear {tab}` 은 중지가 되돌려 놓은 프롬프트 같은 에이전트의 입력 줄을 비운다([입력 대기열](#입력-대기열)).
- `agents.session.resume {kind, session, cwd, home, tab}` 은 에이전트가 끝난 터미널 탭에서 세션을 재개한다([재개](#재개)).

`src/session.ts` 가 이 응답을 읽고, GUI 가 그리는 멤버가 없는 응답은 거절한다.

## 탭 오버레이

`plugin.json` 은 core 매니페스트의 멤버 `tabOverlays` 로 탭 오버레이 `agent-gui.gui` 를 선언한다.

```json
"tabOverlays": [{ "id": "gui", "label": "GUI", "on": { "category": "terminal", "apps": ["claude-code", "codex"] }, "composition": { "kind": "view", "page": "ui/gui.html" } }]
```

core 는 범주 `terminal` 플러그인의 탭 중 프로그램 상태가 `claude-code` 나 `codex`, 곧 [자동 GUI](#자동-gui)의 에이전트 앱(`src/auto-gui.ts` 의 `AGENT_APPS`)을 담은 모든 탭에, 애플리케이션이나 사람이 고른 사이드바와 상관없이, 이 플러그인의 페이지가 돌지 않아도 오버레이를 준다. 그런 탭의 카드 머리는 토글 `GUI`(element `core.tab.overlay`)를 그리고, 누르면 `core.tab.overlay {tab, overlay: "agent-gui.gui", shown}` 이 돈다. `core.grid` 는 탭의 `overlays` 에 오버레이와 보이는지를 알린다. 처음 보일 때 표면 `overlay/<tab>/agent-gui.gui` 가 생기고, 그 시작 값의 `params` `{tab}` 이 GUI 가 사는 내내 따라가는 터미널 탭이다(`src/main.ts`). 오버레이는 탭이 사는 동안 산다. 숨겨도 view 는 남고, 열린 오버레이는 탭의 프로그램 상태가 바뀌어도 탭의 오버레이로 남으므로, 같은 탭에서 끝났다가 다시 시작한 에이전트는 GUI 를 그대로 가진다([전환](#전환)). 보이는 오버레이는 탭의 자리를 차지하고, 탭은 카드의 보이는 탭으로 남는다.

core 의 토글이 탭의 GUI 와 터미널 사이를 오간다. GUI 안에서는 `agent-gui.tui` 가 `core.tab.overlay {tab, overlay: "agent-gui.gui", shown: false}` 로 오버레이를 숨겨 탭이 터미널을 보이게 한다. [대기](#대기) 카드의 `터미널에서 답하기` 와 끝남 줄의 `터미널 보기`([전환](#전환)) 버튼이 이를 실행한다. GUI 는 자기 토글을 그리지 않는다.

오버레이는 `tab.*` 를 비롯해 탭을 보이는 view 호출을 하지 않는다. core 가 탭 오버레이에는 그 호출을 거절하기 때문이다. 탭은 제 제목을 지키고, GUI 는 탭 상태를 쓰지 않는다.

## 서비스

플러그인은 서비스 `{"page": "ui/service.html"}`(`src/service.ts`, `src/service-main.ts`)를 선언한다. 서비스는 그리는 것이 없는 이 플러그인의 view 로, core 가 플러그인을 불러온 창마다 하나씩, 창이 시작하거나 플러그인을 불러온 때부터 플러그인이 꺼지거나 지워지거나 창이 닫힐 때까지 돌리며, 레이아웃, 사이드바, 애플리케이션의 사이드바 세트와 상관없다. 표면은 `service/<window>/agent-gui` 다. `core.grid` 를 지켜보고 그 값으로 [자동 GUI](#자동-gui)를 돌리므로, 창에 열린 GUI 가 없어도 에이전트를 시작한 탭 위에 GUI 가 보인다. 명령을 제공하지 않고, 아무것도 그리지 않으며, element 를 등록하지 않고, 터미널 플러그인에 아무것도 보내지 않는다.

플러그인에는 섹션과 사이드바 세트가 없다. 에이전트 탭마다의 GUI 토글은 core 가 선언으로 그리고([탭 오버레이](#탭-오버레이)), 자동 GUI 는 플러그인의 기능이므로 서비스에 속하고 사이드바와 상관없다.

## 자동 GUI

설정 페이지 `agent-gui` 의 섹션 `자동 GUI` 에는 에이전트 앱마다 스위치가 있다. `claude-code` 의 `autoClaude`, `codex` 의 `autoCodex` 이고 둘 다 기본은 꺼짐이다. [서비스](#서비스)는 `core.grid` 의 탭이 에이전트 앱을 시작하고 오버레이 `agent-gui.gui` 를 줄 때 설정을 읽는다. 그 앱의 스위치가 켜져 있고 오버레이가 숨어 있으면 `core.tab.overlay {tab, overlay: "agent-gui.gui", shown: true}` 로 탭 위에 GUI 를 보인다. 시작마다 한 번 보인다. 같은 에이전트의 다음 값은 아무것도 보이지 않으므로 사람이 숨긴 GUI 는 숨은 채로 남고, 탭에서 에이전트가 끝났다가 다시 시작한 것처럼 탭의 프로그램이 에이전트 앱을 떠난 뒤의 새 시작은 다시 보인다. 서비스가 처음 보는 값의 에이전트 탭은 그보다 먼저 시작했으므로 아무것도 보이지 않는다. 창을 다시 불러오면 탭이 보이는 것으로 저장한 오버레이가 다시 보인다. 거절된 보이기는 `auto GUI <tab>: <글>` 로 서비스의 오류 기록에 간다.

## 따라가기

GUI 는 터미널 탭의 세션을 따라간다(`src/follow.ts`). 두 status 를 지켜본다. 프로그램 상태와 함께 터미널 탭을 담은 `core.grid`, 그리고 agents 플러그인이 세션의 새 레코드를 읽으면 그 탭의 행이 바뀌는 `agents.session.list`. 프로그램 상태, 탭의 존재, 행이 바뀌면 세션을 다시 읽고, 같은 값이면 읽지 않는다. 읽는 동안 바뀌면 그 뒤에 한 번 더 읽는다. agents 플러그인은 프로그램이 에이전트 앱(`claude-code`, `codex`)인 탭만 따라가고 다른 탭의 읽기는 거절하므로, 에이전트가 셸로 끝난 뒤처럼 터미널 탭이 에이전트 앱을 돌리지 않는 동안 GUI 는 아무것도 읽지 않는다.

첫 읽기는 `agents.session.read {tab, from: 0, count: 1}` 로 세션과 전체 수를 묻고, 마지막 200 항목을 싣는다. 다시 읽기는 실린 항목의 끝, 또는 아직 돌던 첫 실린 호출에서 시작하므로, 끝난 호출은 결과와 함께 다시 그려진다. agents 플러그인의 페이지는 도는 호출을 모두 담는다. agents 플러그인은 페이지 항목의 `generation` 을 알린다. 그것이 그대로인 동안 항목은 늘기만 하므로 다시 읽기는 실린 항목의 끝부터 이어 읽고, 턴의 기록이 tracker 가 준 중단을 되돌린 뒤처럼 다른 generation 의 페이지는 세션의 마지막 200 항목부터 다시 시작한다. 다른 generation 의 `agent-gui.older` 는 세션을 다시 읽는다. generation 을 알리지 않는 agents 플러그인이면 다시 읽기는 시작 앞의 마지막 실린 항목도 함께 읽는다. 다른 세션(clear 뒤 등), 실린 항목보다 적은 전체 수, 또는 그 인덱스의 항목이 실린 항목이 아닌(종류나 식별자가 다르거나, 알림이나 턴 끝처럼 식별자 없는 항목은 내용이 다른. 두 알림이 같은 시간을 가질 수 있기 때문이다) 읽기는 세션의 마지막 200 항목부터 다시 시작한다. 그래서 agents 플러그인이 세션 파일의 기록보다 먼저 읽은 화면의 알림처럼 앞선 항목들 사이에 항목을 두어도, 대화는 마지막 페이지가 주는 기록이고 각 항목은 한 번씩이다. `agent-gui.older` 는 첫 실린 항목 앞의 200 항목을 싣는다. 항목 뒤에 GUI 는 `agents.session.meta {tab}` 을 읽는다. 터미널 탭이 에이전트 앱을 돌리는 동안, agents 플러그인이 세션을 아직 읽지 않아서 거절한 읽기, 즉 세션을 찾지 못한 탭(시작할 때 세션을 쓰기 전에 질문을 묻는 Codex 처럼)에 대한 `the session of tab <tab> is not read yet` 이나 아직 따라가지 않는 탭에 대한 `tab <tab> runs no agent of a known kind` 는 오류가 아니다. 머리 아래 줄이 `에이전트가 아직 세션을 기록하지 않았다. 기록이 생기면 대화를 보인다.` 를 말하고, GUI 는 그 읽기가 가져오는 `agents.session.list` 의 탭 행 변화에 세션을 다시 읽는다. 다른 거절된 읽기는 읽기가 성공할 때까지 머리 아래 오류 줄에 `세션을 읽지 못했다: <글>` 을 보이고, 재개 같은 거절된 명령은 그 글을 거기 보인다. 사람에게 보이는 글은 터미널 탭을 식별자가 아니라 `this tab` 으로 부르며(`src/person.ts`), 대기의 선택지 읽기가 거절된 메모도 그렇다. `agent-gui.view` 는 거절의 글을 온 그대로 알린다. 에이전트의 끝이 `tab <tab> runs no agent of a known kind` 로 거절한 읽기처럼, 터미널 탭이 에이전트 앱을 돌리지 않을 때 끝난 읽기는 오류를 보이지 않는다. 끝남 줄이 끝을 알리고([전환](#전환)), 대화는 마지막으로 읽은 그대로 남는다.

머리는 세션 제목과 터미널 탭의 프로그램 상태를 보인다. `작업 중`, `응답 필요`, `대기`, `오류`, 프로그램이 에이전트 앱이 아니거나 프로그램 상태가 없는 탭은 `에이전트 끝남`([전환](#전환)), 첫 값 전처럼 `core.grid` 에 탭이 없으면 `터미널 탭 없음`. status `agent-gui.view` 는 `{tab, paired, session, title, program, from, total, queue, wait, panel, error}` 를 담는다. 표면을 적지 않은 요청은 포커스된 카드의 활성 탭 위에 보이는 GUI 를 고른다.

## 알림

agents 플러그인은 터미널 탭이 카드의 보이는 탭이 아닐 때 턴이 끝나면 알림을 주고 세션을 읽지 않음으로 표시한다. 보이는 GUI 는 자기 탭을 덮고 그 탭은 카드의 보이는 탭으로 남으므로, 사람이 GUI 에서 읽는 세션은 알림을 주지 않고 읽은 채로 남는다. 카드의 다른 탭에 가려진 탭의 GUI 는 알림을 그대로 둔다. GUI 는 보는 쪽을 선언하지 않고 세션을 읽음으로 표시하지 않는다.

## 대화

대화는 항목마다 element 이름 `agent-gui.row` 와 `data-kind` 를 가진 행 하나를 그린다(`src/rows.ts`, `src/conversation.ts`).

- **프롬프트**(`user`): 사람의 글. `/compact` 같은 명령은 인자와 함께 칩으로, 셸 줄은 `! <줄>` 로, 이미지 수를 보인다.
- **답**(`text`): markdown 을 요소로 그린다. 펜스 코드, 제목, 체크 표시가 있는 목록, 인용, 표, 구분선, 문단, 그리고 인라인 코드, 굵게, 기울임, 링크(주소는 title). 글은 결코 마크업이 되지 않는다.
- **thinking**: 접혀 있고 시간을 보인다.
- **호출**(`tool`): `<표시> <대상> <동사>` 줄에 짧은 결과와 호출 시간([호출](#호출)), 종류를 담은 `data-tool`, 상태를 담은 `data-state`. 동사는 종류와 상태를 따른다. `명령 실행 중`, `편집함`, `편집함 · 실패` 처럼. 줄 아래에 종류별로: 셸 호출은 명령과 출력, 쓰기는 경로와 diff, 읽기는 경로, 서브에이전트는 종류·백그라운드 표시·호출 수·토큰·시간·모델과 도는 동안의 마지막 호출, 접힌 지시와 결과([서브에이전트](#서브에이전트)), 할 일 호출은 목록, 플랜은 markdown, 질문은 질문·선택지·답, 보낸 메시지는 받는 쪽과 글, MCP 호출은 서버와 도구, 접힌 입력과 결과, 검색·웹·스킬·기타 도구는 접힌 결과. 사람이 권한 질문에서 거절한 호출은 `denied` 이고 실행되지 않았다. 동사가 그것을 말하고(`명령 실행 안 함 · 거절됨` 처럼), 본문 아래에 사람이 거절에 덧붙인 말과 함께 `사람이 거절해 실행하지 않았다.` 를 보이며, `The user doesn't want to proceed with this tool use. …` 처럼 에이전트가 모델에게 주는 글은 보이지 않는다. 규칙이나 훅이 거절한 호출은 거절의 이유를 보인다. 실패·중단된 호출은 종류와 상관없이 본문 뒤에 결과의 오류 글을 보이며, Claude Code 가 모델을 위해 두른 감싸개 `<tool_use_error>` 는 뺀다. 출력을 쓴 셸 호출은 그 출력을 대신 보인다. 접힌 결과는 잘 끝난 호출의 결과만 보인다. 12줄보다 긴 출력은 처음 12줄을 보이고 나머지는 접는다.
- **묶음**: 잘 끝난 연속된 읽기와 검색은 접힌 한 행 `파일 N개 읽음 · 검색 M회` 가 된다. 사이의 빈 thinking 은 묶음을 끊지 않는다. `parent` 가 서브에이전트 호출인 호출은 행이 아니라 그 서브에이전트의 행 안에 그린다.
- **메시지**(`message`): 다른 세션의 메시지는 `←`, 이름과 폴더, 그 보고가 답하는 메시지와 함께. 세션이 보낸 메시지는 `→` 와 받는 쪽을 보이는 종류 `message` 의 호출이다.
- **중단**(`subtype` `interrupt` 의 `system`, `data-kind` `interrupt`): 중단이 멈춘 턴의 끝. 이유와 함께 `중단됨` 을 보인다. 사람이 터미널 탭에서 Escape 로 또는 [`agent-gui.stop`](#중지)으로 준 이유 `interrupted` 는 `사람이 중단했다`, 다른 이유는 에이전트가 준 그대로다. `data-reason` 이 이유를 담는다. agents 플러그인은 중단을 이 항목으로 주므로 중단은 사람의 프롬프트가 아니다. 에이전트가 중단에 쓴 글은 사람의 줄이 아니기 때문이다. 중단이 멈춘 호출은 상태 `stopped` 와 동사 `중단됨` 을 가진다.
- **턴**: 턴의 시간과 함께 `턴 완료`, 바로 앞의 중단이 멈춘 턴은 `턴 중단됨`. `data-end` 가 `end` 나 `interrupt` 를 담는다.
- **경고**(`subtype` `warning` 의 `system`, `data-kind` `warning`): 에이전트 앱이 화면에만 보인 알림. agents 플러그인이 한 번 준다. 계정이 거절하거나 에이전트가 모르는 모델의 시작 경고가 그렇다. 글 옆에 `⚠ 경고` 를 보인다. 터미널 탭이 f2 로 목록을 보이는 경고의 수 `data.count` 는 `<수>개 · 내용은 터미널 탭에서 f2 로 본다` 를 말한다.
- **시스템**: 요약과 함께 백그라운드 작업 알림 `백그라운드 작업 완료`·`실패`·`중단됨`, 앞뒤 토큰과 함께 압축, 요약(recap), 터미널 제어 문자를 뺀 명령 출력, 오류와 훅 오류, 예약 실행, 목표, 계획 모드의 시작과 끝, 앱의 요청, 보낸 메시지의 전달.

라벨과 시간은 한 줄에 머문다. 오류 행(`data-kind` `error`)은 `오류` 나 `훅 오류` 를 글 옆에 보이고 글이 남은 자리를 차지하며, 호출 줄에서 표시와 시간이 붙은 짧은 결과는 한 줄에 머물고 동사가 남은 자리를 차지하며 단어를 끊는다. 머리 아래 오류 줄은 제 클래스를 가지므로 어떤 행도 그 스타일을 받지 않는다.

행은 항목이 그대로인 동안 같은 키를 가진다. 프롬프트·답·호출·메시지의 식별자, 묶음의 첫 호출 식별자, 또는 항목의 인덱스. 다시 그리기는 내용이 바뀐 행만 새로 만들고 다른 행의 요소는 그대로 두므로, 사람이 연 접힌 블록은 열린 채로 남는다. 사람이 끝에 두는 동안 보기는 대화의 끝을 따라간다. 끝에서 24 포인트 안에서 끝나는 사람의 스크롤은 따라가기를 켜고, 그보다 위의 스크롤은 끈다. GUI 는 다른 무엇으로도 이를 정하지 않는다. 따라가는 동안 페이지의 그리기마다(행과 대화 아래 줄들을 그린 뒤) 그리고 자리를 차지하는 대기 카드처럼 대화의 크기가 바뀔 때마다 끝으로 스크롤한다. [재개](#재개)는 다시 끝을 따라간다. 첫 실린 항목이 세션의 첫 항목이 아니면 행 위에 `이전 항목 N개 더 보기` 버튼(element `agent-gui.older`)이 서고 `agent-gui.older` 를 실행한다([따라가기](#따라가기)).

## 호출

호출의 짧은 결과는 결과에 있는 것만 말한다(`src/summaries.ts`). 읽기의 줄 수, 쓰기의 `+추가 −삭제`, 검색의 결과 수, 셸 명령의 출력 줄 수, 백그라운드로 도는 명령의 `백그라운드`. 그런 수가 없는 호출과 아직 도는 호출은 요약이 없다.

쓰기 호출의 diff 는 그 구조화 패치이고, 각 hunk 의 시작부터 번호를 매기며, 마지막 줄바꿈 없음 같은 패치의 알림 줄도 보인다. 패치가 없는 호출은 옛 글과 새 글의 차이를 보이고(앞뒤의 같은 줄은 문맥), 쓴 내용만 있으면 추가 줄로 보인다.

## 서브에이전트

서브에이전트 호출은 종류, 설명, 백그라운드 여부를 보인다(`src/subagents.ts`). 호출 수와 토큰은 결과에서 온다. 도는 동안 호출 수는 페이지에서 `parent` 가 그 호출인 호출의 수이고, 마지막 호출은 그중 가장 늦은 것이다. 진행을 짐작하지 않는다.

## 입력 대기열

사람이 보낸 줄은 GUI 의 입력 대기열(`src/input-queue.ts`)에 들어가 세 층을 지난다.

1. **입력**: `agents.session.submit` 이 세션에 줄을 입력한다. 줄은 `injecting` 이다.
2. **수신**: 에이전트가 줄을 받는다. 대기열에 둔 프롬프트(meta 값의 `queue`)나 대화의 프롬프트로. 줄은 `awaiting` 이다.
3. **프롬프트**: 같은 글의 프롬프트가 대화에 나타나고, 줄은 대기열을 떠난다.

대기열은 공백을 접어 글을 비교한다. 한 번에 한 줄만 입력하므로 줄은 보낸 순서대로 세션에 닿는다. 프로그램이 사람을 기다리는 동안 줄은 `held` 이고, 기다림이 끝나면 대기열이 다시 돈다. 그래서 줄이 사람이 보지 않은 질문에 답하는 일은 없다. 거절된 입력은 한 번 더 시도하고, 그다음에는 거절 사유와 함께 `stuck` 으로 멈춘다. 입력된 줄은 다시 입력하지 않는다. 에이전트가 5초 안에 받지 않은 입력은 `stuck` 으로 멈추고, 사람이 지우거나 다시 보낸다. 사람이 터미널 탭에서 친 프롬프트는 같은 글의 보류 중인 줄을 확인하지 않는다.

중지 뒤 에이전트는 중지된 프롬프트를 입력 줄에 되돌려 놓고, 그 뒤에 입력한 줄은 그 글 뒤에 입력되어 에이전트가 둘을 한 프롬프트로 받는다. 그래서 [`agent-gui.stop`](#중지) 으로 중지한 뒤 GUI 는 다음 줄을 입력하기 전에 중지한 탭에 `agents.session.clear {tab}` 을 부르고, 그 답을 받은 뒤에야 줄을 입력하므로 줄은 혼자 에이전트에 닿는다. 거부된 지우기는 그 줄의 거부된 입력이라, 줄은 다시 지우기부터 한 번 더 시도한 뒤 거부 사유와 함께 `stuck` 으로 멈추고, 입력 줄에 되돌아온 글이 남아 있는 동안에는 아무것도 입력하지 않는다. 지우기는 중지 뒤 첫 줄에만 속한다. 그 뒤의 줄은, 멈춘 줄 뒤에 사람이 다시 보낸 같은 줄도, 전처럼 입력하므로 거부된 지우기는 대기열이 아니라 한 줄만 멈춘다. 사람이 터미널 탭에서 한 중지는 GUI 가 알지 못하므로, 프롬프트나 대기 프롬프트가 입력한 줄과 같거나, 그 줄을 앞이나 뒤에서 공백으로 다른 글과 이으면 그 줄을 확인한다. 멈춘 줄도 그렇다. 한 프롬프트는 이렇게 잇는 입력한 줄을 오래된 것부터 모두 확인하고, 다른 낱말 안의 글은 아무 줄도 확인하지 않는다. 입력 중이거나 대기 중인 줄을 멈춘 줄보다 먼저 확인하므로, 같은 글의 멈춘 줄 뒤에 다시 보낸 줄이 그 프롬프트의 줄이고, 멈춘 줄은 사람이 지울 때까지 남는다. 그런 프롬프트는 GUI 의 줄이라 `터미널에서 입력` 을 보이지 않는다.

## 상태줄

대화 아래 상태줄(element `agent-gui.status-line`, `src/status-line.ts`)은 다음을 보인다.

- 터미널 탭의 프로그램 상태 `작업 중`, `응답 필요`, `대기`, `에이전트 없음`. 작업 중이면 meta 값의 열린 턴이 시작한 뒤의 시간이 매초 늘어난다.
- meta 값의 컨텍스트 토큰과 미터, 컨텍스트 창에 대한 백분율. 창은 meta 값의 창이고, 없으면 200,000 토큰이며 그때 미터의 title 이 그것을 밝힌다.
- 도는 백그라운드 작업의 수, 권한 모드, 모델. 권한 모드는 세션의 종류에 따라 에이전트 앱이 사람에게 보이는 이름으로 보이고, 식별자는 요소의 title 이다. Claude Code 의 `default` 는 `수동 모드`, `auto` 는 `자동 모드`, `acceptEdits` 는 `편집 자동 수락`, `plan` 은 `계획 모드`, `bypassPermissions` 는 `권한 확인 안 함`, `dontAsk` 는 `묻지 않음` 이다. Codex 의 샌드박스 `read-only` 는 `읽기 전용`, `workspace-write` 는 `작업 폴더 쓰기`, `danger-full-access` 는 `전체 접근` 이다. 다른 모드는 에이전트가 준 그대로 보인다. [패널](#패널)도 같은 이름을 쓴다.
- 모델의 추론 노력 `추론 <effort>` 와 계정의 속도 제한 창마다 남은 몫, 계정의 플랜, 예를 들어 `월간 70% 남음 · <플랜>`. meta 값의 `status {effort, rateLimits}` 에서 오며, agents 플러그인은 두 종류 모두 한 모양 `rateLimits` `{plan, windows: [{name, minutes, usedPercent, resetsAt}]}` 로 준다. 창은 길이로 이름 붙인다. 300분은 `5시간`, 그리고 `일간`, `주간`, `월간`, 그 밖에는 창의 이름이다. 요소의 title 은 각 창이 다시 시작하는 때를 담는다. status 가 없으면 둘 다 보이지 않는다.

## 입력

입력 칸(element `agent-gui.input`)과 보내기 버튼(element `agent-gui.send`)은 `agent-gui.send {text}` 를 실행한다. Enter 는 보내고, Shift+Enter 는 줄을 바꾸며, 칸의 변경은 아무것도 실행하지 않는다. 보내기 버튼은 칸의 글을 params 로 가진다. 보내기는 `agents.session.submit` 이 한 줄만 받으므로 줄바꿈을 공백으로 이어 글을 [입력 대기열](#입력-대기열)에 넣고, 칸이 보낸 글을 담고 있으면 칸을 비운다. 다른 곳에서 온 보내기는 사람의 초안을 남긴다.

칸 위의 대기열 칩(element `agent-gui.queue.chip`)은 대기열의 각 줄과 상태를 보인다. `입력 중`, `대기열`, `응답 대기 중 보류`, `보류`, `다시 시도: <거절>`, `멈춤: <사유>`. 보류되었거나 멈춘 줄에는 `agent-gui.queue.remove {index}` 를 실행하는 지우기 버튼(element `agent-gui.queue.remove`)이 있다. 그 뒤로, 에이전트가 대기열에 두었고 GUI 의 줄이 대신하지 않는 프롬프트(사람이 터미널 탭에서 친 줄 등)마다 `에이전트 대기열` 칩이 선다. 대기열은 읽을 때마다 마지막으로 본 끝 뒤의 항목에 있는 프롬프트와 meta 값의 대기 프롬프트를 본다. 새 세션은 첫 실린 항목부터 프롬프트를 보인다.

## 경고

대화의 경고 수(`data.count` 가 수인 `system` `warning`)는 에이전트 앱이 화면의 패널에만 나열하는 경고를 가리킨다. F2 로 여는 Codex 의 경고 패널이 그렇다. `agent-gui.warnings {index, open?}` 은 `index` 의 항목에 대해 agents 플러그인의 `agents.session.warnings {tab}` 으로 그것을 읽는다. 이 명령은 터미널 탭에서 패널을 열고 경고를 하나씩 읽은 뒤 닫는다. 읽은 경고는 그 항목의 행을 위해 `{phase: "open", warnings: [{category, text}]}` 로 지닌다. `open` 이 false 면 `{phase: "idle"}` 로 다시 접는다. 거절은 사람을 위한 이유와 함께 `{phase: "failed", reason}` 로 지닌다. 일하는 에이전트는 `에이전트가 작업 중이다. 끝나면 다시 시도한다.`, 답을 기다리는 에이전트는 `에이전트가 답을 기다린다. 답한 뒤 다시 시도한다.`, 그리고 `화면에 입력 줄이 없다. 입력 줄이 보이면 다시 시도한다.`, `보일 경고가 없다.`, `화면이 바뀌었다. 다시 시도한다.`, `이 에이전트는 경고 목록이 없다.`, 그 밖에는 탭 식별자를 `this tab` 으로 바꾼 거절의 글이다. 경고 수가 아닌 항목은 `item <index> is no warning count` 로 거절한다. 읽은 경고를 보이는 행은 core 의 컴포넌트 세트가 생기면 그것으로 그린다([대화](#대화)).

## 대기

터미널 탭의 프로그램이 `blocked` 인 동안 대기 카드(`src/wait.ts`, element `agent-gui.wait`)가 입력 위에 선다. 기다리는 호출이 대기를 정한다. 프로그램이 `blocked` 인 동안 아직 열린(`waiting` 이나 `running`) 마지막으로 불러온 호출이 사람의 답을 기다린다. 세션 파일에는 대기가 없어서 agents 플러그인은 권한을 기다리는 호출을 `running` 으로 주기 때문이다. 대화는 그 호출을 상태 `waiting`, 표시 `?`, 동사 `허락 대기 중`(질문과 플랜은 `응답 대기 중`)으로 그리고, 프로그램이 다시 일하면 도는 호출로 그린다. 호출의 종류가 대기를 정한다. 종류 `question` 의 호출은 질문이고 각 질문의 머리와 글을 보인다. 종류 `plan` 의 호출은 플랜 승인이고 플랜을 markdown 으로 보인다. 다른 호출은 권한 요청이고 에이전트의 화면이 묻는 것을 보인다. 호출의 종류에 따른 요청의 종류(`셸 명령`, `파일 읽기`, `파일 편집`, `검색`, `웹 요청`, `MCP 도구 · <서버> · <도구>`, `스킬`, `서브에이전트`, 그 밖에는 도구 이름), 호출의 설명, 호출이 다루는 것(명령, 경로, 주소, 패턴), 그리고 질문 `진행할까요?`(편집은 `이 편집을 할까요?`, 쓰기는 `이 파일을 쓸까요?`)다. 불러온 호출이 대기를 정하지 않는 동안에는 agents 플러그인의 relay 가 주는 meta 값의 `wait {kind, tool, message}` 가 도구로 권한 요청을 정하고 `Bash: touch probe-file.txt` 같은 메시지를 보인다. 열린 호출이 없는 대기는 종류 `other` 다. 로그인, 에이전트 앱이 시작할 때 묻는 질문, MCP 서버의 양식이 그렇다. 화면이 선택지 목록을 보이는 동안 카드는 `응답 필요` 라는 제목으로 `에이전트가 화면의 선택을 기다린다.` 를 말하고, 목록이 없으면 GUI 가 답할 수 없는 대기라고 말하며 선택지를 두지 않는다.

대기의 종류와 상관없이 GUI 는 세션을 읽은 뒤, 또는 agents 플러그인이 세션을 아직 읽지 않았다고 답한 뒤(Claude Code 가 새 폴더의 신뢰를 묻거나 Codex 가 세션을 쓰기 전 시작할 때 훅 검토를 묻는 경우처럼) 대기마다 한 번, 항목이 늘면 다시 `agents.session.choices {tab}` 을 읽고, 각 선택지 `{index, text, current}` 를 `agent-gui.answer {index, text}` 를 실행하는 버튼(element `agent-gui.wait.choice`)으로 보인다. 이 명령은 `agents.session.answer {tab, index, text}` 를 부르고 선택지를 다시 읽는다. 화면이 같은 호출의 다음 질문을 물을 수 있기 때문이다. 커서의 선택지는 굵다. 거절된 읽기는 `선택지를 읽지 못했다: <글>`, 질문·플랜 승인·권한 요청의 빈 목록은 `화면에 선택지가 없다.` 를 보인다. 모든 카드에는 `agent-gui.tui` 를 실행하는 `터미널에서 답하기` 버튼(element `agent-gui.wait.terminal`)이 있다. `agent-gui.view` 는 대기의 종류를 `wait` 으로 알린다: `permission`, `question`, `plan`, `other`, `null`.

agents 플러그인은 화면의 질문 상자를 meta 값의 `wait` 로 읽는다. `{kind, tool, message, title, question, lines, choices, input, actions}` 이고, `input` 은 `{kind: "choice"}` 나 입력란 `{kind: "text", index, placeholder, text}`, `actions` 는 키 줄의 동작인 `choose`(Enter), `amend`(Tab), `cancel`(Esc), 그리고 키와 함께인 `key` 다. 그것이 제목이나 질문을 알리는 동안 답은 그것을 함께 보낸다. `agent-gui.answer {index, text}` 는 `agents.session.respond {tab, action: "choose", index, text, expect: {title, question}}` 를 부르고, `agent-gui.respond {action, index?, text?, key?}` 는 같은 `expect` 와 함께 그 동작으로 `agents.session.respond` 를 부른다. 선택지 index 와 글의 `amend`, 입력란의 `text`, `cancel`, 키 줄의 키와 함께인 `key` 다. 그래서 agents 플러그인은 바뀐 질문에 대한 답을 거절한다. 그것이 없으면 `agent-gui.answer` 는 `agents.session.answer {tab, index, text}` 를 부른다. 거절된 답은 탭을 부르지 않는, 사람을 위한 카드의 줄이다. `화면에 답할 질문이 없다.`, `질문이 바뀌었다. 새 질문을 다시 읽었다.`, `그 선택지가 화면에 없다. 선택지를 다시 읽었다.`, `화면이 그 동작을 받지 않는다.`, `그 선택지는 글을 받지 않는다.`, `입력란의 글이 보낸 글과 다르다.`, `답한 뒤에도 질문이 그대로다.`, 그 밖에는 `this tab` 으로 바꾼 글이다. 바뀐 질문과 화면에 없는 선택지는 세션과 선택지를 다시 읽는다. 카드는 제목, 행, 입력란, 동작 버튼을 core 의 컴포넌트 세트가 생기면 그것으로 그린다.

## 패널

세션 패널(`src/panel.ts`, element `agent-gui.panel`)은 대화 오른쪽에 서고 `agents.session.meta` 의 값을 접이식 카드로 이 순서로 보인다. 환경(폴더, git 폴더의 브랜치, worktree, 모델, 권한 모드, 추가 폴더), 사용량(컨텍스트 토큰, 압축, 턴, 비용, 바뀐 줄), MCP 서버(실패, 연결 중, 연결된 서버와 그 수), 파일(쓴 파일과 그 동작, 횟수), 풀 리퀘스트, 백그라운드 작업(각 작업과 상태), 요약(recap). 값이 없는 카드는 그리지 않고, meta 값이 없는 세션은 `세션 정보가 아직 없다.` 를 보인다. 패널은 처음에 보이고 카드 환경과 사용량이 열려 있다. 헤더의 `패널` 버튼(element `agent-gui.panel.toggle`)은 `agent-gui.panel {open}` 을 실행해 패널을 보이거나 숨기고, `open` 이 없으면 바꾼다. `agent-gui.view` 는 이를 `panel` 로 알린다. 패널은 meta 값이 바뀔 때만 다시 그리고, 각 카드의 접힘은 다시 그려도 유지된다.

## 중지

터미널 탭의 에이전트가 일하는 동안 `중지` 버튼(element `agent-gui.stop`)이 입력과 보내기 버튼 사이에 선다. 이는 `agent-gui.stop` 을 실행하고, 명령은 `agents.session.interrupt {tab}` 을 부른다. agents 플러그인은 사람이 터미널 탭에서 누르듯 그 탭이 보이는 소유 세션에 Escape 를 치고, 에이전트는 턴을 끝낸다. 에이전트가 중지된 프롬프트를 입력 줄에 되돌려 놓으므로 [입력 대기열](#입력-대기열)의 다음 줄은 먼저 입력 줄을 지운다. 거절은 명령의 오류이고 버튼을 숨기므로, agents 플러그인이 멈출 수 없는 세션에는 아무 일도 하지 않는 버튼이 없다. 거절은 거절한 에이전트의 것이다. [재개](#재개)한 에이전트처럼 탭에서 다시 시작한 에이전트는 일하는 동안 버튼을 보이고, 중지가 성공하면(노출에서 실행한 `agent-gui.stop` 등) 다시 보인다.

## 전환

숨은 GUI 는 view 를 지킨다. 오버레이 표면은 탭이 사는 동안 남고 메모리 절약은 그것을 내리지 않으므로, 스크롤 위치, 초안, 입력 대기열, 패널, 접힘이 숨기고 보이는 동안 그대로 남고, 숨기고 보이기는 아무것도 읽지 않는다. 프로세스가 끝난 뒤나 창을 다시 불러온 뒤처럼 view 가 다시 시작하면, 오버레이에는 탭 상태가 없으므로 GUI 는 세션에서 새로 시작한다.

GUI 의 줄이 나타내지 않는 세션의 새 프롬프트는 터미널 탭에서 친 것이다. 그 행은 `터미널에서 입력` 을 보인다. 탭에서 에이전트가 시작한 뒤 첫 읽기의 프롬프트는 지난 기록이라 표시하지 않는다.

에이전트가 탭의 셸로 나간 뒤처럼 터미널 탭이 에이전트 앱(`claude-code`, `codex`)을 돌지 않는 동안에는 헤더가 `에이전트 끝남` 을 보이고 그 아래 줄(element `agent-gui.ended`)이 `에이전트가 끝났다. 이 탭에서 다시 시작하거나 재개하면 이어서 따라간다.` 를 말한다. `core.grid` 에 그 탭이 없으면 `창에 터미널 탭이 없다. 대화는 마지막으로 읽은 데까지 보인다.` 를 말하고 입력은 꺼진다. 대화는 남는다. 이 줄에는 `재개` 버튼(element `agent-gui.ended.resume`, [재개](#재개))과 `agent-gui.tui` 를 실행하는 `터미널 보기` 버튼(element `agent-gui.ended.terminal`)이 있다. 탭에서 에이전트가 다시 돌면 프로그램 상태가 바뀌고 GUI 는 세션을 다시 읽는다. `claude --continue` 나 재개 뒤처럼 같은 세션이면 실린 항목의 끝부터, 새 세션이면 그 마지막 항목부터 읽는다. 거절된 읽기의 오류 줄에는 `다시 읽기` 버튼(element `agent-gui.reconnect`)이 있고, 이는 `agent-gui.reconnect` 를 실행해 세션을 곧바로 다시 읽는다.

속성 `hidden` 을 가진 요소는 클래스가 정한 display 와 상관없이 자리를 차지하지 않는다. 페이지의 스타일이 다른 모든 규칙보다 앞서 `[hidden]` 을 숨기므로, 끝남 줄, 오류 줄, `재개`, `중지`, 대기 카드는 제 상태에서만 보인다.

## 재개

`agents.session.meta` 의 메타 값은 세션의 종류, 세션, 폴더 `cwd`, 에이전트 앱의 홈을 알리고, `agents.session.resume` 이 이 넷을 받는다. 터미널 탭이 에이전트 앱을 돌지 않는 동안 GUI 가 마지막으로 읽은 메타 값이 넷을 모두 알리면 끝남 줄이 `재개` 버튼(element `agent-gui.ended.resume`)을 보인다. 이는 `agent-gui.resume` 을 실행하고, 명령은 그 값과 GUI 의 터미널 탭으로 `agents.session.resume {kind, session, cwd, home, tab}` 을 부른다. agents 플러그인은 그 탭 셸의 프롬프트에 재개 명령줄을 입력하고 같은 탭의 `{card, tab}` 을 돌려주므로, 에이전트는 GUI 아래에서 다시 시작하고 GUI 는 그 탭을 계속 따라간다. 다음 `core.grid` 값이 에이전트 앱을 알리면 GUI 는 세션을 다시 읽고([전환](#전환)) 대화의 끝을 따라간다. 명령은 `{card, tab}` 을 돌려준다.

프로그램과 함께 터미널 세션이 끝난 탭처럼 거절된 `agents.session.resume`, 다른 탭을 알리는 답, 넷을 다 갖추지 못한 메타 값은 명령의 오류이자 오류 줄의 `재개하지 못했다: <글>` 이다. GUI 는 자기 탭을 계속 따라간다.

## 픽스처

테스트는 `test/fixtures/session-replay.json` 에서 대화를, `test/fixtures/refusal-claude.json` 에서 실패한 호출·거절·권한 대기·relay 상태를, `test/fixtures/error-codex.json` 에서 Codex 턴의 오류와 화면의 경고를, `test/fixtures/warning-claude.json` 에서 Claude Code 의 시작 경고를, `test/fixtures/generation-claude.json` 에서 페이지의 generation 을, `test/fixtures/status-codex.json` 에서 Codex 의 추론 노력과 속도 제한을, `test/fixtures/interrupt-claude.json` 과 `test/fixtures/interrupt-codex.json` 에서 중단을 읽는다. 뒤의 둘은 agents 플러그인 0.0.19 의 타임라인 `claude-interrupt.jsonl` 과 `codex-interrupt.jsonl` 에서 같은 방법으로 만들었고, 그 녹화에서 사람은 두 턴을 Escape 로 중단한 뒤 턴이 끝나는 줄을 입력한다. `session-replay.json` 은 녹화된 Claude Code 세션에 대해 agents 노출이 준 답이다. 그 녹화에서 claude 는 `Say hello in one word.` 뒤에 끝나고, `Say bye in one word.` 전에 같은 탭에서 `--continue` 로 같은 세션을 다시 시작한다. agents 플러그인 체크아웃에서 한 번 만든다. 그 mock window 가 마스킹된 타임라인 `test/mock/timelines/claude.jsonl` 을 재생하고, 녹화의 각 줄을 입력하며, 스크립트는 각 줄 전과 답 뒤에 `window.read({count: 1000})`, `window.meta()`, 행을 저장한다. mock 홈과 머신의 폴더는 `{mock}`, `{mock-slug}`, `{tasks}` 가 되고, 메타 값은 홈 `{mock}/home` 을 지닌다. 스크립트는 [영문 명세](gui.md#fixture)에 있다.

`refusal-claude.json`, `error-codex.json`, `warning-claude.json`, `status-codex.json` 은 상태를 한 모양으로 주는 agents 플러그인 0.0.22 체크아웃에서 같은 방법으로 만들었고, 각 턴은 `blocked` 도 담는다. 프로그램의 대기마다 그 호출이 도는 동안의 마지막 모습과 탭의 프로그램 상태다. `refusal-claude.json` 은 agents 플러그인의 녹화기로 relay 와 함께 `--model haiku --permission-mode default` 로 시작한 Claude Code 2.1.337 에서 녹화한 타임라인을 재생한다. 줄 `Read the file /nonexistent-dir/x.txt with the Read tool and tell me what happened.` 의 권한 질문에는 녹화기가 `1. Yes` 로 답하고 읽기는 `File does not exist.` 로 실패한다. 줄 `Run the shell command: touch probe-file.txt` 의 권한 질문에는 녹화기가 그 질문에 대한 시나리오의 답 `4. No` 로 답한다. 마지막 줄은 `Say ok in one word.` 다. 픽스처를 만들기 전에 agents 플러그인의 cleaner 가 마스킹했다. `error-codex.json` 은 agents 플러그인 0.0.22 의 타임라인 `codex-error.jsonl` 을 재생하며, 그 녹화에서 Codex 0.174.0 은 `Say ok in one word.` 에 모델 `gpt-4.1` 의 거절로 답한다. 녹화의 화면이 있으면 스크립트는 agents 플러그인의 서비스처럼 프로그램 상태가 바뀔 때마다 그 화면의 알림을 tracker 에 준다. `error-codex.json` 은 화면 `codex-warnings.json` 과, `warning-claude.json` 은 Claude Code 가 모델 `claude-nonexistent-9` 로 시작하는 타임라인 `claude-error.jsonl` 과 agents 플러그인의 화면 `claude-warnings.json` 과 함께 만들었다. `status-codex.json` 은 agents 플러그인의 타임라인 `codex.jsonl` 의 마지막 턴을 담으며, 그 meta 값은 추론 노력 `high` 와 속도 제한의 월간 창, 플랜을 가진다. `generation-claude.json` 은 generation 을 알리는 agents 플러그인으로 재생한 타임라인 `claude-interrupt-early.jsonl` 의 세 모습을 담는다. 각각 페이지를 바꾼 타임라인 항목 뒤에 잡았다. 항목 22개와 도는 호출의 generation 0, 기록이 중단을 되돌린 뒤 항목 22개의 generation 1, 항목 24개의 generation 1. tracker 가 호출을 제자리에서 바꾸므로 모습은 잡을 때 복사한다. 스크립트는 [영문 명세](gui.md#fixture)에 있다.

이 저장소의 테스트는 agents 플러그인의 어떤 것도 import 하지 않는다. 픽스처를 그 노출의 답으로 읽는다.
