# 에이전트 GUI

[English](README.md)

터미널 탭에서 도는 에이전트 세션의 대화를 그 탭 위에 그리는 soksak 플러그인. 카드 머리의 GUI 토글이 보이고 숨기는 탭 오버레이다. 세션 데이터는 agents 플러그인의 노출에서 오고, GUI 는 세션 파일을 읽지 않는다.

- [체크리스트](docs/features.ko.md)
- [명세](docs/spec/gui.ko.md)
- [변경 기록](CHANGELOG.ko.md)

```sh
make install
make install-hooks
make test
make check
make build
```

## Release

`main` push와 pull request는 `.github/workflows/ci.yml`의 검사를 실행하고, push는 아무것도 release하지 않는다. 사람이 로컬에서 확인한 뒤 `gh workflow run release.yml -R soksak-app/plugin-agent-gui --ref main`으로 release를 시작한다. 그 run은 같은 검사를 실행하고, kit의 release gate는 원격에 tag가 없을 때만 `package.json`이 선언한 version을 release한다.
