# 로컬 개발

agent-gui는 릴리즈하기 전에 로컬 빌드로 개발하고, 일회용 앱 인스턴스에서 증명한다. 릴리즈한 것은 설치되면 정해진 자리에 들어간다. 로컬
개발은 각 부품을 로컬 소스에서 빌드하고 그 결과를 바로 그 자리에 넣는다. 그래서 인스턴스는 같은 버전을 설치했을 때와 똑같은 것을 실행한다.

## 설치가 각 부품을 넣는 자리

| 부품 | 설치 자리 |
| --- | --- |
| core | 앱 번들(mygo는 `soksak.app`). 화면이 가져오는 플러그인 API(`@soksak/plugin-api`, `/view`, `/ui`, `/screen-hash`)가 든 core root는 앱 실행 파일 안에 들어 있고, 화면에는 `soksak://core/modules/@soksak/plugin-api/`로 제공된다 |
| 플러그인(terminal, agents, agent-gui) | `<설정 폴더>/plugins/<플러그인 id>/<버전>/`에 릴리즈 팩의 파일이 들어간다. 설치기가 쓰는 기록은 `<설정 폴더>/plugins/installed.json`(형식 3: `plugins.<id>` `{version, path: "plugins/<id>/<버전>", enabled, sidecars}`)에 있다 |
| sidecar(sidecar-vt) | `<설정 폴더>/sidecars/<패키지 이름>/<버전>/<플랫폼>/` |

`<설정 폴더>`는 앱에 `--config-dir`로 주는 폴더다. 일회용 인스턴스는 자기 폴더를 쓴다. 사람이 쓰는 앱의 설정은 쓰지 않는다.

## 반복

1. 부품을 로컬 소스에서 빌드한다.
2. 결과를 인스턴스의 설치 자리에 넣는다. 파일, 구조, 기록은 설치기가 남기는 것과 같다.
3. 인스턴스가 그것을 쓰게 한다. 플러그인은 창마다 다시 불러오고(`sok --config-dir <설정 폴더> host.window.reload --window <창>`), sidecar는 다시 시작하고, core는 앱을 다시 시작한다. 로컬 스택은 1에서 3까지를 `./build.sh <부품> --into <인스턴스>`로 한다.
4. 인스턴스의 endpoint(`sok --config-dir <설정 폴더> …`)로 조작한다. 동작마다 전과 후에 창을 캡처하고, 캡처를 확정한 디자인과
   같은 순간의 터미널 화면과 비교한다.
5. 결함이 있는 자리에서 고친다. 어느 저장소에 있든 그 저장소에서 고치고, 다시 반복한다.

로컬 registry index나 `file:` 의존성으로 설치를 대신하지 않는다. 그러면 설치했을 때와 다른 것이 실행된다. 넣은 구조가 같은 버전을 설치기가
설치한 구조와 같은지 검사해서 둘을 같게 유지한다.

## 테스트와 타입 검사

agent-gui의 화면 번들은 플러그인 API를 담지 않는다. 화면에는 core가 제공한다. 테스트는 같은 플러그인 API를 `package.json`의 `engines.soksak`이
선언한 core 버전의 패키지 `@soksak/plugin-api`에서 가져온다. `test/core-api.ts`는 변수 `SOKSAK_PLUGIN_API`가 가리키는 폴더를, 없으면 설치된
`@soksak/plugin-api`를 쓰고, 둘 다 없거나, 폴더에 다른 패키지나 `engines.soksak` 밖의 버전이 있거나, API의 모듈이 하나라도 없으면 테스트를
실패시킨다. 건너뛰지 않는다. `vitest.config.ts`는 `@soksak/plugin-api`와 그 모듈을 그 폴더에서 찾고, 페이지를 번들하는 테스트도 거기서 찾는다.
페이지는 `test/host.ts`의 테스트 호스트, 곧 앱의 창이 가진 observer를 더한 jsdom 창에서 돈다. 타입 검사는 페이지가 쓰는 멤버의
선언(`src/view-api.d.ts`)을 읽으므로 패키지가 필요 없다.

core 출시의 플러그인 API 출시 파일은 `soksak-plugin-api-<version>.tgz`다. `engines.soksak`이 선언한 버전을 core가 출시하기 전에는, 그 버전인
로컬 core 소스의 플러그인 API를 묶은 것 위에서 테스트를 돌린다. core의 `packages/plugin-api`에서 `pnpm pack`이 출시 파일을 쓰고,
`SOKSAK_PLUGIN_API`는 그 파일을 푼 `package` 폴더를 가리킨다.

```sh
pnpm --dir <core>/packages/plugin-api pack --pack-destination <folder>
tar -xzf <folder>/soksak-plugin-api-<version>.tgz -C <folder>
SOKSAK_PLUGIN_API=<folder>/package make test
```

저장소는 다른 저장소의 폴더를 적지 않는다. 테스트를 돌리는 사람이 적는다.

## 인스턴스가 남기는 기록

인스턴스에서 띄운 에이전트 CLI는 사람의 홈에 기록을 쓴다. Claude Code의 프로젝트 기록이나 Codex의 trust 항목 같은 것들이다. 인스턴스를
멈출 때 이 기록을 백업한 다음 지운다. 지우는 것은 그 인스턴스가 만든 기록뿐이다.
