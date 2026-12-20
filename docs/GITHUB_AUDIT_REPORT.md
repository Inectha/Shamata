# GitHub Releases, Repository Metadata & Pages Alignment Audit

**Audit Date:** 2026-12-19  
**Auditors:** `shamata-github-lead` + `shamata-community-comms` (Milestone M5, strictly read-only)  
**Scope:** `Inectha/Shamata` (now `Inectha/Shamata-GUI`) and `Inectha/Shamata-NNUE` (remote GitHub API `GET` + local read-only comparison against `resources/engines/`, `release/`, and `..\Shamata-NNUE`)  
**Remote Mutation Status:** **0 remote mutations performed** (zero `git push`, zero `git tag`, zero `POST`/`PATCH`/`DELETE` calls).

---

## 1. Executive Summary & Critical Findings

| Area | Status | Key Finding |
| :--- | :---: | :--- |
| **`Inectha/Shamata-GUI` (`v1.2.0`–`v1.5.0`) Binary & `latest.yml` Integrity** | **PASS** | All **12** modern releases (`v1.2.0`–`v1.5.0`) contain the full 4-asset contract (`Shamata-Setup-<ver>-win-x64.exe`, `.blockmap`, `Shamata-<ver>-win-x64.zip`, `latest.yml`). Every `latest.yml` matches the attached installer filename, exact byte size, 88-char base64 SHA-512, and `electron/updater.ts` regexes. |
| **Repo Rename (`Inectha/Shamata` → `Inectha/Shamata-GUI`)** | **WARN** | GitHub repo `full_name` is now **`Inectha/Shamata-GUI`**. GitHub HTTP/API redirects from `Inectha/Shamata` still resolve for `GET`, but `homepage`, `electron/updater.ts`, `README.md`, `ISSUE_TEMPLATE/config.yml`, and `Shamata-NNUE/notify-shamata-app.yml` still reference `Inectha/Shamata`. |
| **Orphan Tag & Bare Release Bodies (`Inectha/Shamata-GUI`)** | **WARN** | Tag `v1.1.2` has **no GitHub Release**. **25 of 27** releases (including `v1.4.0` and `v1.5.0`) only have an auto-generated `**Full Changelog**: .../compare/...` line (`v1.1.4` is empty; `v1.0.0` repeats the link 3×). Only `v1.3.3` has curated highlights, engine/net specs, and download guidance. |
| **CRITICAL Engine Desync (`Inectha/Shamata-NNUE` Remote vs. Local)** | **FAIL** | `Inectha/Shamata-GUI` (`v1.3.2`–`v1.5.0`) bundles **`Shamata NNUE 0.2.0`** + **`gen11_c768.nnue`**. Local `..\Shamata-NNUE` is already at **`0.2.0`**, **but remote `github.com/Inectha/Shamata-NNUE` (`main` @ `bc0a14f`) is still at `v0.1.0` (`gen9_p26.nnue`)** with no `v0.2.0` commit/tag/release! Triggering `sync-engine.yml` today would **downgrade** the GUI engine back to `0.1.0`. |
| **Engine `README.md` & Trademark Drift (`..\Shamata-NNUE`)** | **FAIL** | `..\Shamata-NNUE\README.md` (local & remote) contains the protected third-party name **`Shredder`** on line 46, still documents `v0.1.0` / `gen9_p26.nnue` instead of `0.2.0` / `gen11_c768.nnue`, and `Inectha/Shamata-NNUE` has an empty GitHub `homepage` and missing `CODE_OF_CONDUCT.md` (85% community health). |
| **GUI `README.md` & Screenshot Drift** | **WARN** | `README.md` embeds 10 `docs/screenshots/*.png` paths that do not exist locally, links `1.4.0` downloads in Quick Start, lists 4 themes instead of 8, omits `Syzygy 3-4-5`, and cites `138 tests`. *(Tracked for M6 local doc-sync.)* |

---

## 2. Repository Metadata Comparison

| Field | `Inectha/Shamata-GUI` (alias `Inectha/Shamata`) | `Inectha/Shamata-NNUE` |
| :--- | :--- | :--- |
| **Canonical `full_name`** | `Inectha/Shamata-GUI` | `Inectha/Shamata-NNUE` |
| **Description** | `Free, open-source Windows chess studio with bundled Shamata-NNUE, multi-engine UCI analysis, adaptive Elo sparring & Blunder Coach, Engine Match Studio, Lichess Bot cockpit (Auto-Match & Auto-Tune), Horizon Minimax, SHDB v3 database, SM-2 repertoire trainer & vector-SVG PDF dossiers.` | `Original UCI Chess Engine in Rust - Fast NNUE (SHNN v1 AVX2), Practical HumanGM Mode, Broadcast Telemetry & Native Lichess Bot.` |
| **Homepage URL** | `https://github.com/Inectha/Shamata/releases/latest` *(uses old slug)* | *(empty)* |
| **Topics** | `chess`, `chess-analysis`, `chess-board`, `chess-database`, `chess-engine-gui`, `chess-training`, `electron`, `engine-match`, `lichess-bot`, `nnue`, `opening-repertoire`, `pgn`, `pgn-reader`, `polyglot`, `react`, `syzygy`, `typescript`, `uci` (`18`) | `avx2`, `bitboard`, `broadcast`, `chess`, `chess-engine`, `human-chess`, `lazy-smp`, `lichess-bot`, `nnue`, `rust`, `simd`, `syzygy`, `uci` (`13`) |
| **Default Branch** | `main` (`acb8398`, `2026-12-19T16:04:22Z`) | `main` (`bc0a14f`, `2026-12-19T02:23:48Z`) |
| **License** | `MIT` | `GPL-3.0` |
| **Discussions / Pages** | `has_discussions: false`, `has_pages: false` | `has_discussions: false`, `has_pages: false` |
| **Open Issues / PRs** | `0` open issues, **`8` open Dependabot PRs** (`#1`–`#8`) | `0` open issues, **`7` open Dependabot PRs** (`#1`–`#7`) |
| **Community Profile** | `100%` (`LICENSE`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `.github/ISSUE_TEMPLATE/*.yml`, `pull_request_template.md`) | `85%` (missing `CODE_OF_CONDUCT.md`; `SECURITY.md` only lists `0.1.x`; `CONTRIBUTING.md` still says only `bootstrap.nnue` is tracked) |
| **Stars / Downloads** | `4` stars · `176` total release asset downloads | `0` stars · `12` total release asset downloads |

> **Note on `/community/profile` API:** GitHub's REST `/community/profile` returns `issue_template: false` for both repos because GitHub's legacy health endpoint only detects `.md` issue templates rather than `.github/ISSUE_TEMPLATE/*.yml` YAML forms; both repos do have working `bug_report.yml` and `feature_request.yml` forms.

---

## 3. `Inectha/Shamata-GUI` (`Inectha/Shamata`) — All 27 Releases & 28 Tags Audit

### 3.1 Tag vs. Release Parity & Local Version Alignment
- **Tags count:** `28` (`v1.0.0` .. `v1.5.0`)
- **Releases count:** `27` (`v1.0.0` .. `v1.5.0`)
- **Orphan tag without a GitHub Release:** **`v1.1.2`** (commit `a080fa44105c4ad5a82680368560a99ecf3d59ac`)
- **Local `package.json` vs. Latest GitHub Release:** Both are **`1.5.0`** (`v1.5.0` published `2026-12-19T15:59:26Z` from `6159eb4`). Local `release/Shamata-Setup-1.5.0-win-x64.exe` (`103,999,287 B`, rebuilt locally at `23:40:10Z`) differs slightly in bytes/SHA-512 from the CI-published `v1.5.0` asset (`103,999,161 B`), which is expected from a local rebuild. Upcoming `v1.5.1` roadmap changes are strictly local/unreleased.

### 3.2 Complete Release Table (All 27 Releases)

All `27` releases have `draft: false`, `prerelease: false`, and `target_commitish: main`.

| Tag | Title | Published (UTC) | Assets (`Exe` / `Blk` / `Zip` / `Yml`) | `latest.yml` & `updater.ts` Match | DL | Release Body Status |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `v1.5.0` | Shamata v1.5.0 | 2026-12-19T15:59:26Z | 4 (`104.0 MB` / `108 KB` / `132.0 MB` / `359 B`) | **OK** (`1.5.0`, exact size & 88-char SHA-512) | 7 | **Bare compare link only** (`Inectha/Shamata-GUI/compare/v1.4.0...v1.5.0`) |
| `v1.4.0` | Shamata v1.4.0 | 2026-12-19T14:23:32Z | 4 (`104.7 MB` / `108 KB` / `132.5 MB` / `359 B`) | **OK** (`1.4.0`, exact size & 88-char SHA-512) | 8 | **Bare compare link only** |
| `v1.3.3` | Shamata v1.3.3 | 2026-12-19T13:10:41Z | 4 (`105.0 MB` / `108 KB` / `132.7 MB` / `359 B`) | **OK** (`1.3.3`, exact size & 88-char SHA-512) | 9 | **Curated & Accurate** (Highlights, `Shamata NNUE 0.2.0` + `gen11_c768.nnue`, Download table, SmartScreen note) |
| `v1.3.2` | Shamata v1.3.2 | 2026-12-19T11:42:55Z | 4 (`104.9 MB` / `108 KB` / `132.7 MB` / `359 B`) | **OK** (`1.3.2`, exact size & 88-char SHA-512) | 8 | **Bare compare link only** (first release bundling `0.2.0` + `gen11_c768.nnue`) |
| `v1.3.1` | Shamata v1.3.1 | 2026-12-19T10:50:32Z | 4 (`104.9 MB` / `108 KB` / `132.6 MB` / `359 B`) | **OK** (`1.3.1`, exact size & 88-char SHA-512) | 10 | **Bare compare link only** |
| `v1.3.0` | Shamata v1.3.0 | 2026-12-19T09:52:45Z | 4 (`104.9 MB` / `108 KB` / `132.6 MB` / `359 B`) | **OK** (`1.3.0`, exact size & 88-char SHA-512) | 9 | **Bare compare link only** |
| `v1.2.5` | Shamata v1.2.5 | 2026-12-19T09:32:39Z | 4 (`104.9 MB` / `109 KB` / `132.6 MB` / `359 B`) | **OK** (`1.2.5`, exact size & 88-char SHA-512) | 9 | **Bare compare link only** |
| `v1.2.4` | Shamata v1.2.4 | 2026-12-19T08:16:26Z | 4 (`104.9 MB` / `108 KB` / `132.6 MB` / `359 B`) | **OK** (`1.2.4`, exact size & 88-char SHA-512) | 9 | **Bare compare link only** |
| `v1.2.3` | Shamata v1.2.3 | 2026-12-19T08:06:17Z | 4 (`104.9 MB` / `109 KB` / `132.6 MB` / `359 B`) | **OK** (`1.2.3`, exact size & 88-char SHA-512) | 9 | **Bare compare link only** |
| `v1.2.2` | Shamata v1.2.2 | 2026-12-19T02:04:41Z | 4 (`104.5 MB` / `108 KB` / `132.2 MB` / `359 B`) | **OK** (`1.2.2`, exact size & 88-char SHA-512) | 9 | **Bare compare link only** |
| `v1.2.1` | Shamata v1.2.1 | 2026-12-19T01:37:34Z | 4 (`104.5 MB` / `108 KB` / `132.2 MB` / `359 B`) | **OK** (`1.2.1`, exact size & 88-char SHA-512) | 9 | **Bare compare link only** |
| `v1.2.0` | Shamata v1.2.0 | 2026-12-19T01:01:07Z | 4 (`104.5 MB` / `108 KB` / `132.2 MB` / `359 B`) | **OK** (`1.2.0`, exact size & 88-char SHA-512) | 9 | **Bare compare link only** |
| `v1.1.14` | Shamata v1.1.14 | 2026-12-17T17:07:09Z | 1 (`ZIP` only, `131,180,789 B`) | N/A (pre-NSIS era) | 7 | Bare compare link only |
| `v1.1.13` | Shamata v1.1.13 | 2026-12-16T19:06:31Z | 1 (`ZIP` only, `131,179,414 B`) | N/A | 6 | Bare compare link only |
| `v1.1.12` | Shamata v1.1.12 | 2026-12-15T03:11:44Z | 1 (`ZIP` only, `131,169,854 B`) | N/A | 7 | Bare compare link only |
| `v1.1.11` | Shamata v1.1.11 | 2026-12-15T01:55:59Z | 1 (`ZIP` only, `131,249,617 B`) | N/A | 3 | Bare compare link only |
| `v1.1.10` | Shamata v1.1.10 | 2026-12-15T01:41:58Z | 1 (`ZIP` only, `131,249,481 B`) | N/A | 3 | Bare compare link only |
| `v1.1.9` | Shamata v1.1.9 | 2026-12-13T13:54:01Z | 1 (`ZIP` only, `130,227,264 B`) | N/A | 10 | Bare compare link only |
| `v1.1.8` | Shamata v1.1.8 | 2026-12-13T12:15:21Z | 1 (`ZIP` only, `130,144,774 B`) | N/A | 3 | Bare compare link only |
| `v1.1.7` | Shamata v1.1.7 | 2026-12-13T11:50:57Z | 1 (`ZIP` only, `130,144,400 B`) | N/A | 3 | Bare compare link only |
| `v1.1.6` | Shamata v1.1.6 | 2026-12-13T05:57:35Z | 1 (`ZIP` only, `130,143,737 B`) | N/A | 3 | Bare compare link only |
| `v1.1.5` | Shamata v1.1.5 | 2026-12-13T05:42:11Z | 1 (`ZIP` only, `130,143,006 B`) | N/A | 3 | Bare compare link only |
| `v1.1.4` | Shamata v1.1.4 | 2026-12-12T16:18:09Z | 1 (`ZIP` only, `130,142,129 B`) | N/A | 10 | **Empty body** (`0` chars) |
| `v1.1.3` | Shamata v1.1.3 | 2026-12-12T15:24:55Z | 1 (`ZIP` only, `130,141,701 B`) | N/A | 4 | Bare compare link only |
| `v1.1.1` | Shamata v1.1.1 | 2026-12-12T14:19:45Z | 1 (`ZIP` only, `130,215,953 B`) | N/A | 3 | Bare compare link only |
| `v1.1.0` | Shamata v1.1.0 | 2026-12-12T13:55:21Z | 1 (`ZIP` only, `130,216,101 B`) | N/A | 3 | Bare compare link only |
| `v1.0.0` | Shamata v1.0.0 | 2026-12-10T22:57:33Z | 1 (`ZIP` only, `129,498,158 B`) | N/A | 3 | **Duplicated compare link 3×** |

### 3.3 Exact `latest.yml` Verification (`v1.5.0` & `v1.4.0` Sample + All `v1.2.0`–`v1.5.0`)
- **`v1.5.0` `latest.yml`:**
  - `version: 1.5.0` (matches tag `v1.5.0`)
  - `files[0].url`: `Shamata-Setup-1.5.0-win-x64.exe` (matches `/-setup-.*win-x64\.exe$/i` in `electron/updater.ts:450`)
  - `files[0].size`: `103999161` (exact byte match to attached GitHub asset `Shamata-Setup-1.5.0-win-x64.exe`)
  - `files[0].sha512`: `HSvSfhEEJ6zh2mPHGVyhDElZVIYpQr6AWGs7D/DwK52c0Vuxtr65bYbZ7iRwEjAIGN3aC+d9abFeHLR167RkRQ==` (`88` chars base64; matches top-level `sha512` for `parseLatestYmlSha512`)
- **All `v1.2.0`–`v1.5.0`:** 12/12 pass `version === tag`, `files[0].url === path === exe.name`, `files[0].size === exe.size`, `sha512.length === 88`, and `Shamata-<ver>-win-x64.zip` regex `/-win-x64\.zip$/`.

### 3.4 Open Dependabot PRs & Workflow Hygiene (`Inectha/Shamata-GUI`)
- **8 Open Dependabot PRs:**
  - `#8`: `electron` `36.9.5` → `45.7.0` *(high risk — requires `dist:win` + `test:e2e:unpacked` before merge)*
  - `#7`: `dockview-core` `4.13.1` → `8.11.1` *(major breaking bump — requires Dockview layout & light-theme CSS verification)*
  - `#6`: `@types/node` `22.20.7` → `26.6.12` *(major)*
  - `#5`: `lucide-react` `0.544.0` → `1.93.0` *(major icon API bump)*
  - `#4`: `@types/react` `19.3.3` → `19.3.4` *(safe minor/patch)*
  - `#3`: `actions/upload-artifact` `4` → `7`
  - `#2`: `softprops/action-gh-release` `2` → `3`
  - `#1`: `actions/setup-node` `4` → `7`
- **Recent CI Status:** Latest `main` push (`acb8398`, `2026-12-19T16:04:26Z`) passed `CI — Build, Test & Audit` (earlier `0xC000001D` runner failure was fixed by rebuilding `shamata.exe` with `x86-64-v2`).
- **Template Drift:** On remote `main` before M6, `.github/ISSUE_TEMPLATE/bug_report.yml` line 10 showed `placeholder: "e.g. 1.4.0 (NSIS Setup or Portable ZIP)"` and `.github/workflows/release.yml` lines 10–12 defaulted `workflow_dispatch.tag` to `'v1.4.0'` (both were subsequently updated locally to `v1.5.0` / `Inectha/Shamata-GUI` in M6, awaiting push); `.github/workflows/release.yml` still sets `generate_release_notes: true` (producing bare compare-only bodies when releases contain direct commits instead of PRs).

---

## 4. `Inectha/Shamata-NNUE` — Releases, Tags & Engine Parity Audit

### 4.1 All 3 Releases & 3 Tags on `Inectha/Shamata-NNUE`

| Tag | Title | Draft / Pre | Published (UTC) | Assets | SHA256SUMS & Body Audit |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `v0.1.0` | Shamata NNUE v0.1.0 | `false` / `false` | 2026-12-19T02:22:37Z | `Shamata-NNUE-0.1.0-Windows-x64-avx2.zip` (`3,272,804 B`), `Shamata-NNUE-0.1.0-Windows-x64.zip` (`3,258,414 B`), `Shamata-NNUE-0.1.0-Linux-x64.tar.gz` (`1,764,062 B`), `SHA256SUMS.txt` (`309 B`) | **Clean & curated** (`gen9_p26.nnue`, SPRT table, bench `2,910,193` nodes, quality gates). All 3 packages listed in `SHA256SUMS.txt`. |
| `v0.1.0-rc.2` | Shamata NNUE v0.1.0-rc.2 | `false` / `true` | 2026-12-19T02:00:30Z | Same 3 binaries + `SHA256SUMS.txt` (`324 B`) | Auto-generated body with duplicated `**Full Changelog**` line. |
| `v0.1.0-rc.1` | Shamata NNUE v0.1.0-rc.1 | `false` / `true` | 2026-12-18T23:51:07Z | Same 3 binaries + `SHA256SUMS.txt` (`324 B`) | Auto-generated body with duplicated `**Full Changelog**` line. |

### 4.2 Bundled Binary vs. `..\Shamata-NNUE` vs. Remote `Inectha/Shamata-NNUE`
- **Bundled in `Inectha/Shamata-GUI` (`resources/engines/`):**
  - `shamata.exe`: `2,450,432 B`, SHA-256 `5f7d53ec9fb84cb1b5e7c4de7df4318212aa31ce5a1b073395d3cd88aa171996`, UCI `id name Shamata NNUE 0.2.0`
  - `nets/gen11_c768.nnue`: `789,570 B`, SHA-256 `d5f6abfeb8510305936b1bc918e2662b6601125cf32ca65071d9b989535969f3`
- **Local `..\Shamata-NNUE` workspace:**
  - `Cargo.toml`: `version = "0.2.0"`
  - `src/nnue/network.rs`: embeds `../../nets/gen11_c768.nnue`
  - `Docs/BENCHMARKS.md` & `Docs/SPRT_LOG.md`: fully updated for `0.2.0` GA (`2,418,143` nodes, `2,100,906` NPS, `+95.3 ± 29.1 Elo` vs `0.1.0`, `+100.0 ± 45.1 Elo` vs `0.20.0` HCE, `69/69` tests).
- **Remote `github.com/Inectha/Shamata-NNUE` (`main` @ `bc0a14f`):**
  - `Cargo.toml`: **`version = "0.1.0"`**
  - `nets/`: only `bootstrap.nnue` and `gen9_p26.nnue` (`gen11_c768.nnue` is **not** pushed!)
  - Releases/Tags: latest is **`v0.1.0`**.
- **Risk (`AGENTS.md` §6 Anti-Downgrade Guard):** Do **not** run `.github/workflows/sync-engine.yml` until `..\Shamata-NNUE` `0.2.0` is committed, pushed, and tagged (`v0.2.0`) on `Inectha/Shamata-NNUE`!
- **Dispatch Workflow Failure:** Run `50431000049` (`Notify Shamata App on Release` for `v0.1.0`) failed — verify secret `SHAMATA_APP_DISPATCH_TOKEN` and update `repos/Inectha/Shamata/dispatches` in `notify-shamata-app.yml` to `repos/Inectha/Shamata-GUI/dispatches`.
- **Open Dependabot PRs on `Inectha/Shamata-NNUE` (`#1`–`#7`):** Includes `ureq 2.12.1 -> 3.6.0` (breaking API), `toml 0.8.23 -> 1.2.3` (major), `native-tls 0.2.14 -> 0.2.18` (note `Cargo.toml` intentionally pins `=0.2.14` for `windows-gnu` compatibility, and PR `#6` already failed CI!), plus Actions bumps (`checkout@v7`, `upload-artifact@v7`, `download-artifact@v8`, `action-gh-release@v3`).

### 4.3 `Inectha/Shamata-NNUE` GitHub Page & Documentation Discrepancies
1. **`..\Shamata-NNUE\README.md` Line 46 Trademark Violation:** Lists `(**En Croissant**, **Shredder**, **Arena**, ...)` — **`Shredder` must be removed** to match the Unified Team Trademark Compliance Guard.
2. **`..\Shamata-NNUE\README.md` Stale `0.1.0` / `gen9_p26.nnue` Content:**
   - Line 48 & 174 & 212 still refer to `gen9_p26.nnue` (`shamata-gen9-p26`) instead of **`gen11_c768.nnue`** (`20.28M` pure RL, `+95.3 Elo` vs `0.1.0`, `-16.9%` bench nodes).
   - Benchmark & SPRT tables end at `0.1.0` (missing the `0.2.0` GA rows and `SHNN` v2 runtime readiness note).
   - Line 190 links to `Inectha/Shamata` instead of `Inectha/Shamata-GUI` (and there is no showcase link/screenshot showing the engine running inside Shamata Chess Studio!).
3. **`..\Shamata-NNUE\CHANGELOG.md`:** Missing `## [0.2.0]` section.
4. **`..\Shamata-NNUE\CONTRIBUTING.md` (line 18) & `SECURITY.md` (line 7):** Say only `nets/bootstrap.nnue` is tracked and only `0.1.x` is supported.
5. **Missing `CODE_OF_CONDUCT.md`:** Causes `85%` community health score on GitHub.

---

## 5. Ready-to-Apply Recommendations & Drafts (Awaiting User Approval)

> **Important:** None of the commands or edits below have been executed. Apply only after explicit user approval.

### 5.1 Repo Metadata Alignment (`gh repo edit` Drafts)

```powershell
# 1. Inectha/Shamata-GUI — align homepage with canonical Shamata-GUI slug & refresh description
gh repo edit Inectha/Shamata-GUI `
  --homepage "https://github.com/Inectha/Shamata-GUI/releases/latest" `
  --description "Free, open-source Windows chess studio with bundled Shamata-NNUE 0.2.0, multi-engine UCI analysis, adaptive Elo sparring & Blunder Coach, Engine Match Studio (SPRT), Lichess Bot Studio, Horizon Minimax, SHDB v3 database, SM-2 repertoire trainer & vector-SVG PDF dossiers."

# 2. Inectha/Shamata-NNUE — add homepage link & refresh description
gh repo edit Inectha/Shamata-NNUE `
  --homepage "https://github.com/Inectha/Shamata-GUI" `
  --description "Original UCI Chess Engine in Rust - Fast NNUE (SHNN v1/v2 AVX2, gen11_c768), Practical HumanGM Mode, SHAMATA_JSON 2.0 Broadcast Telemetry & Native Lichess Bot."
```

*(Also consider enabling GitHub Discussions on `Inectha/Shamata-GUI` if desired for community feedback/Q&A, or updating `.github/ISSUE_TEMPLATE/config.yml` and `electron/updater.ts` to use `Inectha/Shamata-GUI` consistently if `Shamata-GUI` is the permanent repo name.)*

### 5.2 Drafted Release Notes for `Inectha/Shamata-GUI` (`v1.5.0` & `v1.4.0`)

These follow `shamata-community-comms` guidelines (concise, natural maker voice, zero AI hype, accurate bundled engine/net, clear Installer vs. Portable table, SmartScreen note).

#### Draft `gh release edit v1.5.0` Body
```markdown
**Shamata v1.5.0** focuses on PGN round-trip fidelity, opening repertoire depth, built-in 3-4-5 Syzygy tablebases, and Engine Match SPRT testing.

### Highlights
- **100% PGN Round-Trip Fidelity:** Preserves pre-move `startingComments`, bidirectional `[%cal]` / `[%csl]` colored arrows and square highlights (`G`/`R`/`Y`/`B`), and deep opening-book classification without stripping prose brackets.
- **Built-in Syzygy 3-4-5 Tablebases:** New guided tab in the Download Hub (`3-4` fast or full `3-4-5` 290-file WDL+DTZ) with disk-space validation, streaming downloads, and 1-click `SyzygyPath` engine linking.
- **Repertoire Studio & Transposition SRS:** Backend-filtered `minElo` / `minYear` Novelty Scanner, 1-click `+ Add` deviation insertion synced to the board, corruption-safe state writes, and side-aware transposition SRS (`tx::side::epd`).
- **Engine Match SPRT & Studio Polish:** Pentanomial SPRT early stopping with a live LLR progress bar, Gauntlet/Round-Robin tournaments, `CUSTOM_LAYOUT` auto-restore, non-blocking board lock indicator, expanded `Ctrl+K` Command Palette, and the minimalist GUI crown icon.

### Bundled Engine
- **Engine:** `Shamata NNUE 0.2.0` ([Inectha/Shamata-NNUE](https://github.com/Inectha/Shamata-NNUE))
- **NNUE Network:** `gen11_c768.nnue` (loaded automatically)

### Which Download Should I Choose?
| File | Best for |
| :--- | :--- |
| `Shamata-Setup-1.5.0-win-x64.exe` | **Recommended.** Installs Shamata with Windows `.pgn` file association, Start Menu/Desktop shortcuts, and SHA-512 verified in-app updates. |
| `Shamata-1.5.0-win-x64.zip` | **Portable.** Extract to any writable folder and run `Shamata.exe` directly without installation. |

> **Windows SmartScreen note:** Because these open-source builds are not code-signed yet, Windows may show a SmartScreen prompt on first launch. Click **More info → Run anyway** (you can verify the `.exe` SHA-512 in `latest.yml`).

**Full Changelog**: https://github.com/Inectha/Shamata-GUI/compare/v1.4.0...v1.5.0
```

#### Draft `gh release edit v1.4.0` Body
```markdown
**Shamata v1.4.0** reduces entry bundle size by 38.5% via lazy loading, adds SHA-512 update verification, and upgrades Elo sparring, Engine Match analytics, and Lichess Bot tooling.

### Highlights
- **Performance & Security:** Lazy-loaded modals and manual Vite chunks (`-38.5%` entry JS), SHA-512 verification against `latest.yml` in the Windows updater, and `SECURITY.md` / `CONTRIBUTING.md` / `CODE_OF_CONDUCT.md`.
- **Adaptive Elo & Blunder Coach:** FIDE post-game Elo estimation, inline SVG Rating Dossier, adaptive opponent strength (`-75 / 0 / +75`), and instant Blunder Coach takebacks in training games.
- **Engine Match & Lichess Bot Studio:** Hardware-aware Auto-Tune, live `ΔElo ± error` & `LOS %` meters, direct Bot-Engine & Elo selector, and automated online `Auto-Match`.
- **EvalGraph, Multi-Theme Contrast & Chess Domain:** Reference ticks (`+3 / 0 / -3`), Light-theme WDL/tooltip contrast fixes, preserved positional NAGs (`$10..$19`), and Concept A v2 crown branding.

### Bundled Engine
- **Engine:** `Shamata NNUE 0.2.0` ([Inectha/Shamata-NNUE](https://github.com/Inectha/Shamata-NNUE))
- **NNUE Network:** `gen11_c768.nnue` (loaded automatically)

**Full Changelog**: https://github.com/Inectha/Shamata-GUI/compare/v1.3.3...v1.4.0
```

*(Recommended follow-up for `.github/workflows/release.yml`: replace bare `generate_release_notes: true` with a curated template or `CHANGELOG.md` extractor so future tags automatically get clean release notes.)*

### 5.3 Drafted Updates for `..\Shamata-NNUE` (User Approval Required)

Since `..\Shamata-NNUE` sits outside the primary `Shamata` workspace, review and apply these changes in `..\Shamata-NNUE` before pushing & tagging `v0.2.0`:

#### A. Unified Diff for `..\Shamata-NNUE\README.md`
```diff
@@ -13,7 +13,7 @@
   <a href="https://github.com/Inectha/Shamata-NNUE/releases"><img src="https://img.shields.io/github/v/release/Inectha/Shamata-NNUE?include_prereleases&label=Release" alt="Latest Release" /></a>
   <a href="https://github.com/Inectha/Shamata-NNUE/releases"><img src="https://img.shields.io/github/downloads/Inectha/Shamata-NNUE/total?label=Downloads" alt="Total Downloads" /></a>
   <img src="https://img.shields.io/badge/Rust-2021%20Edition-orange?logo=rust" alt="Rust 2021" />
-  <img src="https://img.shields.io/badge/NNUE-SHNN%20v1%20AVX2-00b4d8" alt="NNUE SHNN v1 AVX2" />
+  <img src="https://img.shields.io/badge/NNUE-gen11__c768%20%7C%20SHNN%20v1%2Fv2-00b4d8" alt="NNUE gen11_c768 SHNN v1/v2" />
   <img src="https://img.shields.io/badge/Protocol-UCI-4a4e69" alt="UCI Protocol" />
   <a href="LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0-blue.svg" alt="License: GPL-3.0" /></a>
 </p>
@@ -43,9 +43,9 @@
 ### Installing in a Chess GUI
 
 1. Download and extract the archive matching your OS/CPU.
-2. Open your UCI chess GUI (**En Croissant**, **Shredder**, **Arena**, **Lucas Chess**, **ChessBase**, **Cute Chess**, or **Shamata GUI**).
+2. Open your UCI chess GUI (**[Shamata Chess Studio](https://github.com/Inectha/Shamata-GUI)**, **En Croissant**, **Arena**, **Lucas Chess**, **ChessBase**, or **Cute Chess**).
 3. Add **`shamata.exe`** (or `./shamata` on Linux) as a UCI engine.
-4. By default `EvalFile = <embedded>` uses the compile-time embedded **`gen9_p26.nnue`** (`shamata-gen9-p26`) network, so the engine plays at full tournament strength immediately out of the box with no external files required. Point `EvalFile` to any compatible `SHNN` v1 `.nnue` network to experiment with alternate nets.
+4. By default `EvalFile = <embedded>` uses the compile-time embedded **`gen11_c768.nnue`** (`20.28M` RL dataset, `SHNN` v1) network, so the engine plays at full strength immediately out of the box with no external files required. Point `EvalFile` to any compatible `SHNN` v1/v2 `.nnue` network to experiment with alternate nets.
 5. *(Optional)* Enable `OwnBook = true` with `BookFile` pointing to a Polyglot `.bin` book, and point `SyzygyPath` to your 3/4/5-piece `.rtbw`/`.rtbz` tablebase directory.
 
 ---
@@ -83,6 +83,9 @@
 | `0.1.0-fase4` (`HumanGM` vs `Objective`) | `Objective` (`gen9_p26`) | `5+0.05` | 400 | `-1.7 ± 23.8` | — | **HumanGM parity** (`4` vs `6` `≥200 cp` blunders) |
 | `0.1.0-rc.1-f5b` (`Shamata-4T`) | `Shamata-1T` (`gen9_p26`) | `3+0.03` | 40 | **`+202.6 ± 108.5`** | `LOS 100.0%` | **Lazy SMP scaling** (`76.25%`, `Hash=64`) |
 | **`0.1.0` (`<embedded>` standalone)** | **`shamata-0.20.0.exe` (HCE)** | **`2+0.02`** | **100** | **`+52.5 ± 53.7`** | **`LOS 97.5%`** | **Standalone GA verified** (no `EvalFile`) |
+| **`0.2.0` (`<embedded>` `gen11_c768`)** | **`0.1.0` (`gen9_p26`)** | **`2+0.02`** | **400** | **`+95.3 ± 29.1`** | **`LOS 100.0%`** | **`0.2.0` Gate 1 Pass (`63.38%`)** |
+| **`0.2.0` (`<embedded>` `gen11_c768`)** | **`shamata-0.20.0.exe` (HCE)** | **`2+0.02`** | **200** | **`+100.0 ± 45.1`** | **`LOS 100.0%`** | **`0.2.0` Gate 2 Pass (`64.00%`)** |
+| **`0.2.0-4T` (`<embedded>` `gen11_c768`)** | **`0.2.0-1T`** | **`3+0.03`** | **40** | **`+214.9 ± 87.2`** | **`LOS 100.0%`** | **Lazy SMP `77.50%` (`Hash=64`)** |
 
 ### Canonical 32-FEN Benchmark (`bench 9 1`, Release Build)
 
@@ -95,6 +98,7 @@
 | `0.1.0-d1-gen9` | `gen9_p26.nnue` (AVX2) | `3,165,408` | `1,470` | `2,153,338` | `ARCH_ID = 1` + D1 search tuning |
 | `0.1.0-fase4` | `gen9_p26.nnue` (AVX2) | `2,910,193` | `1,383` | `2,104,261` | `corr16k` + `lmr1024` + NNUE WDL |
 | **`0.1.0` (GA)** | **`<embedded>` `gen9_p26.nnue` (AVX2)** | **`2,910,193`** | **`1,320`** | **`2,204,691`** | **Standalone release binary (`release/shamata-0.1.0.exe`)** |
+| **`0.2.0` (GA)** | **`<embedded>` `gen11_c768.nnue` (AVX2)** | **`2,418,143`** | **`1,151`** | **`2,100,906`** | **`-16.9%` nodes vs `0.1.0`, `69/69` tests** |
@@ -171,7 +175,7 @@
 powershell -ExecutionPolicy Bypass -File .\tools\dev.ps1 -Action audit
 
 # Run a fastchess SPRT test (requires fastchess & openings book)
-powershell -ExecutionPolicy Bypass -File .\tools\dev.ps1 -Action sprt -Concurrency 4 -EvalFile nets\gen9_p26.nnue
+powershell -ExecutionPolicy Bypass -File .\tools\dev.ps1 -Action sprt -Concurrency 4 -EvalFile nets\gen11_c768.nnue
 ```
@@ -187,7 +191,7 @@
     - **`v0.1.0-rc.1`**, **`v0.2.0-beta.1`**, **`v0.2.0-alpha.1`** → published as a **GitHub Pre-release (Release Candidate)**
     - **`v0.1.0`**, **`v0.2.0`** → published as a **Latest Stable GitHub Release**
   - Builds **Windows x64 portable**, **Windows x64 AVX2/v3**, **Linux x64**, generates **`SHA256SUMS.txt`**, and writes automatic release notes.
-- **Shamata App Auto-Sync ([`.github/workflows/notify-shamata-app.yml`](.github/workflows/notify-shamata-app.yml)):** Dispatches `repository_dispatch` (`engine-updated`) to [`Inectha/Shamata`](https://github.com/Inectha/Shamata) on every `v*` tag push (requires `SHAMATA_APP_DISPATCH_TOKEN` secret with `repo` scope).
+- **Shamata App Auto-Sync ([`.github/workflows/notify-shamata-app.yml`](.github/workflows/notify-shamata-app.yml)):** Dispatches `repository_dispatch` (`engine-updated`) to [`Inectha/Shamata-GUI`](https://github.com/Inectha/Shamata-GUI) on every `v*` tag push (requires `SHAMATA_APP_DISPATCH_TOKEN` secret with `repo` scope).
@@ -209,7 +213,8 @@
 Shamata-NNUE/
 ├── assets/                 # Logo emblem & Windows application icon (.ico)
 ├── nets/
-│   ├── gen9_p26.nnue       # Compile-time embedded default network (SHNN v1)
+│   ├── gen11_c768.nnue     # Compile-time embedded default network (SHNN v1, 20.28M RL)
+│   ├── gen9_p26.nnue       # Previous 0.1.0 reference network
 │   └── bootstrap.nnue      # Deterministic reference bootstrap network
```

#### B. Additional `..\Shamata-NNUE` Items to Sync Before Pushing `v0.2.0`
1. Add `## [0.2.0] — 2026-12-19` to `..\Shamata-NNUE\CHANGELOG.md` (covering `gen11_c768.nnue` `+95.3 Elo` vs `0.1.0`, `SHNN` v2 runtime readiness, `69/69` tests).
2. Update `..\Shamata-NNUE\.github\workflows\notify-shamata-app.yml` line 44 (`repos/Inectha/Shamata/dispatches` → `repos/Inectha/Shamata-GUI/dispatches`) and verify the `SHAMATA_APP_DISPATCH_TOKEN` repository secret.
3. Update `..\Shamata-NNUE\CONTRIBUTING.md` line 18 (note `gen11_c768.nnue` is tracked for `<embedded>` builds) and `..\Shamata-NNUE\SECURITY.md` (`0.2.x` supported), and copy `CODE_OF_CONDUCT.md` so community health reaches `100%`.
4. Commit, push `main`, and tag `v0.2.0` on `Inectha/Shamata-NNUE` so `Inectha/Shamata-GUI` `sync-engine.yml` stays safe against downgrades.

#### C. Draft `v0.2.0` Release Notes for `Inectha/Shamata-NNUE` (once `v0.2.0` is tagged)
```markdown
**Shamata NNUE `v0.2.0`** upgrades the embedded neural network to **`gen11_c768.nnue`** (trained on 20.28M pure self-play RL positions) and adds full **`SHNN` v2** runtime readiness (`HalfKAv2-hm`, `HL=768`, `8` output buckets, Finny-tables).

### Highlights
- **Stronger Embedded Net (`gen11_c768.nnue`):** `+95.3 ± 29.1 Elo` over `v0.1.0` (`gen9_p26.nnue`, `400` games @ `2+0.02`, `LOS 100.0%`) and `+100.0 ± 45.1 Elo` over classical `shamata-0.20.0.exe` (`200` games, `LOS 100.0%`).
- **Search Efficiency:** Canonical 32-FEN `bench 9 1` drops `-16.9%` in nodes (`2,910,193` → `2,418,143` nodes at `2.10M` NPS).
- **SHNN v2 Runtime Infrastructure:** Added `HalfKAv2-hm` (`12` mirrored king buckets, `HL=768`, `8` output buckets) inference & Finny-tables ready for `50M+` training runs in `0.3.0`.
- **Used in Shamata Chess Studio:** Bundled out of the box in [Inectha/Shamata-GUI](https://github.com/Inectha/Shamata-GUI) (`v1.3.2`–`v1.5.0`).

### Verified Strength & Benchmarks
| Test | Result |
| :--- | :--- |
| **Canonical `bench 9 1` (`<embedded>` `gen11_c768`, AVX2)** | **`2,418,143` nodes** in `1,151 ms` (**`2,100,906 nps`**) |
| **`0.2.0` vs `0.1.0` (`400g` @ `2+0.02`)** | **`+95.3 ± 29.1 Elo`** (`63.38%`, `LOS 100.0%`) |
| **`0.2.0` vs `shamata-0.20.0.exe` (`200g` @ `2+0.02`)** | **`+100.0 ± 45.1 Elo`** (`64.00%`, `LOS 100.0%`) |
| **Lazy SMP `4T vs 1T` (`40g` @ `3+0.03`, `Hash=64`)** | **`+214.9 ± 87.2 Elo`** (`77.50%`, `LOS 100.0%`) |

### Downloads
| Asset | Target | Notes |
| :--- | :--- | :--- |
| **`Shamata-NNUE-0.2.0-Windows-x64-avx2.zip`** | `x86-64-v3` (AVX2/BMI2) | Recommended for modern Windows PCs |
| **`Shamata-NNUE-0.2.0-Windows-x64.zip`** | `x86-64` (portable) | Older Windows CPUs without AVX2 |
| **`Shamata-NNUE-0.2.0-Linux-x64.tar.gz`** | Linux x64 | GUIs, servers, `fastchess` / `cutechess` |
| **`SHA256SUMS.txt`** | All packages | SHA-256 verification checksums |
```
