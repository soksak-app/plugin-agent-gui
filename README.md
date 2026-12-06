# Agent GUI

[한국어](README.ko.md)

A soksak plugin that draws the conversation of an agent session that runs in a terminal tab over that tab, as a tab overlay that the toggle GUI in the head of the card shows and hides. The session data comes from the exposure of the agents plugin; the GUI reads no session file.

- [Checklist](docs/features.md)
- [Specification](docs/spec/gui.md)
- [Changelog](CHANGELOG.md)

```sh
make install
make install-hooks
make test
make check
make build
```

## Release

A push to `main` and a pull request run the checks of `.github/workflows/ci.yml`, and a push releases nothing. A person starts a release after verifying it locally with `gh workflow run release.yml -R soksak-app/plugin-agent-gui --ref main`; the run runs the same checks, and the release gate of the kit releases the version that `package.json` declares only when the remote has no tag of it.
