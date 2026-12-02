### Version 0.1.2
* Build with TypeScript 7.0.2 and bundle with `Bun.build` instead of esbuild; type checking runs through `bun check`
* Source reformatted to the shared style (double quotes, Allman braces) and an unused `glob` import removed; no functional change

### Version 0.1.1
* Harden `TortoiseGitProc.exe` detection: probe standard Windows install paths before falling back to 64-bit and `WOW6432Node` registry queries, re-resolve on demand without restarting VS Code, and log diagnostics to the `TortoiseGit` output channel
* Fix extension icon to display `GIT` with Git brand color
* Migrate build and tooling to Atomix Lite (`pnpm`, `esbuild` CJS bundle, strict TypeScript 6, `oxlint`, `Vitest`)

### Version 0.1.0
* Initial release
* All TortoiseGit commands: pull, push, fetch, commit, revert, log, diff, merge, check for modifications, repository browser, switch/checkout, resolve, stash save/pop, revision graph, tag, branch, rebase, cleanup, reflog, browse references, settings
* File commands: commit, revert, log, add, blame, diff, check for modifications, resolve, rename, remove
* TortoiseGit submenu in explorer and editor right-click context menus
* Workspace and file-level action pickers
* SVN status bar item (click opens Check for Modifications)
* Multi-root workspace support
* Auto-detect TortoiseGitProc.exe from Windows registry
* Keybindings with `Alt+G` prefix
