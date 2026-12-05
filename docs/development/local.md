# Local development

agent-gui is developed and proved on local builds, in disposable application instances, before anything is released. A release ends up
installed in fixed places; local development builds each part from its local source and puts the output directly into those places, so the
instance runs exactly what an installation of those versions would run.

## Where an installation puts each part

| Part | Installed place |
| --- | --- |
| core | the application bundle (`soksak.app` for mygo); the core root, which holds the plugin API that views import (`@soksak/plugin-api`, `/view`, `/ui`, `/screen-hash`), is embedded in the application executable and served to views as `soksak://core/modules/@soksak/plugin-api/` |
| a plugin (terminal, agents, agent-gui) | `<config dir>/plugins/<plugin id>/<version>/`, the files of its release pack, with its entry in `<config dir>/plugins/installed.json` (format 3: `plugins.<id>` `{version, path: "plugins/<id>/<version>", enabled, sidecars}`) |
| a sidecar (sidecar-vt) | `<config dir>/sidecars/<package name>/<version>/<platform>/` |

`<config dir>` is the folder given to the application with `--config-dir`. A disposable instance has its own folder; the configuration of
the person's application is never used.

## The loop

1. Build the part from local source.
2. Put the output into its installed place of the instance, with the same files, layout and records as the installer leaves.
3. Make the instance take it: reload each window (`sok --config-dir <config dir> host.window.reload --window <window>`) for a plugin, restart the sidecar, or restart the application for core. The local stack does steps 1 to 3 with `./build.sh <part> --into <instance>`.
4. Drive the instance through its endpoint (`sok --config-dir <config dir> …`) and capture the window before and after every action;
   compare the capture with the confirmed design and with the terminal screen of the same moment.
5. Fix where the defect is, in whichever repository holds it, and repeat.

No local registry index and no `file:` dependency stand in for an installation: they would run something other than what an installation
runs. A check that the deployed layout equals the layout that the installer produces for the same version keeps the two the same.

## Tests and type checks

The view bundle of agent-gui does not carry the plugin API; core serves it to the view. Tests and type checks import the same plugin API
from the core root that the build stages and embeds in the application, the staged copy of the same files: `test/core-api.ts` names its
folder, `out/core-root/modules/@soksak/plugin-api/` of the local stack, `vitest.config.ts` resolves `@soksak/plugin-api` and its modules
there, and the test that bundles the pages resolves them there too. When a file of it is missing, the tests fail; they never skip. The type
check reads the declarations of the members that the pages use (`src/view-api.d.ts`), so it needs no package.

## Records the instance leaves

An agent CLI started in an instance writes records into the home of the person, such as the project records of Claude Code and the trust
entries of Codex. They are removed when the instance is stopped, after a backup, and only the records that the instance created.
