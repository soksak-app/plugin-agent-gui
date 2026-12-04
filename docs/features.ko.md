# 기능

[English](features.md)

항목 상태는 `[ ]` 대기, `[~]` 진행, `[o]` 완료, `[!]` 보류, `[-]` 종료다.

- [o] G1 — P1: 플러그인 `agent-gui` 는 현행 core 에서 로드된다. 탭 표면은 에이전트 터미널 탭 하나를 따라가고, 로직은 테스트가 있는 TypeScript 모듈이다([gui](spec/gui.ko.md)). Input: 매니페스트 `plugin.json`, `src/` 소스, 녹화된 세션 `test/fixtures/session-replay.json`. Expected: `plugin.json` 이 id `agent-gui`, 매개변수 `tab` 의 탭 표면, `requires` `terminal`, 설정 `terminalPlugin`, agents 플러그인 의존을 선언한다. 입력 대기열, 호출 요약, diff, 서브에이전트 진행은 `src/` 모듈이고 녹화된 세션으로 테스트한다. `make test` 와 `make check` 가 돈다. Red: 필드 `entry` 가 있는 매니페스트는 매니페스트 리더가 `plugin.json: unknown field entry` 으로 거절한다. Verified: `make test`(테스트 25개)와 `make check` 통과.
- [ ] G2 — P1: GUI 탭은 같은 카드의 에이전트 터미널 탭과 짝을 짓고 agents 노출로 그 세션을 따라간다. [TUI] 는 터미널 탭을 고르고, `agent-gui.show {tab}` 은 터미널 탭의 GUI 탭을 열거나 고른다.
- [ ] G3 — P1: GUI 탭의 대화는 세션의 모든 항목 종류를 그리고, 큰 세션은 페이지로 나눠 그리며, 각 행에 element 이름이 있다.
- [ ] G4 — P1: GUI 탭의 상태줄과 입력: 프로그램 상태, 턴의 경과 시간과 토큰, 컨텍스트 미터, 대기열 칩, 입력 대기열을 거치는 입력.
- [ ] G5 — P2: 세션 패널: 환경, 컨텍스트, 커넥터, 쓴 파일, PR, 백그라운드 작업, 목표를 접이식 카드로 보이고, 에이전트가 알리지 않는 섹션은 숨긴다.
- [ ] G6 — P1: 대기 카드: 권한, 질문, 플랜 승인은 `agents.session.answer` 로 답하고, GUI 가 답할 수 없는 대기는 한 번 눌러 터미널 탭으로 보낸다.
- [ ] G7 — P2: GUI 와 터미널 탭 사이의 전환은 스크롤 위치, 초안, 패널 상태를 지키고, 터미널 탭에서 친 줄을 보이며, 프로그램의 끝과 복귀를 보인다.
- [ ] G8 — P2: 에이전트의 터미널 탭이 터미널 플러그인이 노출한 탭 액션으로 [GUI] 를 보이고, 그것이 `agent-gui.show` 를 실행한다.
