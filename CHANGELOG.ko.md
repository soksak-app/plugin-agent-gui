# 변경 기록

[English](CHANGELOG.md)

## 미출시

- G83: `plugin.json`의 agents 플러그인 의존은 페이지가 호출하는 `agents.session.draft`(A154)와 `agents.session.respond`(A147)가 처음 들어간 agents 버전인 `>=0.0.22`이다.
- G82: 버전은 core `^0.0.76`과 agents 플러그인 `>=0.0.22`용 0.0.8이므로 릴리즈 실행이 0.0.7 뒤의 작업을 게시한다. 오류, 대기, 거부, 권한 요청과 함께 그린 호출(G37~G43), effort와 남은 사용량(G44), 화면의 경고(G45, G51), 페이지의 기록과 generation(G47, G50), 대기, 로그인, 주소, 폼에 대한 답(G52, G63, G65~G70), core 컴포넌트 키트로 그린 GUI(G54), 입력 줄과 공유하는 초안(G62), agents가 읽지 못하는 화면(G72, G73), 이벤트로 판단하는 멈춘 줄(G74), submit이 답하는 받음(G76), 타이머 이유(G75, G77)다. `engines.soksak`은 core 0.0.76을 받는 `^0.0.76`으로 둔다.
- G80: main push는 검사만 실행한다. 사람이 `gh workflow run release.yml -R soksak-app/plugin-agent-gui --ref main`으로 release를 시작한다.

## 0.0.7

- G34: GUI 는 자기 탭이 아니라 claude-code 와 codex 의 터미널 탭 위의 탭 오버레이 `agent-gui.gui` 이고, core 가 카드 머리에 그리는 토글 `GUI` 가 보이고 숨긴다. 탭이 사는 동안 살고, 그 탭에서 끝났다가 다시 시작한 에이전트를 따라가며, `agents.session.resume {kind, session, cwd, home, tab}` 으로 같은 탭에서 세션을 재개하고, 자동 GUI 는 `core.tab.overlay` 로 보인다. `agent-gui.show`, `agent-gui.resume.open`, 탭 액션, TUI 버튼, 탭 상태, 설정 `terminalPlugin` 은 없어졌다.
- G35: 턴의 중단은 사람의 프롬프트가 아니라 이유를 담은 `중단됨` 행으로, 그 뒤의 턴은 `턴 중단됨` 으로 그린다.
- G36: 버전 0.0.7 을 출시한다. core `^0.0.74` 와 플러그인 API 0.0.74, agents 플러그인 `>=0.0.21` 용이다.

## 0.0.6

- G30: 터미널 탭의 에이전트가 끝난 뒤 GUI 탭은 아무것도 읽지 않고 오류를 보이지 않는다. 끝남 줄이 끝을 알리고 대화는 남는다.
- G31: 중지 뒤 거부된 `agents.session.clear` 는 그 뒤 첫 줄만 멈춘다. 뒤의 줄은 전처럼 입력한다.
- G32: 대기열의 변화를 바로 탭 상태에 쓰므로 지운 줄이 다시 불러온 뒤 돌아오지 않고, 멈춘 줄 뒤에 다시 보낸 줄은 그 프롬프트에서 대기열을 떠난다.
- G33: 버전 0.0.6 을 출시한다. core `^0.0.72`, 플러그인 API 0.0.72, agents 플러그인 `>=0.0.18` 용이다.

## 0.0.5

- G25: 중지 뒤 첫 줄은 입력하기 전에 `agents.session.clear` 로 에이전트의 입력 줄을 지우므로, 중지가 되돌려 놓은 프롬프트에 더는 붙지 않는다.
- G26: GUI 탭이 보이는 동안 따라가는 탭의 읽지 않은 세션을 `agents.session.seen` 으로 읽음으로 표시하므로, agents 목록에 `새 응답` 으로 남지 않는다.
- G27: `agent-gui.show` 와 자동 GUI 는 모든 창에서 플러그인의 서비스로 돈다. 섹션 `agent-gui.actions` 와 그 사이드바 세트는 없앴다.
- G28: 재개는 `agents.session.resume` 이 답한 터미널 탭을 따라간다.
- G29: 버전 0.0.5 를 출시한다. core `^0.0.72`, 플러그인 API 0.0.72, agents 플러그인 `>=0.0.18` 용이다.

## 0.0.4

- G23: 에이전트 터미널 탭의 [GUI] 버튼은 `plugin.json` 의 탭 액션 `gui` 이며, 어떤 사이드바를 골랐든 core 가 그리고 실행한다. 섹션은 더는 터미널 플러그인을 통해 액션을 걸거나 지우거나 따라가지 않는다.
- G24: 버전 0.0.4 를 출시한다. core `^0.0.71` 과 플러그인 API 0.0.71 용이다.

## 0.0.3

- G15: 속성 `hidden` 을 가진 모든 요소가 자리를 차지하지 않으므로, 도는 에이전트에 끝남 줄과 빈 오류 줄이 보이지 않는다.
- G16: 거절된 `agents.session.interrupt` 는 거절한 탭에 대해서만 `중지` 를 숨긴다. 재개한 세션의 탭과 성공한 중지는 다시 보인다.
- G17: 사람이 끝에 두는 동안 대화는 끝을 따라간다. 아래 자리가 바뀌어도, 재개 뒤에도 그렇다.
- G18: 입력 대기열은 중지가 입력 줄에 되돌려 놓은 프롬프트에 이어 에이전트가 받은 줄을 확인하므로, 그 줄은 더 이상 멈춤으로 표시되지 않는다.
- G19: 대기 카드는 모든 종류의 대기에 `agents.session.choices` 를 읽고, 호출을 알리지 않는 대기에도 화면의 선택지를 보인다.
- G20: GUI 탭은 `tab.title` 로 따라가는 세션의 제목, 없으면 에이전트 이름을 보인다.
- G21: 섹션은 에이전트가 끝난 터미널 탭의 [GUI] 액션을 `<plugin>.action.clear` 로 지운다.
- G22: 버전 0.0.3 을 출시한다. core `^0.0.69` 와 플러그인 API 0.0.69 용이다.

## 0.0.2

- G13: 끝남 줄의 `재개` 가 `agent-gui.resume` 을 실행한다. 마지막 메타 값의 세션을 `agents.session.resume` 으로 재개하고, 돌려받은 소유 세션을 보이는 터미널 탭을 따라간다. 탭 상태가 따라가는 탭을 지니고, 재생 픽스처는 메타 값의 홈을 지닌다.
- G9: GUI 탭이 agents 플러그인의 세션 명령을 이름으로 실행하고, core 0.0.69 가 agents 플러그인의 섹션에서 그것을 제공한다.
- G12: 섹션이 탭의 표면을 적은 `runtime.command.run` 과 `runtime.status.watch` 로 각 에이전트 탭의 표면에서 [GUI] 액션을 걸고 `<plugin>.actions` 를 따라간다.
- G14: 버전 0.0.2 를 출시한다. core `^0.0.69` 와 플러그인 API 0.0.69 용이다.

## 0.0.1

- G1: 플러그인은 패키지 `soksak-plugin-agent-gui` 의 `agent-gui` 이고, 현행 매니페스트, TypeScript 소스, esbuild 번들, vitest 테스트로 되어 있다.
- G2: GUI 탭은 `agents.session.read` 와 `agents.session.meta` 로 터미널 탭의 세션을 따라가고, `core.grid` 나 `agents.session.list` 가 바뀔 때마다 다시 읽으며, status `agent-gui.view` 와 함께 `agent-gui.show`·`agent-gui.tui` 를 제공한다. `terminalPlugin` 의 터미널 플러그인으로 각 에이전트 탭에 액션 `agent-gui.show` 를 걸고, 눌린 탭의 GUI 탭을 연다.
- G3: 대화는 세션의 모든 항목 종류를 그린다. 프롬프트, markdown 답, thinking, diff 와 출력을 가진 종류별 호출, 묶음, 서브에이전트, 백그라운드 작업 알림, 메시지, 턴, 시스템 행. 바뀌지 않은 행은 그대로 둔다.
- G4: 상태줄은 턴의 경과 시간과 함께 프로그램 상태, 컨텍스트 미터, 백그라운드 작업, 모드, 모델을 보이고, 입력은 줄마다의 칩과 에이전트 대기 프롬프트 칩과 함께 입력 대기열로 줄을 보낸다.
- G10: 기본 오른쪽 창 사이드바 세트의 섹션 `agent-gui.actions` 가 에이전트 탭을 나열하고, `agent-gui.show` 를 제공하며, `core.grid` 의 각 에이전트 탭에 [GUI] 액션을 걸고 각 탭의 `<plugin>.actions` 누름을 따라간다. GUI 탭은 더 이상 액션을 걸지 않는다.
- G5: 대화 오른쪽의 세션 패널이 `agents.session.meta` 값을 접이식 카드로 보이고, `agent-gui.panel` 이 패널을 보이거나 숨긴다.
- G6: 대기 카드가 권한 요청, 질문, 플랜 승인을 `agents.session.choices` 의 선택지와 함께 보이고 `agent-gui.answer` 로 답하며, 다른 대기는 터미널 탭으로 보낸다.
- G7: GUI 탭이 초안, 패널, 스크롤 위치, 대기열을 탭 상태에 쓰고 재시작 뒤 다시 보이며, 터미널 탭에서 친 프롬프트를 표시하고, 에이전트와 터미널 탭의 끝을 보이고, 에이전트가 돌아오면 다시 따라가며, `다시 읽기` 로 다시 읽는다.
- G8: 설정 `autoClaude`, `autoCodex` 가 터미널 탭에서 그 에이전트가 시작하면 그 탭의 GUI 탭을 연다.
- G11: 입력 옆 `중지` 버튼이 `agents.session.interrupt {tab}` 을 부르는 `agent-gui.stop` 을 실행하고, 거절되면 숨는다.
