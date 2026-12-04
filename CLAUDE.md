# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Repository rules (coding style, commit format, artifact handling) live in AGENTS.md, imported below. Packages under `src/` and `store-assets/` have their own short `AGENTS.md` too.

@AGENTS.md

## About this fork

A personal fork of `puemos/hls-downloader`, installed as **HLS Downloader (Svet)**. It adds preferred video quality and subtitle language settings, a copyable `yt-dlp`/`ffmpeg` command, master-playlist-first listing and separate `.vtt` caption capture. It is not published to any store.

## Commands

Requires Node.js 22.23.4+ and pnpm 12.16.1. If pnpm is not installed, prefix commands with `npx --yes pnpm@12.16.1`.

```bash
pnpm install --frozen-lockfile
pnpm test             # builds core + design-system, then tests all packages
pnpm run typecheck    # same prebuild, then tsc --noEmit in all packages
pnpm run security:audit
```

There is no lint script; Prettier is the only formatter configured.

Single package or single test:

```bash
pnpm test:core                                   # also test:background, test:popup, test:design-system
pnpm --filter ./src/core exec vitest run test/some.test.ts
pnpm --filter ./src/background exec vitest run -t "test name"
```

The per-package commands skip the `pretest` build. `background` and `popup` import core from `@hls-downloader/core/lib/...`, so run `pnpm run build:core` after editing core or they will test and build against stale output (likewise `build:design-system`).

### Building on Windows

`build`, `build:zip`, `dev` and several `test:e2e:*` scripts use POSIX environment syntax, so they fail under pnpm's default Windows shell. Run the steps separately in PowerShell:

```powershell
$env:DIST_DIR = "dist/mv3"; $env:MV_TARGET = "mv3"   # or dist/mv2 + mv2 for Firefox
npx --yes pnpm@12.16.1 run copy-assets
npx --yes pnpm@12.16.1 run build:packages
```

Load `dist\mv3` unpacked in Edge/Chrome, or `dist\mv2\manifest.json` as a temporary add-on in Firefox.

The `test:e2e:*` browser regressions are macOS-only (Brave, Firefox, FFmpeg) and are not part of CI; see README.md for what each covers.

## Architecture

Data flows one way through a single Redux store that lives in the background context:

1. `background/src/listeners` watch network requests and dispatch playlist and subtitle captures (filtered by `blocklist.json`).
2. `core` slices hold the state; epics in `core/src/controllers` react to actions and call use cases.
3. `popup` is a proxy store (`webext-redux`): it renders state and dispatches actions, and does no downloading itself.

**Dependency injection:** core is browser-agnostic. It declares `IFS`, `ILoader`, `IParser` and `IDecryptor` in `core/src/services`; the implementations are in `background/src/services` and are passed to `createStore` in `background/src/index.ts`. Changing one of these interfaces means updating the implementation and the mocks in core's tests.

**Epic registration:** `root-epic.ts` combines every export of `controllers/index.ts`, so a new epic only runs if it is exported there. A new slice must be added to both the reducer map and the `RootAction` union in `store/root-reducer.ts`.

**Persistence:** only `config` and `playlistPreferences` survive a restart (`background/src/persistState.ts`). Runtime state is deliberately not saved because binary IVs do not survive JSON-backed extension storage. New config fields need a default that applies to previously saved config.

**Job lifecycle:** a job is created before any network I/O. `prepare-job` then loads manifests and captions inside the job's cancellation/error boundary, and `jobs/prepared` installs the fragments before media download starts. See `core/TEST.md`.

**Storage and muxing:** `disk-backed-fs.ts` is the `IFS` implementation. Fragments and output are written to OPFS and muxed with `ffmpeg.wasm` (`ffmpeg-muxer.ts`, `disk-mux-client.ts`, `workers/disk-mux-worker.ts`). The legacy IndexedDB backend remains only so that older downloads stay readable.

**MV2 vs MV3:** `MV_TARGET` selects the manifest (`manifest.json` is MV2, `manifest.chrome.json` is MV3, so manifest changes usually go in both) and the bundle format. MV3's service worker has no DOM, so finalizing downloads is delegated to an offscreen document (`background/src/offscreen.ts`) over `runtime.sendMessage`. Changes to finalization must work in both paths.

**Build variants:** `NO_BLOCKLIST=true` (with `VITE_NO_BLOCKLIST`) produces the renamed "experimental" builds. CI builds all four MV × blocklist combinations and separately reproduces the Firefox MV2 build from a clean `git archive` (`AMO_SOURCE_REVIEW.md`).
