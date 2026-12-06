# agent-gui plugin repository: the install, test, check, build and pack targets (docs/features.md). pack writes the release with pnpm pack.
.PHONY: install test check check-components check-timers build pack check-range install-hooks

# The installation stage (core docs/spec/plugins.md#repositories): it installs the locked dependencies; the tests, checks and packs consume them without installing.
install:
	pnpm install --frozen-lockfile

# test checks the types and runs the tests of this plugin.
test:
	pnpm run typecheck
	pnpm test

# check runs the record check and the command name check of the kit release that package.json pins.
check: check-components check-timers
	pnpm exec sok-check docs
	pnpm exec sok-check commands

# check-components fails where a source outside the component modules creates an element or writes a style, and where a source writes a
# color of its own (docs/spec/gui.md#components).
check-components:
	node scripts/check-components.mjs

# check-timers fails where a source of src/ sets a timeout, an interval or an animation frame, or loops on a time, without the reason in the
# comment above it: a coalesce after an event, a bound of the wait for an event, or the time itself as the input (docs/spec/gui.md#timers).
check-timers:
	node scripts/check-timers.mjs

# build writes ui/gui.js from src/main.ts; package.json ships it with the page.
build:
	pnpm run build

pack: check build
	@test -n "$(OUT)" || { echo "make pack OUT=<folder>" >&2; exit 2; }
	pnpm pack --pack-destination $(OUT)

# The commit messages and the checklist history of RANGE, because a published commit is kept. CI runs it on the commits since the
# previous release tag (core docs/spec/installation.md#release-checks). Example: make check-range RANGE=origin/main..HEAD
check-range:
	@test -n "$(RANGE)" || { echo "make check-range RANGE=<revision range>" >&2; exit 2; }
	pnpm exec sok-check commits "$(RANGE)"
	pnpm exec sok-check docs --range "$(RANGE)"

# Sets this repository to use .githooks, which checks commit messages and records at commit time.
install-hooks:
	@git config core.hooksPath .githooks
