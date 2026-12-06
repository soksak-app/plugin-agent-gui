# 에이전트 GUI

[English](gui.md)

GUI 는 터미널 탭에서 도는 에이전트 세션의 대화를 core 의 탭 오버레이로 그 탭 위에 그린다. 탭은 제목, 탭 줄의 자리, 프로그램과 함께 카드의 탭 하나로 남고, GUI 는 보이는 동안 그 내용을 덮는다. 세션에 쓰는 것은 여전히 터미널 하나다. GUI 는 agents 플러그인의 노출로 세션을 읽고, 같은 노출로 세션에 입력한다. GUI 는 세션 파일이나 에이전트의 폴더를 읽지 않는다.

## 매니페스트

플러그인 `agent-gui`(패키지 `soksak-plugin-agent-gui`)는 다음을 선언한다.

- 에이전트 앱을 도는 터미널 탭 위의 라벨 `GUI` 의 탭 오버레이 `gui`. 페이지는 view 페이지 `ui/gui.html` 이다([탭 오버레이](#탭-오버레이)).
- 플러그인을 불러온 창마다 하나씩 도는, 그리는 것이 없는 view 페이지 `ui/service.html` 의 서비스([서비스](#서비스)).
- `requires` `["terminal"]`. 오버레이가 덮는 탭의 범주다.
- `engines.soksak` `^0.0.76` 와 core 의 플러그인 API 0.0.76. view 컴포넌트 키트 `@soksak/plugin-api/ui` 를 주고 탭 오버레이의 상태를 지키는 출시다. 번들은 플러그인 API 를 밖에 두고, 테스트는 그 버전의 패키지 `@soksak/plugin-api` 를 `SOKSAK_PLUGIN_API` 가 가리키는 폴더에서, 없으면 설치된 패키지에서 가져오며(`test/core-api.ts`, [로컬 개발](../development/local.ko.md)), 그것이 없거나 다른 버전이면 실패한다.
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
"tabOverlays": [{ "id": "gui", "label": "GUI", "on": { "category": "terminal", "apps": ["claude-code", "codex"] }, "state": { "format": 2, "maxBytes": 65536 }, "composition": { "kind": "view", "page": "ui/gui.html" } }]
```

core 는 범주 `terminal` 플러그인의 탭 중 프로그램 상태가 `claude-code` 나 `codex`, 곧 [자동 GUI](#자동-gui)의 에이전트 앱(`src/auto-gui.ts` 의 `AGENT_APPS`)을 담은 모든 탭에, 애플리케이션이나 사람이 고른 사이드바와 상관없이, 이 플러그인의 페이지가 돌지 않아도 오버레이를 준다. 그런 탭의 카드 머리는 토글 `GUI`(element `core.tab.overlay`)를 그리고, 누르면 `core.tab.overlay {tab, overlay: "agent-gui.gui", shown}` 이 돈다. `core.grid` 는 탭의 `overlays` 에 오버레이와 보이는지를 알린다. 처음 보일 때 표면 `overlay/<tab>/agent-gui.gui` 가 생기고, 그 시작 값의 `params` `{tab}` 이 GUI 가 사는 내내 따라가는 터미널 탭이다(`src/main.ts`). 오버레이는 탭이 사는 동안 산다. 숨겨도 view 는 남고, 열린 오버레이는 탭의 프로그램 상태가 바뀌어도 탭의 오버레이로 남으므로, 같은 탭에서 끝났다가 다시 시작한 에이전트는 GUI 를 그대로 가진다([전환](#전환)). 보이는 오버레이는 탭의 자리를 차지하고, 탭은 카드의 보이는 탭으로 남는다.

core 의 토글이 탭의 GUI 와 터미널 사이를 오간다. GUI 안에서는 `agent-gui.tui` 가 `core.tab.overlay {tab, overlay: "agent-gui.gui", shown: false}` 로 오버레이를 숨겨 탭이 터미널을 보이게 한다. [대기](#대기) 카드의 `터미널에서 답하기` 와 끝남 줄의 `터미널 보기`([전환](#전환)) 버튼이 이를 실행한다. GUI 는 자기 토글을 그리지 않는다.

오버레이는 `tab.*` 를 비롯해 탭을 보이는 view 호출을 하지 않는다. core 가 탭 오버레이에는 그 호출을 거절하기 때문이다. 탭은 제 제목을 지키고, GUI 는 탭 상태를 쓰지 않는다. GUI 는 `overlay.state.read` 와 `overlay.state.write` 로 제 [오버레이 상태](#오버레이-상태)를 지닌다.

## 서비스

플러그인은 서비스 `{"page": "ui/service.html"}`(`src/service.ts`, `src/service-main.ts`)를 선언한다. 서비스는 그리는 것이 없는 이 플러그인의 view 로, core 가 플러그인을 불러온 창마다 하나씩, 창이 시작하거나 플러그인을 불러온 때부터 플러그인이 꺼지거나 지워지거나 창이 닫힐 때까지 돌리며, 레이아웃, 사이드바, 애플리케이션의 사이드바 세트와 상관없다. 표면은 `service/<window>/agent-gui` 다. `core.grid` 를 지켜보고 그 값으로 [자동 GUI](#자동-gui)를 돌리므로, 창에 열린 GUI 가 없어도 에이전트를 시작한 탭 위에 GUI 가 보인다. 명령을 제공하지 않고, 아무것도 그리지 않으며, element 를 등록하지 않고, 터미널 플러그인에 아무것도 보내지 않는다.

플러그인에는 섹션과 사이드바 세트가 없다. 에이전트 탭마다의 GUI 토글은 core 가 선언으로 그리고([탭 오버레이](#탭-오버레이)), 자동 GUI 는 플러그인의 기능이므로 서비스에 속하고 사이드바와 상관없다.

## 자동 GUI

설정 페이지 `agent-gui` 의 섹션 `자동 GUI` 에는 에이전트 앱마다 스위치가 있다. `claude-code` 의 `autoClaude`, `codex` 의 `autoCodex` 이고 둘 다 기본은 꺼짐이다. [서비스](#서비스)는 `core.grid` 의 탭이 에이전트 앱을 시작하고 오버레이 `agent-gui.gui` 를 줄 때 설정을 읽는다. 그 앱의 스위치가 켜져 있고 오버레이가 숨어 있으면 `core.tab.overlay {tab, overlay: "agent-gui.gui", shown: true}` 로 탭 위에 GUI 를 보인다. 시작마다 한 번 보인다. 같은 에이전트의 다음 값은 아무것도 보이지 않으므로 사람이 숨긴 GUI 는 숨은 채로 남고, 탭에서 에이전트가 끝났다가 다시 시작한 것처럼 탭의 프로그램이 에이전트 앱을 떠난 뒤의 새 시작은 다시 보인다. 서비스가 처음 보는 값의 에이전트 탭은 그보다 먼저 시작했으므로 아무것도 보이지 않는다. 창을 다시 불러오면 탭이 보이는 것으로 저장한 오버레이가 다시 보인다. 거절된 보이기는 `auto GUI <tab>: <글>` 로 서비스의 오류 기록에 간다.

## 컴포넌트

GUI 에 보이는 모든 것은 컴포넌트다. 컨트롤, 라벨, 배지, 경로, 값, 접기, 입력란, 칩은 core 의 view 컴포넌트 키트 `@soksak/plugin-api/ui`(core 의 플러그인 명세의 View component kit)의 컴포넌트다. view 의 import map 이 그것을 주고 번들은 밖에 둔다. `Surface`, 접기가 있는 `Section`, `Row`, `Caption`, `Value`, `Path`, `Button`, `Text`, `Badge`, `Chip`. 페이지는 키트를 `createUi({root: document, binder: {bind: expose.bind}})` 로 한 번 만든다. 그래서 각 컨트롤은 view 의 exposure 의 binder, 곧 페이지의 누름을 위임하는 그 binder 로 선언된 명령을 실행하고 element 이름을 지닌다. 누름은 명령을 한 번 실행한다.

키트에 없는 agent-gui 의 모양은 모듈 `src/components.ts` 와 그 바탕 `src/components-base.ts`, markdown `src/components-markdown.ts`, 스타일시트 `src/components-style.ts` 다. 틀(높이 40 의 헤더, 그 아래 줄들, 열이 있는 대화, 그 옆 폭 300 의 패널, 푸터), 오른쪽의 사람 말풍선(`--card` 위에 `--rail` 22% 채움, `--rail` 45% 테두리, 오른쪽 아래 모서리 3)과 왼쪽의 에이전트 말풍선(`--bg4` 채움, `--edge` 테두리, 왼쪽 아래 모서리 3), 호출 줄, 코드 블록, 호출 아래 줄, 시스템 행, 턴 구분선, 대기 카드, 상태줄, 입력부. 각각은 안에 키트 컴포넌트를 짠다. 페이지(`src/page.ts`)와 대화(`src/conversation.ts`)는 컴포넌트를 골라 짤 뿐 요소를 만들지 않는다. `make check-components`(`scripts/check-components.mjs`, `make check` 의 일부)는 `src/components*.ts` 밖의 소스에서 요소를 만들거나 스타일을 쓰는 줄마다, 그리고 어느 소스든 제 색을 쓰는 줄마다 실패한다.

스타일시트는 core 가 view 의 root 에 놓는 테마 토큰만 읽는다. core 0.0.76 의 view 는 `--bg`, `--card`, `--fg`, `--muted`, `--edge`, `--rule`, `--rail`, `--acc-fg`, `--focus`, `--no`, `--fail`, `--ok`, `--warn`, `--r`, `--bw`, `--font`, `--size` 를 받고, core 의 설정이 나열하는 `--bg4`, `--bg1`, `--fg2`, `--font-mono` 는 받지 않는다. core 가 그것을 보내기 전까지 스타일시트는 이들을 `var(--token, <대체값>)` 으로 쓴다. 대체값은 받은 토큰의 섞음이거나 일반 글꼴 `ui-monospace, monospace` 이며, core 가 모든 토큰을 보내면 없앤다.

## 타이머

GUI 는 이벤트로 정한다. 상태의 바뀜, 답, 페이지의 입력 이벤트다. 타이머는 이벤트가 정할 수 없는 곳에만, 세 이유 중 하나로, 이름 붙은 이벤트 위에 둔다. 이벤트 뒤의 묶기·늦추기(`after <event>`), 오지 않을 수 있는 이벤트를 기다리는 상한(`bound <event>`), 시간 자체가 입력(`clock <event>`)이다. 이유는 그 자리 바로 위 주석 묶음의 `// timer after|bound|clock <이벤트>: <까닭>` 주석이며, core 타이머의 형식과 같고 까닭은 열 글자 이상이다. `// timer: …` 처럼 다른 형식으로 이유를 여는 주석도 지적된다. `make check-timers`(`scripts/check-timers.mjs`, `make check` 의 일부)는 `src/` 의 `setTimeout`, `setInterval`, `requestAnimationFrame` 과 조건에서 시간을 비교하는 반복마다, 그런 주석이 없으면 실패한다. 본문에서 시계를 읽는 반복은 타이머가 아니다. GUI 의 타이머는 입력란의 마지막 편집 400 ms 뒤 draft 를 입력 줄과 나누기(`DRAFT_SHARE`, 입력란 입력 이벤트 뒤의 묶기), draft 의 마지막 바뀜 300 ms 뒤 오버레이 상태 쓰기(`DRAFT_DELAY`, 입력란 입력 이벤트 뒤의 묶기), 작업 중인 턴의 경과 시간을 매초 다시 그리기(프로그램 상태 `working` 부터의 시간 자체)다.

## 글 배치

라벨, 동사, 시간, 수, 배지, 버튼, 접기의 화살표는 한 줄을 지키고 줄어들지 않는다. 대상, 제목, 경로, 모델 이름은 한 줄을 차지하고 말줄임으로 끝나며 온전한 값을 title 로 지닌다. 경로는 앞을 줄여 끝이 남는다. 내용, 곧 오류나 경고의 글, 답, 질문, 설명은 라벨 오른쪽 칸에서 단어로 줄바꿈하고 라벨 아래로 가지 않는다. 주소처럼 긴 토큰만 안에서 끊긴다. 코드, 명령, 출력, diff 는 고정폭 글꼴로 줄을 지키고 옆으로 스크롤하며, 출력은 12줄 뒤를 접는다. 대화가 360 포인트보다 좁으면 시스템 행은 라벨 아래에 글을 쌓고 호출 줄은 시간을 숨기며, 260 포인트보다 좁으면 짧은 결과도 숨긴다. 종류 표시와 상태 배지는 늘 남는다. 사람이 읽는 글은 오류의 글도 본문 글꼴이고, 코드, 명령, 경로, 출력만 고정폭 글꼴이다. 상태 색은 라벨의 배지에만 있고, 옆의 내용은 `--fg` 다. 키트의 Row 는 제 상자의 폭으로 배치한다. 480 포인트부터는 컨트롤이 260 포인트의 컨트롤 열에 서고, 그보다 좁으면 라벨을 뒤따르며, 그때 라벨의 글은 말줄임으로 끝난다. 그래서 GUI 는 대기의 선택지 같은 내용을 Row 의 라벨로 그리지 않는다.

## 따라가기

GUI 는 터미널 탭의 세션을 따라간다(`src/follow.ts`). 두 status 를 지켜본다. 프로그램 상태와 함께 터미널 탭을 담은 `core.grid`, 그리고 agents 플러그인이 세션의 새 레코드를 읽으면 그 탭의 행이 바뀌는 `agents.session.list`. 프로그램 상태, 탭의 존재, 행이 바뀌면 세션을 다시 읽고, 같은 값이면 읽지 않는다. 읽는 동안 바뀌면 그 뒤에 한 번 더 읽는다. agents 플러그인은 프로그램이 에이전트 앱(`claude-code`, `codex`)인 탭만 따라가고 다른 탭의 읽기는 거절하므로, 에이전트가 셸로 끝난 뒤처럼 터미널 탭이 에이전트 앱을 돌리지 않는 동안 GUI 는 아무것도 읽지 않는다.

첫 읽기는 `agents.session.read {tab, from: 0, count: 1}` 로 세션과 전체 수를 묻고, 마지막 200 항목을 싣는다. 다시 읽기는 실린 항목의 끝, 또는 아직 돌던 첫 실린 호출에서 시작하므로, 끝난 호출은 결과와 함께 다시 그려진다. agents 플러그인의 페이지는 도는 호출을 모두 담는다. agents 플러그인은 페이지 항목의 `generation` 을 알린다. 그것이 그대로인 동안 항목은 늘기만 하므로 다시 읽기는 실린 항목의 끝부터 이어 읽고, 턴의 기록이 tracker 가 준 중단을 되돌린 뒤처럼 다른 generation 의 페이지는 세션의 마지막 200 항목부터 다시 시작한다. 다른 generation 의 `agent-gui.older` 는 세션을 다시 읽는다. generation 을 알리지 않는 agents 플러그인이면 다시 읽기는 시작 앞의 마지막 실린 항목도 함께 읽는다. 다른 세션(clear 뒤 등), 실린 항목보다 적은 전체 수, 또는 그 인덱스의 항목이 실린 항목이 아닌(종류나 식별자가 다르거나, 알림이나 턴 끝처럼 식별자 없는 항목은 내용이 다른. 두 알림이 같은 시간을 가질 수 있기 때문이다) 읽기는 세션의 마지막 200 항목부터 다시 시작한다. 그래서 agents 플러그인이 세션 파일의 기록보다 먼저 읽은 화면의 알림처럼 앞선 항목들 사이에 항목을 두어도, 대화는 마지막 페이지가 주는 기록이고 각 항목은 한 번씩이다. `agent-gui.older` 는 첫 실린 항목 앞의 200 항목을 싣는다. 항목 뒤에 GUI 는 `agents.session.meta {tab}` 을 읽는다. 터미널 탭이 에이전트 앱을 돌리는 동안, agents 플러그인이 세션을 아직 읽지 않아서 거절한 읽기, 즉 세션을 찾지 못한 탭(시작할 때 세션을 쓰기 전에 질문을 묻는 Codex 처럼)에 대한 `the session of tab <tab> is not read yet` 이나 아직 따라가지 않는 탭에 대한 `tab <tab> runs no agent of a known kind` 는 오류가 아니다. 머리 아래 줄이 `에이전트가 아직 세션을 기록하지 않았다. 기록이 생기면 대화를 보인다.` 를 말하고, GUI 는 그 읽기가 가져오는 `agents.session.list` 의 탭 행 변화에 세션을 다시 읽는다. agents 플러그인이 읽지 못한 탭의 화면, 곧 meta 값의 `screenError` 는 머리 아래 줄 `agent-gui.screen-error` 와 터미널 보기(`agent-gui.tui`)로 보인다. 창을 불러온 뒤 카드가 보이지 않아 터미널이 마운트되지 않은 탭은 `창을 다시 불러온 뒤 이 터미널 탭이 아직 보이지 않아 화면을 읽지 못했다. 터미널 탭을 한 번 보이면 읽는다.`, 그 밖에는 `화면을 읽지 못했다: <글>` 이다. 그 줄이 서 있는 동안 화면이 질문을 보일 수 있으므로 대화는 빈 상태를 말하지 않는다. 다른 거절된 읽기는 읽기가 성공할 때까지 머리 아래 오류 줄에 `세션을 읽지 못했다: <글>` 을 보이고, 재개 같은 거절된 명령은 그 글을 거기 보인다. 사람에게 보이는 글은 터미널 탭을 식별자가 아니라 `this tab` 으로 부르며(`src/person.ts`), 대기의 선택지 읽기가 거절된 메모도 그렇다. `agent-gui.view` 는 거절의 글을 온 그대로 알린다. 에이전트의 끝이 `tab <tab> runs no agent of a known kind` 로 거절한 읽기처럼, 터미널 탭이 에이전트 앱을 돌리지 않을 때 끝난 읽기는 오류를 보이지 않는다. 끝남 줄이 끝을 알리고([전환](#전환)), 대화는 마지막으로 읽은 그대로 남는다.

agents 플러그인이 아직 읽지 않은 세션에도 GUI 는 `agents.session.meta {tab}` 을 읽는다. 그 `wait` 는 화면의 질문 상자를 담는다. 화면이 질문을 보이면 대기 카드가 그것을 보이고, 머리 아래의 대기 줄은 서지 않는다. 창을 다시 불러온 뒤 에이전트가 계속 도는 동안처럼 agents 플러그인이 아직 따라가지 않는 탭도 같다. 빈 대화는 GUI 가 아는 것만 말한다. 세션 전에 화면이 질문을 보이면, `/mcp` 메뉴나 MCP 서버의 양식처럼 카드가 스스로 말하는 상자가 아닌 한 `<agent>가 시작 질문에 답을 기다린다.`, agents 플러그인이 읽었고 항목이 없는 세션은 `<agent>가 첫 입력을 기다린다.`, 읽지 않은 세션은 아무것도 말하지 않는다.

머리는 세션 제목, agents 플러그인이 제목을 알리지 않는 동안(`title: null`. 살아 있는 세션의 이름이나 폴더 이름인 `titleFallback` 은 제목이 아니다)에는 `claude` 같은 에이전트와, 터미널 탭의 프로그램 상태를 보인다. `작업 중`, `응답 필요`, `대기`, `오류`, 프로그램이 에이전트 앱이 아니거나 프로그램 상태가 없는 탭은 `에이전트 끝남`([전환](#전환)), 첫 값 전처럼 `core.grid` 에 탭이 없으면 `터미널 탭 없음`. status `agent-gui.view` 는 `{tab, paired, session, title, program, from, total, queue, wait, panel, error}` 를 담는다. 표면을 적지 않은 요청은 포커스된 카드의 활성 탭 위에 보이는 GUI 를 고른다.

## 알림

agents 플러그인은 터미널 탭이 카드의 보이는 탭이 아닐 때 턴이 끝나면 알림을 주고 세션을 읽지 않음으로 표시한다. 보이는 GUI 는 자기 탭을 덮고 그 탭은 카드의 보이는 탭으로 남으므로, 사람이 GUI 에서 읽는 세션은 알림을 주지 않고 읽은 채로 남는다. 카드의 다른 탭에 가려진 탭의 GUI 는 알림을 그대로 둔다. GUI 는 보는 쪽을 선언하지 않고 세션을 읽음으로 표시하지 않는다.

## 대화

대화는 항목마다 element 이름 `agent-gui.row`, `data-kind`, 클래스 `row <kind>` 를 가진 행 하나를 [컴포넌트](#컴포넌트)로 그린다(`src/rows.ts`, `src/conversation.ts`).

- **프롬프트**(`user`): 오른쪽의 사람 말풍선과 글. `/compact` 같은 명령은 강조 배지와 인자로, 셸 줄은 고정폭 글꼴의 `! <줄>` 로. 아래에 터미널 탭에서 친 프롬프트의 캡션 `터미널에서 입력`([전환](#전환))과 이미지 수.
- **답**(`text`): 왼쪽의 에이전트 말풍선에 markdown 을 요소로 그린다. 펜스 코드, 제목, 체크 표시가 있는 목록, 인용, 표, 구분선, 문단, 그리고 인라인 코드, 굵게, 기울임, 링크(주소는 title). 글은 결코 마크업이 되지 않는다.
- **thinking**: 상자에 생각을, 없으면 `(내용 없음)` 을 담은 접힌 Section `생각 · <시간>`.
- **호출**(`tool`): 호출 줄. 호출 종류의 강조 배지(`셸 명령`, `읽기`, `편집`, `검색`, `웹`, `MCP`, `서브에이전트`, `할 일`, `플랜`, `질문`, `메시지`, `스킬`, 그 밖에는 도구 이름), 대상(읽기와 쓰기의 경로는 Path, 그 밖에는 셸 호출의 설명이나 명령, MCP 호출의 `<서버> · <도구>` 같은 대상을 캡션으로), 상태 배지(`실행 중`, `응답 대기`, `완료`, `실패`, `거절됨`, `중단됨`), 짧은 결과([호출](#호출)), 시간. `data-tool` 이 종류를, `data-state` 가 상태를 담는다. 줄 아래에 종류별로: 셸 호출은 `$` 뒤의 명령과 출력을 코드 블록으로, 쓰기는 경로와 diff(추가와 삭제 줄은 `--ok` 와 `--no`), 서브에이전트는 종류·백그라운드 표시·호출 수·토큰·시간·모델과 도는 동안의 마지막 호출, 접힌 Section 의 지시와 결과([서브에이전트](#서브에이전트)), 할 일은 상태 배지와 함께, 플랜은 markdown, 질문은 선택지 Row 와 답, 보낸 메시지는 받는 쪽과 글, MCP 호출과 기타 도구는 접힌 Section 의 입력과 결과. 사람이 권한 질문에서 거절한 호출은 `denied` 이고 실행되지 않았다. 상태 배지는 `거절됨` 이고, 본문 아래 캡션이 사람이 덧붙인 말(덧붙여 답한 `No` 처럼, Claude Code 가 그 뒤에 붙이는 `Note: The user's next message …` 는 빼고)과 함께 `사람이 거절해 실행하지 않았다.` 를 말하며, `The user doesn't want to proceed with this tool use. …` 처럼 에이전트가 모델에 주는 글은 보이지 않는다. 규칙이나 훅이 거절한 호출은 거절 사유를 보인다. 실패하거나 멈춘 호출은 종류와 상관없이 결과의 오류 글을 오류 아래 줄에 본문 글꼴로 보이며, Claude Code 가 모델을 위해 두르는 `<tool_use_error>` 는 뺀다. 출력을 쓴 셸 호출은 그 출력을 대신 보인다. 접힌 결과는 잘 끝난 호출의 결과만 보인다. 12줄보다 긴 출력은 첫 12줄을 보이고 나머지는 `N줄 더` 아래에 접는다.
- **묶음**: 잘 끝난 연속된 읽기와 검색은 상자에 호출 줄을 담은 접힌 Section `파일 N개 읽음 · 검색 M회` 하나가 된다. 사이의 빈 thinking 은 묶음을 끊지 않는다. `parent` 가 서브에이전트 호출인 호출은 행이 아니라 그 서브에이전트의 행 안에 그린다.
- **알림**(`data-kind` `notices`): 사람의 훅 출력 같은 에이전트 앱의 연속된 알림은 요약 `설정된 훅이 보낸 알림` 을 가진 접힌 Section `훅 알림 N · <출처>` 하나가 되고, 각 줄은 상자 안에서 줄바꿈한다.
- **메시지**(`message`): 다른 세션의 메시지는 강조 배지 `← <이름> (<폴더>)`, 글, 그 보고가 답하는 메시지. 세션이 보낸 메시지는 `→ <받는 쪽>` 을 가진 종류 `message` 의 호출이다.
- **중단**(`subtype` `interrupt` 의 `system`, `data-kind` `interrupt`): 중단이 멈춘 턴의 끝. 이유와 함께 경고 배지 `중단됨` 을 보인다. 사람이 터미널 탭에서 Escape 로 또는 [`agent-gui.stop`](#중지)으로 준 이유 `interrupted` 는 `사람이 중단했다`, 다른 이유는 에이전트가 준 그대로다. `data-reason` 이 이유를 담는다. agents 플러그인은 중단을 이 항목으로 주므로 중단은 사람의 프롬프트가 아니다. 중단이 멈춘 호출은 상태 `stopped` 를 가진다.
- **턴**: 구분선 `턴 완료 · <시간>`, 바로 앞의 중단이 멈춘 턴은 `턴 중단됨 · <시간>`, 서비스가 400 이상의 상태로 요청을 거절한 턴은 `턴 끝남 · 요청 거절`. `data-end` 가 `end`, `interrupt`, `refused` 를 담는다.
- **경고**(`subtype` `warning` 의 `system`, `data-kind` `warning`): 에이전트 앱이 화면에만 보인 알림. 글 옆의 경고 배지 `경고`. 경고 수 `data.count` 는 배지 `경고 N개` 와 `에이전트가 경고 N개를 알렸다.`, 버튼 `경고 보기`([경고](#경고)).
- **시스템**: 글 옆의 라벨 배지. 백그라운드 작업 `백그라운드 작업 완료`·`실패`·`중단됨`·`실행 중`, 앞뒤 토큰과 함께 `대화를 압축함`, markdown 요약과 함께 `요약`, 터미널 제어 문자를 뺀 출력을 코드 블록에 담은 `명령 출력`, 오류 색의 `오류 · <상태>` 또는 `오류` 와 `훅 오류 · <훅>`, `예약 실행`, `목표` 와 `목표 달성`, `계획 모드 시작` 과 `계획 모드 종료`, `앱 요청`, `메시지 전달됨` 또는 `메시지 보류됨`.

시스템 행의 라벨은 한 줄에 머물고 글은 옆 칸에서 줄바꿈한다([글 배치](#글-배치)). 머리 아래 오류 줄은 제 컴포넌트이므로 어떤 행도 그 스타일을 받지 않는다.

행은 항목이 그대로인 동안 같은 키를 가진다. 프롬프트·답·호출·메시지의 식별자, 묶음의 첫 호출 식별자, 또는 항목의 인덱스. 다시 그리기는 내용이나 접힘이 바뀐 행만 새로 만들고 다른 행의 요소는 그대로 둔다. 접기는 `agent-gui.fold {key, folded}` 를 실행하고, 이 명령은 그 자리에서 접거나 펴며 상태를 [오버레이 상태](#오버레이-상태)에 지닌다. 사람이 끝에 두는 동안 보기는 대화의 끝을 따라간다. 끝에서 24 포인트 안에서 끝나는 사람의 스크롤은 따라가기를 켜고, 그보다 위의 스크롤은 끈다. GUI 는 다른 무엇으로도 이를 정하지 않는다. 따라가는 동안 페이지의 그리기마다(행과 대화 아래 줄들을 그린 뒤) 그리고 대화의 크기가 바뀔 때마다 끝으로 스크롤한다. [재개](#재개)는 다시 끝을 따라간다. 첫 실린 항목이 세션의 첫 항목이 아니면 행 위에 `agent-gui.older` 를 실행하는 고스트 버튼 `이전 항목 N개 더 보기`(element `agent-gui.older`)가 선다([따라가기](#따라가기)).

## 호출

호출의 짧은 결과는 결과에 있는 것만 말한다(`src/summaries.ts`). 읽기의 줄 수, 쓰기의 `+추가 −삭제`, 검색의 결과 수, 셸 명령의 출력 줄 수, 백그라운드로 도는 명령의 `백그라운드`. 그런 수가 없는 호출과 아직 도는 호출은 요약이 없다.

쓰기 호출의 diff 는 그 구조화 패치이고, 각 hunk 의 시작부터 번호를 매기며, 마지막 줄바꿈 없음 같은 패치의 알림 줄도 보인다. 패치가 없는 호출은 옛 글과 새 글의 차이를 보이고(앞뒤의 같은 줄은 문맥), 쓴 내용만 있으면 추가 줄로 보인다.

## 서브에이전트

서브에이전트 호출은 종류, 설명, 백그라운드 여부를 보인다(`src/subagents.ts`). 호출 수와 토큰은 결과에서 온다. 도는 동안 호출 수는 페이지에서 `parent` 가 그 호출인 호출의 수이고, 마지막 호출은 그중 가장 늦은 것이다. 진행을 짐작하지 않는다.

## 입력 대기열

사람이 보낸 줄은 GUI 의 입력 대기열(`src/input-queue.ts`)에 들어가 세 층을 지난다.

1. **입력**: `agents.session.submit` 이 세션에 줄을 입력한다. 줄은 `injecting` 이다. submit 의 답이 받음을 밝히면, 턴의 끝과 답이 어느 순서로 오든 `{taken: true}` 는 줄을 `awaiting` 으로 만들고 `{taken: false, reason}` 은 줄을 `the agent did not take the line` 과 함께 `stuck` 으로 멈춘다. 받음을 밝히지 않는 답은 아래 이벤트에 판정을 맡긴다.
2. **수신**: 에이전트가 줄을 받는다. 대기열에 둔 프롬프트(meta 값의 `queue`)나 대화의 프롬프트로. 줄은 `awaiting` 이다.
3. **프롬프트**: 같은 글의 프롬프트가 대화에 나타나고, 줄은 대기열을 떠난다.

대기열은 공백을 접어 글을 비교한다. 한 번에 한 줄만 입력하므로 줄은 보낸 순서대로 세션에 닿는다. 프로그램이 사람을 기다리는 동안 줄은 `held` 이고, 기다림이 끝나면 대기열이 다시 돈다. 그래서 줄이 사람이 보지 않은 질문에 답하는 일은 없다. 거절된 입력은 한 번 더 시도하고, 그다음에는 거절 사유와 함께 `stuck` 으로 멈춘다. 입력된 줄은 다시 입력하지 않고, 시간으로 받음을 정하지 않는다. 줄은 받음을 보이는 이벤트(대기 프롬프트, 프롬프트, 에이전트의 끝)가 올 때까지 `injecting` 이고, 에이전트가 그 줄을 지나쳤음을 보이는 이벤트에서만 `the agent did not take the line` 과 함께 `stuck` 으로 멈춘다. 입력이 답한 뒤 턴이 끝났거나(프로그램 상태가 `working` 이었다가 더는 아니다) 화면의 상자가 나타났는데, agents 플러그인이 화면이 바뀔 때마다 읽는 터미널의 입력 줄이 아직 그 줄을 담고 있을 때다. 입력 줄 자리에 선 상자는 아무것도 정하지 않는다. 턴이 끝났는데 입력 줄이 더는 그 줄을 담지 않으면, 지금까지 읽은 프롬프트가 그 줄을 보이지 않아도 입력 중인 줄은 받은 것이다. 줄은 `awaiting` 이고 다음 줄이 이어진다. 사람은 멈춘 줄을 지우거나 다시 보내고, 나중에 그 줄을 담은 대기 프롬프트는 그 줄을 `awaiting` 으로 받는다. 사람이 터미널 탭에서 친 프롬프트는 같은 글의 보류 중인 줄을 확인하지 않는다. 탭의 에이전트가 끝나면, 끝나기 전에 입력한 줄, 곧 입력 중이거나 수신된 줄과 에이전트가 받음을 보이지 않아 멈춘 줄은 에이전트에 닿은 것이다. 에이전트를 끝내고 프롬프트가 되지 않는 `/exit` 가 그렇다. 그 줄들은 대기열을 떠나고, 보류된 줄은 남는다. `/mcp` 처럼 에이전트가 대화의 프롬프트 없이 실행하는 명령 줄은 입력 뒤 입력 줄이 비거나 그 줄이 연 상자가 입력 줄 자리에 서면 대기열을 떠난다. 에이전트가 받은 것이다. 화면의 상자는 claude 가 `/mcp` 메뉴 아래 프로그램 상태를 `idle` 로 두는 동안에도 기다림처럼 대기열의 줄을 붙든다.

중지 뒤 에이전트는 중지된 프롬프트를 입력 줄에 되돌려 놓고, 그 뒤에 입력한 줄은 그 글 뒤에 입력되어 에이전트가 둘을 한 프롬프트로 받는다. 그래서 [`agent-gui.stop`](#중지) 으로 중지한 뒤 GUI 는 다음 줄을 입력하기 전에 중지한 탭에 `agents.session.clear {tab}` 을 부르고, 그 답을 받은 뒤에야 줄을 입력하므로 줄은 혼자 에이전트에 닿는다. 거부된 지우기는 그 줄의 거부된 입력이라, 줄은 다시 지우기부터 한 번 더 시도한 뒤 거부 사유와 함께 `stuck` 으로 멈추고, 입력 줄에 되돌아온 글이 남아 있는 동안에는 아무것도 입력하지 않는다. 지우기는 중지 뒤 첫 줄에만 속한다. 그 뒤의 줄은, 멈춘 줄 뒤에 사람이 다시 보낸 같은 줄도, 전처럼 입력하므로 거부된 지우기는 대기열이 아니라 한 줄만 멈춘다. 사람이 터미널 탭에서 한 중지는 GUI 가 알지 못하므로, 프롬프트나 대기 프롬프트가 입력한 줄과 같거나, 그 줄을 앞이나 뒤에서 공백으로 다른 글과 이으면 그 줄을 확인한다. 멈춘 줄도 그렇다. 한 프롬프트는 이렇게 잇는 입력한 줄을 오래된 것부터 모두 확인하고, 다른 낱말 안의 글은 아무 줄도 확인하지 않는다. 입력 중이거나 대기 중인 줄을 멈춘 줄보다 먼저 확인하므로, 같은 글의 멈춘 줄 뒤에 다시 보낸 줄이 그 프롬프트의 줄이고, 멈춘 줄은 사람이 지울 때까지 남는다. 그런 프롬프트는 GUI 의 줄이라 `터미널에서 입력` 을 보이지 않는다.

## 상태줄

대화 아래 상태줄(element `agent-gui.status-line`, `src/status-line.ts`)은 다음을 보인다.

- 터미널 탭의 프로그램 상태 배지 `작업 중`, `응답 필요`, `대기`, `에이전트 끝남`, `터미널 탭 없음`. 작업 중이면 meta 값의 열린 턴이 시작한 뒤의 시간이 매초 늘어난다.
- meta 값의 컨텍스트 토큰과 컨텍스트 창에 대한 백분율. 창은 meta 값이나 그 status 의 창이고, 없으면 200,000 토큰이며 그때 그 부분의 title 이 그것을 밝힌다.
- 도는 백그라운드 작업의 수, 권한 모드, 모델. 권한 모드는 세션의 종류에 따라 에이전트 앱이 사람에게 보이는 이름으로 보이고, 식별자는 요소의 title 이다. Claude Code 의 `default` 는 `수동 모드`, `auto` 는 `자동 모드`, `acceptEdits` 는 `편집 자동 수락`, `plan` 은 `계획 모드`, `bypassPermissions` 는 `권한 확인 안 함`, `dontAsk` 는 `묻지 않음` 이다. Codex 의 샌드박스 `read-only` 는 `읽기 전용`, `workspace-write` 는 `작업 폴더 쓰기`, `danger-full-access` 는 `전체 접근` 이다. 다른 모드는 에이전트가 준 그대로 보인다. [패널](#패널)도 같은 이름을 쓴다.
- 모델의 추론 노력 `추론 <effort>` 와 계정의 속도 제한 창마다 남은 몫, 계정의 플랜, 예를 들어 `월간 70% 남음 · <플랜>`. meta 값의 `status {effort, rateLimits}` 에서 오며, agents 플러그인은 두 종류 모두 한 모양 `rateLimits` `{plan, windows: [{name, minutes, usedPercent, resetsAt}]}` 로 준다. 창은 길이로 이름 붙인다. 300분은 `5시간`, 그리고 `일간`, `주간`, `월간`, 그 밖에는 창의 이름이다. 요소의 title 은 각 창이 다시 시작하는 때를 담는다. status 가 없으면 둘 다 보이지 않는다.

## 입력

입력부는 글에 따라 열 줄까지 자라고 그 뒤로 스크롤하는 두 줄의 키트 Text(element `agent-gui.input`, WebKit 이 스크롤하는 글 칸의 크기 조절 손잡이를 두 번 그리므로 손잡이는 없다), 에이전트가 일하는 동안의 위험 버튼 `중지`([중지](#중지)), 주 버튼 `보내기`(element `agent-gui.send`)다. 칸에서 Enter 는 `보내기` 를 누르고 Shift+Enter 는 줄을 바꾼다. `보내기` 는 `agent-gui.send` 를 실행하고, 명령은 `text` 를, 없으면 칸의 글을 보낸다. 보내기는 `agents.session.submit` 이 한 줄만 받으므로 줄바꿈을 공백으로 이어 글을 [입력 대기열](#입력-대기열)에 넣고, 칸이 보낸 글을 담고 있으면 칸을 비운다. 다른 곳에서 온 보내기는 사람의 초안을 남긴다. 칸의 변경은 초안을 지닌다. 입력마다 마지막 입력 300 ms 뒤에 [오버레이 상태](#오버레이-상태)에 쓰고, 칸의 change 는 바로 쓰는 `agent-gui.draft {text}` 를 실행한다.

GUI 와 터미널은 agents 플러그인이 화면에서 읽는 입력 줄(meta 값과 `agents.session.list` 행의 `input {text}`, 줄바꿈은 공백으로 읽고, 화면이 질문이나 입력 줄 없음을 보이면 null)로 초안 하나를 나눈다. 사람이 칸에 있지 않은 동안 칸은 사람이 터미널에서 치는 줄처럼 입력 줄의 글을 보인다. 줄바꿈을 공백으로 읽은 글이 입력 줄과 같은 GUI 의 여러 줄 초안은 그대로 남는다. 칸의 마지막 편집 400 ms 뒤, 에이전트가 돌고 입력 줄이 보이는 동안 GUI 는 `agents.session.draft {tab, text, expect: {text}}` 로 입력 줄을 제 초안으로 바꾼다. `expect` 는 GUI 가 마지막으로 읽은 입력 줄의 글이다. 보내기는 초안을 담은 입력 줄을 submit 전에 `agents.session.clear` 로 지운다. 거절된 초안은 칸 아래 사람을 위한 줄이다. 화면의 질문은 `질문에 먼저 답해야 초안을 터미널에 넣는다.`, 터미널이 바꾼 줄은 `터미널의 입력 줄이 바뀌었다: <글>`(다음 초안은 그 글을 기대한다), 그리고 `터미널이 초안을 받지 않았다.`, `codex 가 일하는 동안에는 입력 줄을 바꾸지 않는다.`, 그 밖에는 `this tab` 으로 바꾼 글이다.

칸 위의 키트 Chip 은 대기열의 각 줄(element `agent-gui.queue.chip`)과 상태를 보인다. `입력 중`, `대기열`, `응답 대기 중 보류`, `보류`, `다시 시도: <거절>`, `멈춤: <사유>`. 대기열의 사유는 사람을 위한 말 `에이전트가 받지 않았다`, `보내는 중에 GUI 가 다시 열렸다` 로 보이고, 거절은 탭 식별자를 부르지 않는다. 보류되었거나 멈춘 줄의 Chip 에는 `agent-gui.queue.remove {index}` 를 실행하는 지우기 ×(element `agent-gui.queue.remove`)가 있다. 그 뒤로, 에이전트가 대기열에 두었고 GUI 의 줄이 대신하지 않는 프롬프트(사람이 터미널 탭에서 친 줄 등)마다 Chip `에이전트 대기열` 이 선다.

## 경고

대화의 경고 수(`data.count` 가 수인 `system` `warning`)는 에이전트 앱이 화면의 패널에만 나열하는 경고를 가리킨다. F2 로 여는 Codex 의 경고 패널이 그렇다. 그 행에는 `agent-gui.warnings {index, open: true}` 를 실행하는 버튼 `경고 보기`(element `agent-gui.warnings`)가 있다. 명령은 `index` 의 항목에 대해 agents 플러그인의 `agents.session.warnings {tab}` 으로 경고를 읽는다. 이 명령은 터미널 탭에서 패널을 열고 경고를 하나씩 읽은 뒤 닫는다. 읽은 경고는 그 행을 위해 `{phase: "open", warnings: [{category, text}]}` 로 지닌다. 행은 `에이전트가 화면에 알린 경고다.`, 분류 배지를 가진 시스템 행의 각 경고, 버튼 `접기` 를 보이고, `접기` 의 `open` false 는 `{phase: "idle"}` 로 다시 접는다. 거절은 `{phase: "failed", reason}` 으로 지니고, 행은 버튼 `다시 시도` 와 함께 `읽지 못했다: <이유>` 를 보인다. 이유는 사람을 위한 말이다. 일하는 에이전트는 `에이전트가 작업 중이다. 끝나면 다시 시도한다.`, 답을 기다리는 에이전트는 `에이전트가 답을 기다린다. 답한 뒤 다시 시도한다.`, 그리고 `화면에 입력 줄이 없다. 입력 줄이 보이면 다시 시도한다.`, `보일 경고가 없다.`, `화면이 바뀌었다. 다시 시도한다.`, `이 에이전트는 경고 목록이 없다.`, 그 밖에는 탭 식별자를 `this tab` 으로 바꾼 거절의 글이다. 경고 수가 아닌 항목은 `item <index> is no warning count` 로 거절한다.

## 대기

터미널 탭의 프로그램이 `blocked` 인 동안, 그리고 claude 가 프로그램 상태를 `idle` 로 둔 채 그리는 `/mcp` 메뉴처럼 meta 값이 선택지나 입력란과 함께 종류 `elicitation` 이나 `mcp` 의 상자 또는 양식을 알리는 동안, 대기 카드(`src/wait.ts`, element `agent-gui.wait`)가 대화의 끝에 선다. 기다리는 호출이 대기를 정한다. 프로그램이 `blocked` 인 동안 아직 열린(`waiting` 이나 `running`) 마지막으로 불러온 호출이 사람의 답을 기다린다. 세션 파일에는 대기가 없어서 agents 플러그인은 권한을 기다리는 호출을 `running` 으로 주기 때문이다. 대화는 그 호출을 상태 `waiting`, 배지 `응답 대기` 로 그리고, 프로그램이 다시 일하면 도는 호출로 그린다. 호출의 종류가 대기를 정한다. 종류 `question` 의 호출은 질문이고 각 질문의 머리와 글을 보인다. 종류 `plan` 의 호출은 플랜 승인이고 플랜을 markdown 으로 보인다. 다른 호출은 권한 요청이다. 열린 호출이 없는 대기는 종류 `other` 다. 로그인, 에이전트 앱의 시작 질문, MCP 서버의 양식이 그렇다. `agent-gui.view` 는 대기의 종류를 `wait` 로 알린다. `permission`, `question`, `plan`, `other`, `null`.

카드는 대기의 틀 안에 든 키트 Section 이고 둘레는 focus 색이다. 제목은 `권한 요청`, `질문`, `플랜 승인`, 종류 `other` 의 대기는 `Hooks need review` 처럼 화면 상자의 제목, 없으면 `응답 필요` 다. 권한 요청은 호출 종류에 따른 요청 종류의 강조 배지(`셸 명령`, `파일 읽기`, `파일 편집`, `검색`, `웹 요청`, `MCP 도구 · <서버> · <도구>`, `스킬`, `서브에이전트`, 그 밖에는 도구 이름), Section 의 설명인 호출의 설명, 코드 블록에 담은 대상(명령, 경로, 주소, 패턴, 또는 불러온 호출이 대기를 정하지 않는 동안 `Bash: touch probe-file.txt` 같은 relay 의 메시지), 화면의 질문, 없으면 `진행할까요?`, 편집은 `이 편집을 할까요?`, 쓰기는 `이 파일을 쓸까요?` 를 보인다. 종류 `other` 의 대기는 제목, 질문, GUI 에서는 틀린 `(c to copy)` 나 `Hold Option while selecting to use your terminal's native copy` 처럼 터미널의 키나 선택을 말하는 안내, `✔ easel              1 tool` 처럼 화면이 칸을 띄운 선택지 줄, `· Waiting for you to sign in with your browser…` 처럼 질문을 되풀이하는 스피너 줄, 선택지, `❯ Accept    Decline` 처럼 선택지인 버튼 줄, 키 줄을 뺀 화면 상자의 줄을 설명으로 보인다.

선택지는 agents 플러그인이 화면에서 읽은 meta 값 `wait` 의 `choices` 이고, 없으면 `agents.session.choices {tab}` 의 답이다. GUI 는 세션을 읽은 뒤, 또는 agents 플러그인이 세션을 아직 읽지 않았다고 답한 뒤(Claude Code 가 새 폴더의 신뢰를 묻거나 Codex 가 시작할 때 훅 검토를 묻는 경우처럼) 대기마다 한 번, 항목이 늘면 다시 그것을 읽는다. 각 선택지 `{index, text, current}` 는 Section 상자의 행이다. 사람이 읽고 답해야 하므로 글은 단어로 줄바꿈하고 결코 잘리지 않으며, 버튼 `선택`(element `agent-gui.wait.choice`, 커서의 선택지는 주 버튼, 글을 title 로)이 `agent-gui.answer {index, text}` 를 실행한다. 키트에는 라벨이 줄바꿈하는 행이 없으므로 이 행은 agent-gui 의 모양(`g-choice`)이다. claude 권한의 `Yes` 와 `No` 처럼 `amend` 가 true 인 선택지는 글 아래에 Text(element `agent-gui.wait.field`)를 지니고, 그 change 는 `agent-gui.respond {action: "amend", index, text}` 를 실행한다. 화면이 그 선택지에서 Tab 이 연 입력란을 보이면(`input {kind: "text", index}`) 그 placeholder 를 쓴다. `Type something.` 이나 MCP 서버 로그인 상자의 입력란(`index` null)처럼 선택지 밖의 입력란은 change 가 `agent-gui.respond {action: "text", index?, text}` 를 실행하는 Text 다. `links` 의 각 주소는 주소를 title 로 지닌 고정폭 Value 로 온전히 서고, `agent-gui.copy {text}` 를 실행하는 버튼 `주소 복사`(element `agent-gui.wait.link`)를 가진다. 주소가 채운 상자의 행은 설명으로 그리지 않는다. MCP 서버의 양식(`input {kind: "form"}`, `form {fields, buttons, position}`)은 필드마다 Row 다. 라벨(필수 필드는 `*`)과 설명, 그리고 종류 `toggle` 은 Toggle, 화면이 선택지를 보이는 필드는 그 선택지의 Select, 그 밖에는 Text(element `agent-gui.wait.form.field`)이며 각각은 `agent-gui.form.value {label, value}` 로 값을 지닌다. codex 가 보이는 필드 하나의 자리 `필드 <i>/<n>`, 그리고 지닌 값과 함께 `agent-gui.respond {action: "form", submit: "accept" | "decline"}` 를 실행하는 버튼 `보내기` 와 `거절`(element `agent-gui.wait.form`). 양식은 codex 가 필드의 선택지를 선택지로 보일 때도 선택지 행을 그리지 않는다. 종류 `mcp`, 곧 claude `/mcp` 의 메뉴와 로그인 상자, 그리고 `elicitation` 은 카드의 종류 `other` 인 대기이고 상자의 제목을 제목으로 한다. 키 줄의 다른 동작은 각각 `agent-gui.respond` 를 실행하는 고스트 버튼(element `agent-gui.wait.action`)이다. `cancel` 은 `취소 (Esc)`, 화면이 건너뛰기라 부르면 `건너뛰기 (Esc)`, `key` 는 화면의 이름과 그 키. GUI 가 답할 수 없는 대기, 곧 선택지도 입력란도 없는 대기는 `에이전트가 GUI 가 답할 수 없는 입력을 기다린다. 터미널 탭에서 답한다.` 를 말하고 `agent-gui.tui` 를 실행하는 고스트 버튼 `터미널에서 답하기`(element `agent-gui.wait.terminal`)를 가진다. GUI 가 답하는 대기에는 그 버튼이 없다. 거절된 선택지 읽기는 `선택지를 읽지 못했다: <글>` 을, 질문·플랜 승인·권한 요청의 빈 목록은 `화면에 선택지가 없다.` 를 카드 아래에 보인다.

meta 값의 `wait` 는 `{kind, tool, message, title, question, lines, choices, input, actions}` 이고, `input` 은 `{kind: "choice"}` 나 입력란 `{kind: "text", index, placeholder, text}`, `actions` 는 키 줄의 동작인 `choose`(Enter), `amend`(Tab), `cancel`(Esc), 그리고 키와 함께인 `key` 다. 그것이 제목이나 질문을 알리는 동안 답은 그것을 함께 보낸다. `agent-gui.answer {index, text}` 는 `agents.session.respond {tab, action: "choose", index, text, expect: {title, question}}` 를 부르고, `agent-gui.respond {action, index?, text?, key?}` 는 같은 `expect` 와 함께 그 동작으로 `agents.session.respond` 를 부른다. 그래서 agents 플러그인은 바뀐 질문에 대한 답을 거절한다. 그것이 없으면 `agent-gui.answer` 는 `agents.session.answer {tab, index, text}` 를 부른다. 답마다 선택지, 세션, 그 meta 값을 다시 읽는다. 화면이 같은 호출의 다음 질문을 물을 수 있고, 그것은 세션의 기록도 `agents.session.list` 의 행도 바꾸지 않기 때문이다. `/mcp` 메뉴 뒤의 로그인 상자처럼 화면이 늦게 그리는 상자, 터미널 탭에서 답한 뒤나 창을 다시 불러온 뒤의 상자는 `agents.session.list` 에서 탭 행의 `wait` `{kind, title, question}` 을 바꾸고, 바뀐 행은 세션과 meta 값을 다시 읽는다. GUI 는 시간을 둔 읽기를 하지 않는다. 종류 `elicitation` 이나 `mcp` 의 상자, 또는 양식은 그것을 묻는 호출이 아직 기다리는 동안에도 카드의 대기이므로, 카드는 호출의 권한이 아니라 양식이나 주소를 보인다. 거절된 답은 탭을 부르지 않는, 사람을 위한 카드 아래 줄이다. `화면에 답할 질문이 없다.`, `질문이 바뀌었다. 새 질문을 다시 읽었다.`, `그 선택지가 화면에 없다. 선택지를 다시 읽었다.`, `화면이 그 동작을 받지 않는다.`, `그 선택지는 글을 받지 않는다.`, `입력란의 글이 보낸 글과 다르다.`, `답한 뒤에도 질문이 그대로다.`, 그 밖에는 `this tab` 으로 바꾼 글이다. 바뀐 질문과 화면에 없는 선택지는 세션과 선택지를 다시 읽는다.

## 패널

세션 패널(`src/panel.ts`, element `agent-gui.panel`)은 대화 오른쪽에 폭 300 포인트로 서고 `agents.session.meta` 의 값을 키트의 접힌 Section 으로 이 순서로 보인다. 환경(Path 인 폴더와 홈, git 폴더의 브랜치, worktree, 모델, 권한 모드, 추가 폴더), 사용량(백분율과 함께 컨텍스트 토큰, 압축, 턴, 비용, 바뀐 줄), MCP 서버(배지 `실패`, `연결 중`, `연결됨` 을 가진 각 서버, 머리의 수 배지, 접힌 동안의 요약 `모두 연결됨`, `연결 중`, `<n> 실패`), 파일(쓴 파일과 그 동작, 횟수), 풀 리퀘스트, 백그라운드 작업(상태 배지와 함께 각 작업), 요약(recap). 값이 없는 카드는 그리지 않고, 카드가 없는 세션은 패널도 토글도 없다. 카드 환경과 사용량은 사람이 접기 전까지 열려 있다. 카드의 머리는 `agent-gui.fold {key: "panel:<card>", folded}` 를 실행한다. 패널은 720 포인트 이상의 view 에서 처음에 보인다. 헤더의 고스트 버튼 `패널`(element `agent-gui.panel.toggle`)은 `agent-gui.panel {open}` 을 실행해 패널을 보이거나 숨기고, `open` 이 없으면 바꾼다. `agent-gui.view` 는 그것을 `panel` 로 알리고, 사람의 선택은 [오버레이 상태](#오버레이-상태)에 지닌다.

## 중지

터미널 탭의 에이전트가 일하는 동안 `중지` 버튼(element `agent-gui.stop`)이 입력과 보내기 버튼 사이에 선다. 이는 `agent-gui.stop` 을 실행하고, 명령은 `agents.session.interrupt {tab}` 을 부른다. agents 플러그인은 사람이 터미널 탭에서 누르듯 그 탭이 보이는 소유 세션에 Escape 를 치고, 에이전트는 턴을 끝낸다. 에이전트가 중지된 프롬프트를 입력 줄에 되돌려 놓으므로 [입력 대기열](#입력-대기열)의 다음 줄은 먼저 입력 줄을 지운다. 거절은 명령의 오류이고 버튼을 숨기므로, agents 플러그인이 멈출 수 없는 세션에는 아무 일도 하지 않는 버튼이 없다. 거절은 거절한 에이전트의 것이다. [재개](#재개)한 에이전트처럼 탭에서 다시 시작한 에이전트는 일하는 동안 버튼을 보이고, 중지가 성공하면(노출에서 실행한 `agent-gui.stop` 등) 다시 보인다.

## 전환

숨은 GUI 는 view 를 지킨다. 오버레이 표면은 탭이 사는 동안 남고 메모리 절약은 그것을 내리지 않으므로, 스크롤 위치, 초안, 입력 대기열, 패널, 접힘이 숨기고 보이는 동안 그대로 남고, 숨기고 보이기는 아무것도 읽지 않는다. 프로세스가 끝난 뒤나 창을 다시 불러온 뒤처럼 view 가 다시 시작하면 GUI 는 세션을 다시 읽고 [오버레이 상태](#오버레이-상태)의 초안, 입력 대기열, 패널, 접힘을 다시 보인다.

GUI 의 줄이 나타내지 않는 세션의 새 프롬프트는 터미널 탭에서 친 것이다. 그 행은 `터미널에서 입력` 을 보인다. 세션의 첫 읽기의 프롬프트는 지난 기록이라 표시하지 않는다. 탭에서 에이전트가 시작한 뒤의 첫 읽기, 그리고 재개가 재개한 세션의 프롬프트와 함께 새 식별자로 쓰는 세션처럼 다른 세션의 첫 읽기가 그렇다. GUI 가 전에 그린 프롬프트는 결코 표시하지 않는다. 재개 뒤 agents 플러그인이 세션을 처음엔 항목 없이, 그다음 항목과 함께 다시 읽을 때도 그렇다. 창을 다시 불러온 뒤 view 가 다시 읽는 기록처럼 view 가 시작하기 전에 쓴 프롬프트도 표시하지 않는다.

에이전트가 탭의 셸로 나간 뒤처럼 터미널 탭이 에이전트 앱(`claude-code`, `codex`)을 돌지 않는 동안에는 헤더가 `에이전트 끝남` 을 보이고 그 아래 줄(element `agent-gui.ended`)이 `에이전트가 끝났다. 이 탭에서 다시 시작하거나 재개하면 이어서 따라간다.` 를 말한다. `core.grid` 에 그 탭이 없으면 `창에 터미널 탭이 없다. 대화는 마지막으로 읽은 데까지 보인다.` 를 말하고 입력은 꺼진다. 대화는 남는다. 이 줄에는 `재개` 버튼(element `agent-gui.ended.resume`, [재개](#재개))과 `agent-gui.tui` 를 실행하는 `터미널 보기` 버튼(element `agent-gui.ended.terminal`)이 있다. 탭에서 에이전트가 다시 돌면 프로그램 상태가 바뀌고 GUI 는 세션을 다시 읽는다. `claude --continue` 나 재개 뒤처럼 같은 세션이면 실린 항목의 끝부터, 새 세션이면 그 마지막 항목부터 읽는다. 거절된 읽기의 오류 줄에는 `다시 읽기` 버튼(element `agent-gui.reconnect`)이 있고, 이는 `agent-gui.reconnect` 를 실행해 세션을 곧바로 다시 읽는다.

끝남 줄은 배지 `끝남`, 주 버튼 `재개`, 고스트 버튼 `터미널 보기` 를 가진 시스템 행이다. 머리 아래 줄들, 곧 오류 줄, 대기 줄, 끝남 줄은 제 상태에서만 있고, 속성 `hidden` 을 가진 요소는 클래스가 정한 display 와 상관없이 자리를 차지하지 않는다.

## 오버레이 상태

탭 오버레이는 `state` `{format: 2, maxBytes: 65536}` 을 선언하고(core 의 플러그인 명세의 Overlay state), GUI 는 다시 불러온 view 가 다시 보이는 것을 거기에 지닌다. `{draft, queue, panel, folds, terminal}`, 곧 입력 칸의 글, 입력 대기열의 줄, 패널을 보이거나 숨긴 사람의 선택(view 의 폭이 정하는 동안은 `null`), 사람이 정한 각 접기의 상태(키별), `터미널에서 입력` 으로 표시한 마지막 200 사용자 항목. view 는 시작할 때 `overlay.state.read` 로 읽고 바뀔 때마다 `overlay.state.write` 로 쓴다. 몰려오는 초안의 변경은 마지막 변경 300 ms 뒤에, 그 밖의 변경은 밀린 것과 함께 바로 쓴다. view 를 다시 불러오면 페이지는 예고 없이 끝나기 때문이다. 되살린 대기열의 줄 가운데 수신을 기다리던 줄은 다시 기다리고, view 가 끝날 때 입력 중이던 줄은 에이전트에 닿았을 수도 아닐 수도 있으므로 `보내는 중에 GUI 가 다시 열렸다` 와 함께 `stuck` 이며, 보류된 줄은 보류로 남는다. 상태의 뜻이 바뀌면 형식도 바뀐다. 형식 1 은 다시 불러온 view 가 기록에 붙인 `터미널에서 입력` 표시를 담았으므로(G60), core 가 `tab overlay <surface> state format <found> is not <format>` 으로 거절하는 다른 형식의 저장된 상태는 오류 없이 버리고, 다음 변경이 상태를 새로 쓴다. 그 밖의 거절된 읽기는 오류 줄 `보관한 상태를 읽지 못했다: <글>` 이다.

## 재개

`agents.session.meta` 의 메타 값은 세션의 종류, 세션, 폴더 `cwd`, 에이전트 앱의 홈을 알리고, `agents.session.resume` 이 이 넷을 받는다. 터미널 탭이 에이전트 앱을 돌지 않는 동안 GUI 가 마지막으로 읽은 메타 값이 넷을 모두 알리면 끝남 줄이 `재개` 버튼(element `agent-gui.ended.resume`)을 보인다. 이는 `agent-gui.resume` 을 실행하고, 명령은 그 값과 GUI 의 터미널 탭으로 `agents.session.resume {kind, session, cwd, home, tab}` 을 부른다. agents 플러그인은 그 탭 셸의 프롬프트에 재개 명령줄을 입력하고 같은 탭의 `{card, tab}` 을 돌려주므로, 에이전트는 GUI 아래에서 다시 시작하고 GUI 는 그 탭을 계속 따라간다. 다음 `core.grid` 값이 에이전트 앱을 알리면 GUI 는 세션을 다시 읽고([전환](#전환)) 대화의 끝을 따라간다. 명령은 `{card, tab}` 을 돌려준다.

프로그램과 함께 터미널 세션이 끝난 탭처럼 거절된 `agents.session.resume`, 다른 탭을 알리는 답, 넷을 다 갖추지 못한 메타 값은 명령의 오류이자 오류 줄의 `재개하지 못했다: <글>` 이다. GUI 는 자기 탭을 계속 따라간다.

## 픽스처

테스트는 `test/fixtures/session-replay.json` 에서 대화를, `test/fixtures/refusal-claude.json` 에서 실패한 호출·거절·권한 대기·relay 상태를, `test/fixtures/error-codex.json` 에서 Codex 턴의 오류와 화면의 경고를, `test/fixtures/warning-claude.json` 에서 Claude Code 의 시작 경고를, `test/fixtures/generation-claude.json` 에서 페이지의 generation 을, `test/fixtures/status-codex.json` 에서 Codex 의 추론 노력과 속도 제한을, `test/fixtures/interrupt-claude.json` 과 `test/fixtures/interrupt-codex.json` 에서 중단을 읽는다. 뒤의 둘은 agents 플러그인 0.0.19 의 타임라인 `claude-interrupt.jsonl` 과 `codex-interrupt.jsonl` 에서 같은 방법으로 만들었고, 그 녹화에서 사람은 두 턴을 Escape 로 중단한 뒤 턴이 끝나는 줄을 입력한다. `session-replay.json` 은 녹화된 Claude Code 세션에 대해 agents 노출이 준 답이다. 그 녹화에서 claude 는 `Say hello in one word.` 뒤에 끝나고, `Say bye in one word.` 전에 같은 탭에서 `--continue` 로 같은 세션을 다시 시작한다. agents 플러그인 체크아웃에서 한 번 만든다. 그 mock window 가 마스킹된 타임라인 `test/mock/timelines/claude.jsonl` 을 재생하고, 녹화의 각 줄을 입력하며, 스크립트는 각 줄 전과 답 뒤에 `window.read({count: 1000})`, `window.meta()`, 행을 저장한다. mock 홈과 머신의 폴더는 `{mock}`, `{mock-slug}`, `{tasks}` 가 되고, 메타 값은 홈 `{mock}/home` 을 지닌다. 스크립트는 [영문 명세](gui.md#fixture)에 있다.

`refusal-claude.json`, `error-codex.json`, `warning-claude.json`, `status-codex.json` 은 상태를 한 모양으로 주는 agents 플러그인 0.0.22 체크아웃에서 같은 방법으로 만들었고, 각 턴은 `blocked` 도 담는다. 프로그램의 대기마다 그 호출이 도는 동안의 마지막 모습과 탭의 프로그램 상태다. `refusal-claude.json` 은 agents 플러그인의 녹화기로 relay 와 함께 `--model haiku --permission-mode default` 로 시작한 Claude Code 2.1.337 에서 녹화한 타임라인을 재생한다. 줄 `Read the file /nonexistent-dir/x.txt with the Read tool and tell me what happened.` 의 권한 질문에는 녹화기가 `1. Yes` 로 답하고 읽기는 `File does not exist.` 로 실패한다. 줄 `Run the shell command: touch probe-file.txt` 의 권한 질문에는 녹화기가 그 질문에 대한 시나리오의 답 `4. No` 로 답한다. 마지막 줄은 `Say ok in one word.` 다. 픽스처를 만들기 전에 agents 플러그인의 cleaner 가 마스킹했다. `error-codex.json` 은 agents 플러그인 0.0.22 의 타임라인 `codex-error.jsonl` 을 재생하며, 그 녹화에서 Codex 0.174.0 은 `Say ok in one word.` 에 모델 `gpt-4.1` 의 거절로 답한다. 녹화의 화면이 있으면 스크립트는 agents 플러그인의 서비스처럼 프로그램 상태가 바뀔 때마다 그 화면의 알림을 tracker 에 준다. `error-codex.json` 은 화면 `codex-warnings.json` 과, `warning-claude.json` 은 Claude Code 가 모델 `claude-nonexistent-9` 로 시작하는 타임라인 `claude-error.jsonl` 과 agents 플러그인의 화면 `claude-warnings.json` 과 함께 만들었다. `status-codex.json` 은 agents 플러그인의 타임라인 `codex.jsonl` 의 마지막 턴을 담으며, 그 meta 값은 추론 노력 `high` 와 속도 제한의 월간 창, 플랜을 가진다. `generation-claude.json` 은 generation 을 알리는 agents 플러그인으로 재생한 타임라인 `claude-interrupt-early.jsonl` 의 세 모습을 담는다. 각각 페이지를 바꾼 타임라인 항목 뒤에 잡았다. 항목 22개와 도는 호출의 generation 0, 기록이 중단을 되돌린 뒤 항목 22개의 generation 1, 항목 24개의 generation 1. tracker 가 호출을 제자리에서 바꾸므로 모습은 잡을 때 복사한다. 스크립트는 [영문 명세](gui.md#fixture)에 있다.

이 저장소의 테스트는 agents 플러그인의 어떤 것도 import 하지 않는다. 픽스처를 그 노출의 답으로 읽는다.
