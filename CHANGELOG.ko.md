# 변경 기록

[English](CHANGELOG.md)

## 미출시

- G1: 플러그인은 패키지 `soksak-plugin-agent-gui` 의 `agent-gui` 이고, 현행 매니페스트, TypeScript 소스, esbuild 번들, vitest 테스트로 되어 있다.
- G2: GUI 탭은 `agents.session.read` 와 `agents.session.meta` 로 터미널 탭의 세션을 따라가고, `core.grid` 나 `agents.session.list` 가 바뀔 때마다 다시 읽으며, status `agent-gui.view` 와 함께 `agent-gui.show`·`agent-gui.tui` 를 제공한다. `terminalPlugin` 의 터미널 플러그인으로 각 에이전트 탭에 액션 `agent-gui.show` 를 걸고, 눌린 탭의 GUI 탭을 연다.
