# 에이전트 GUI

[English](gui.md)

GUI 탭은 터미널 탭에서 도는 에이전트 세션의 대화를 그리고, 같은 카드에서 그 탭 옆에 선다. 세션에 쓰는 것은 여전히 터미널 하나다. GUI 는 agents 플러그인의 노출로 세션을 읽고, 같은 노출로 세션에 입력한다. GUI 는 세션 파일이나 에이전트의 폴더를 읽지 않는다.

## 매니페스트

플러그인 `agent-gui`(패키지 `soksak-plugin-agent-gui`)는 다음을 선언한다.

- 탭 표면 view 페이지 `ui/gui.html`. 탭은 매개변수 `tab`, 곧 짝을 짓는 터미널 탭을 받는다.
- `requires` `["terminal"]` 과 범주 `terminal` 의 설정 `terminalPlugin`. GUI 탭은 이 터미널 플러그인의 탭과 짝을 짓는다.
- `dependencies` `{"@soksak/plugin-agents": ">=0.0.14"}`. view 는 자기 플러그인이 여기 적은 플러그인의 선언된 명령과 status 만 쓸 수 있다(core 의 view 표면 명세). GUI 는 `agents.session.read`, `agents.session.meta`, `agents.session.submit` 과 status `agents.session.list` 를 쓴다.

## 데이터

모든 값은 agents 플러그인에서 온다.

- `agents.session.read {tab, from?, count?}` 는 페이지 `{tab, kind, session, title, total, from, next, items, tools}` 를 준다. 항목은 프롬프트(`user`), 답(`text`), thinking(`thinking`), 호출(`tool`, 호출 내용은 `tools[id]`), 턴 끝(`turn`), 시스템 행(`system` 과 `subtype`), 다른 세션의 메시지(`message`) 중 하나다.
- `agents.session.meta {tab}` 은 상태줄 값을 준다. 모델, 권한 모드, 컨텍스트 토큰, 백그라운드 작업, 에이전트가 대기열에 둔 프롬프트, 열린 턴.
- `agents.session.submit {tab, text}` 는 세션에 한 줄을 입력한다.

`src/session.ts` 가 이 응답을 읽고, GUI 가 그리는 멤버가 없는 응답은 거절한다.

## 짝 짓기

GUI 탭은 매개변수 `tab` 에 터미널 탭을 적고, 그 탭의 카드에 선다(`src/pairing.ts`).

- `agent-gui.show {tab}` 은 터미널 탭을 담은 카드에 `core.layout.open {card, plugin: "agent-gui", params: {tab}}` 으로 그 탭의 GUI 탭을 연다. 이 명령은 창에 같은 params 의 탭이 있으면 그것을 고르므로, 터미널 탭 하나에 GUI 탭은 하나이고 두 번째 show 는 그 탭을 고른다. 탭은 설정 `terminalPlugin` 의 터미널 플러그인 탭이어야 한다. 창에 없는 탭, 다른 플러그인의 탭, 빈 설정은 거절한다. GUI 탭의 `{tab}` 을 돌려준다.
- `agent-gui.tui` 는 `core.layout.select {tab}` 으로 터미널 탭을 고른다. 머리의 `TUI` 버튼(element `agent-gui.tui`)이 이것을 실행한다.

모든 GUI 탭이 이 명령을 등록하므로, 창에 GUI 탭이 있는 동안 명령이 돈다.

## 탭 액션

GUI 탭은 status `agents.session.list` 가 적은 각 에이전트 탭에, 설정 `terminalPlugin` 이 가리키는 터미널 플러그인을 통해 라벨 `GUI` 의 액션 `agent-gui.show` 를 건다: `<plugin>.action.set {tab, id: "agent-gui.show", label: "GUI", owner: "agent-gui"}`(`src/tab-action.ts`). 탭마다 한 번 걸고, 목록을 떠났다 돌아온 탭에는 다시 걸며, 거절된 설정은 다음 값에서 다시 걸고 그 글은 view 의 오류 기록으로 간다. 플러그인 id 는 설정 값이며 고정된 이름이 아니고, 터미널 플러그인은 이 플러그인의 의존이 아니다.

페이지는 status `<plugin>.actions` 를 지켜본다. 값은 액션 레코드 `{tab, id, owner, sequence}` 의 목록, 그 목록을 `actions` 멤버로 가진 객체, 또는 탭에서 그 목록으로의 객체다. `sequence` 가 없는 레코드는 눌린 적이 없다. 페이지가 한 탭에서 처음 본 순번이 시작점이고, owner `agent-gui` 의 액션 `agent-gui.show` 레코드의 순번이 오르면 `agent-gui.show` 처럼 그 탭의 GUI 탭을 열거나 고른다.

## 따라가기

GUI 탭은 터미널 탭의 세션을 따라간다(`src/follow.ts`). 두 status 를 지켜본다. 프로그램 상태와 함께 터미널 탭을 담은 `core.grid`, 그리고 agents 플러그인이 세션의 새 레코드를 읽으면 그 탭의 행이 바뀌는 `agents.session.list`. 프로그램 상태, 탭의 존재, 행이 바뀌면 세션을 다시 읽고, 같은 값이면 읽지 않는다. 읽는 동안 바뀌면 그 뒤에 한 번 더 읽는다.

첫 읽기는 `agents.session.read {tab, from: 0, count: 1}` 로 세션과 전체 수를 묻고, 마지막 200 항목을 싣는다. 다시 읽기는 실린 항목의 끝, 또는 아직 돌던 첫 실린 호출에서 시작하므로, 끝난 호출은 결과와 함께 다시 그려진다. agents 플러그인의 페이지는 도는 호출을 모두 담는다. 다른 세션(clear 뒤 등)이나 실린 항목보다 적은 전체 수가 오면 새 세션의 마지막 200 항목부터 다시 시작한다. `agent-gui.older` 는 첫 실린 항목 앞의 200 항목을 싣는다. 항목 뒤에 GUI 는 `agents.session.meta {tab}` 을 읽는다. 거절된 읽기는 읽기가 성공할 때까지 머리 아래 오류 줄에 그 글을 보인다.

머리는 세션 제목과 터미널 탭의 프로그램 상태를 보인다. `작업 중`, `응답 필요`, `대기`, `오류`, 프로그램 상태가 없는 탭은 `실행 중인 에이전트 없음`, 창에 탭이 없으면 `터미널 탭 없음`. status `agent-gui.view` 는 `{tab, paired, session, title, program, from, total, queue, error}` 를 담는다.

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

대기열은 공백을 접어 글을 비교한다. 한 번에 한 줄만 입력하므로 줄은 보낸 순서대로 세션에 닿는다. 프로그램이 사람을 기다리는 동안 줄은 `held` 이고, 기다림이 끝나면 대기열이 다시 돈다. 그래서 줄이 사람이 보지 않은 질문에 답하는 일은 없다. 거절된 입력은 한 번 더 시도하고, 그다음에는 거절 사유와 함께 `stuck` 으로 멈춘다. 입력된 줄은 다시 입력하지 않는다. 에이전트가 5초 안에 받지 않은 입력은 `stuck` 으로 멈추고, 사람이 지우거나 다시 보낸다. 사람이 터미널 탭에서 친 프롬프트는 같은 글의 보류 중인 줄을 확인하지 않는다. 내려졌다 복원된 탭은 awaiting 줄은 그대로 기다리고, 입력의 답을 받지 못한 줄은 stuck 으로, 나머지는 다시 보류한다.

## 픽스처

테스트는 `test/fixtures/session-replay.json` 에서 대화를 읽는다. 녹화된 Claude Code 세션에 대해 agents 노출이 준 답이다. agents 플러그인 체크아웃에서 한 번 만든다. 그 mock window 가 마스킹된 타임라인 `test/mock/timelines/claude.jsonl` 을 재생하고, 녹화의 각 줄을 입력하며, 스크립트는 각 줄 전과 답 뒤에 `window.read({count: 1000})`, `window.meta()`, 행을 저장한다. mock 홈과 머신의 폴더는 `{mock}`, `{mock-slug}`, `{tasks}` 가 된다. 스크립트는 [영문 명세](gui.md#fixture)에 있다.

이 저장소의 테스트는 agents 플러그인의 어떤 것도 import 하지 않는다. 픽스처를 그 노출의 답으로 읽는다.
