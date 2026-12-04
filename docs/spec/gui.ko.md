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
