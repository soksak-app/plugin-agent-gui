# 기능

[English](features.md)

항목 상태는 `[ ]` 대기, `[~]` 진행, `[o]` 완료, `[!]` 보류, `[-]` 종료다.

- [o] G1 — P1: 플러그인 `agent-gui` 는 현행 core 에서 로드된다. 탭 표면은 에이전트 터미널 탭 하나를 따라가고, 로직은 테스트가 있는 TypeScript 모듈이다([gui](spec/gui.ko.md)). Input: 매니페스트 `plugin.json`, `src/` 소스, 녹화된 세션 `test/fixtures/session-replay.json`. Expected: `plugin.json` 이 id `agent-gui`, 매개변수 `tab` 의 탭 표면, `requires` `terminal`, 설정 `terminalPlugin`, agents 플러그인 의존을 선언한다. 입력 대기열, 호출 요약, diff, 서브에이전트 진행은 `src/` 모듈이고 녹화된 세션으로 테스트한다. `make test` 와 `make check` 가 돈다. Red: 필드 `entry` 가 있는 매니페스트는 매니페스트 리더가 `plugin.json: unknown field entry` 으로 거절한다. Verified: `make test`(테스트 25개)와 `make check` 통과.
- [o] G2 — P1: GUI 탭은 같은 카드의 에이전트 터미널 탭과 짝을 짓고 agents 노출로 그 세션을 따라간다. [TUI] 는 터미널 탭을 고르고, `agent-gui.show {tab}` 과 에이전트 터미널 탭마다의 [GUI] 액션은 터미널 탭의 GUI 탭을 열거나 고른다([짝 짓기](spec/gui.ko.md#짝-짓기), [탭 액션](spec/gui.ko.md#탭-액션), [따라가기](spec/gui.ko.md#따라가기)). Input: 매개변수 `tab` 의 GUI 탭, `core.grid` 와 `agents.session.list` 의 값, 녹화된 세션에 대한 `agents.session.read`·`agents.session.meta` 의 답. Expected: `core.grid` 에 터미널 탭이 있으면 세션을 읽고, 행이나 프로그램 상태가 바뀔 때마다 끝 또는 첫 도는 호출부터 다시 읽고, 새 세션이면 다시 시작하고, 마지막 200 항목과 `agent-gui.older` 로 그 앞 페이지를 싣고, 제목과 프로그램 상태를 보이고, `agent-gui.view` 를 알린다. `agent-gui.show` 는 터미널 탭의 카드에 `core.layout.open` 을 실행하고 다른 플러그인의 탭은 거절하며, [TUI] 는 `core.layout.select` 를 실행하는 `agent-gui.tui` 를 실행한다. 탭은 `agents.session.list` 의 각 탭에 `<terminalPlugin>.action.set` 으로 액션 `agent-gui.show` 를 한 번 걸고, `<terminalPlugin>.actions` 의 누름 순번이 오른 탭의 GUI 탭을 연다. Red: `src/follow.ts` 전에는 행이 바뀌어도 아무것도 읽지 않았고, 큰 세션의 창은 세션 전체였다. Verified: `test/follow.test.ts`, `test/pairing.test.ts`, `test/tab-action.test.ts`, `test/page.test.ts` 통과(모두 48 테스트).
- [!] G9 — P1, G2 다음: 앱에서 GUI 탭이 세션을 읽는다. 원인: agents 플러그인은 `agents.session.*` 를 섹션 `agents.running` 에서 등록하고, core 는 view 의 의존 플러그인 명령을 그 탭 표면에서만 실행하고 섹션 표면에서는 실행하지 않으므로, 호출이 `owner agents has not registered command` 로 거절된다. 재시도 조건: agents 플러그인이 core 가 라우팅하는 표면에서 세션 명령을 제공하거나, core 가 의존 명령을 섹션 표면으로 라우팅할 때.
- [!] G10 — P1, G2 다음: [GUI] 액션이 GUI 탭 없는 창의 에이전트 탭에도 걸리고, 액션 설정이 터미널 플러그인이 게시하는 형식을 따른다. 원인: 액션을 걸고 `agent-gui.show` 를 제공하는 페이지는 GUI 탭만 돌리고, core 에는 탭 없이 명령을 등록할 자리가 없으며, 터미널 0.0.63 의 탭 액션 명세는 `command` 를 받아 실행하고 `terminal.actions` 에 누름을 게시하지 않고, core 는 아직 view 에서 범주 설정의 플러그인에 닿지 않는다. 재시도 조건: 터미널이 owner 형식으로 누름을 게시하고, core 가 `terminalPlugin` 의 플러그인에 닿게 하고, GUI 탭 없이 도는 플러그인 페이지가 생길 때.
- [ ] G3 — P1: GUI 탭의 대화는 세션의 모든 항목 종류를 그리고, 큰 세션은 페이지로 나눠 그리며, 각 행에 element 이름이 있다.
- [ ] G4 — P1: GUI 탭의 상태줄과 입력: 프로그램 상태, 턴의 경과 시간과 토큰, 컨텍스트 미터, 대기열 칩, 입력 대기열을 거치는 입력.
- [ ] G5 — P2: 세션 패널: 환경, 컨텍스트, 커넥터, 쓴 파일, PR, 백그라운드 작업, 목표를 접이식 카드로 보이고, 에이전트가 알리지 않는 섹션은 숨긴다.
- [ ] G6 — P1: 대기 카드: 권한, 질문, 플랜 승인은 `agents.session.answer` 로 답하고, GUI 가 답할 수 없는 대기는 한 번 눌러 터미널 탭으로 보낸다.
- [ ] G7 — P2: GUI 와 터미널 탭 사이의 전환은 스크롤 위치, 초안, 패널 상태를 지키고, 터미널 탭에서 친 줄을 보이며, 프로그램의 끝과 복귀를 보인다.
- [ ] G8 — P2: 설정을 켜면 agents 플러그인이 에이전트 터미널 탭을 따라가기 시작할 때 그 탭의 GUI 탭을 연다.
