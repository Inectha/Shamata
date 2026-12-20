# Shamata v1.5.1 — Critical Team Grill Session Minutes

**Session Date:** 2026-12-20  
**Moderator:** `shamata-app-pm` (with `shamata-design-lead` & `shamata-pm` cross-repo co-lead)  
**Scope:** Post-M1–M5 implementation review (`v1.5.0` → `v1.5.1` local candidate), GitHub Releases/Metadata audit (`Inectha/Shamata-GUI` & `Inectha/Shamata-NNUE`), and `v1.5.2` / `v2.0` prioritization (`AGENTS.md` §5 & §7).  
**Evidence Reviewed:**
- M1 (`package.json`, `electron/updater.ts`, `index.html`, `updaterRelaunch.test.ts`)
- M2 (`src/App.tsx` 8,179 → 5,968 lines; `useEngineOrchestrator`, `useRepertoireWorkflow`, `usePgnFileLifecycle`)
- M3 (`src/core/lichessBotConfig.ts`, `src/components/LichessBotPanel.tsx`, `04-lichess-bot.spec.ts`)
- M4A/M4B (`test-results/visual-audit/contrast-audit.json`, `09-visual-themes-and-contrast.spec.ts`, `03-horizon-and-match.spec.ts`, `src/lightTheme.css`, `DESIGN_PLAYBOOK.md` §9–10)
- M5 (`docs/GITHUB_AUDIT_REPORT.md` — 27 releases / 28 tags on `Inectha/Shamata-GUI`, 3 releases on `Inectha/Shamata-NNUE`)
- Local verification (`npm test` 151-test suite, `pm_status.ps1`, `unified_audit.ps1`, `docs/screenshots/*.png`)

---

## 1. Executive Grill Verdict

| Dimension | Status | Critical Summary |
| :--- | :---: | :--- |
| **`v1.5.1` Roadmap Deliverables (R1.1–R1.6)** | **GREEN** | All 6 `v1.5.1` items implemented locally: English NSIS/updater default, Warm Parchment crown seal decision (`REJECT` dual raster, keep universal espresso+gold emblem + vector topbar crown), `App.tsx` extracted to 3 domain hooks (`-2,211` lines), 8-theme × EN/NL + `data-custom-accent` visual contrast suite (`0` violations), `LichessBotPanel` JSON export/import with sanitization, and `03-horizon-and-match` `L1 → L2`. |
| **Cross-Repo Engine & GitHub Alignment (R2)** | **ACTION NEEDED** | **CRITICAL:** Remote `Inectha/Shamata-NNUE` (`main` @ `bc0a14f`) is still at **`v0.1.0` (`gen9_p26.nnue`)**, whereas `Inectha/Shamata-GUI` already bundles local `Shamata NNUE 0.2.0` (`gen11_c768.nnue`). Triggering `sync-engine.yml` before pushing/tagging `v0.2.0` in `..\Shamata-NNUE` would downgrade the GUI engine. Also `..\Shamata-NNUE\README.md:46` still contains a protected third-party trademark (`Shredder`). |
| **Code & CI Hygiene** | **WARN** | `src/App.tsx` dropped from 8,179 → 5,968 lines, which is healthy progress, yet 5,968 lines remains a single-file bottleneck ahead of `v2.0`. Additionally, `src/core/__tests__/shamata.test.ts:1779` still contains `"Shredder"` in a test title (missed by `.github/workflows/ci.yml` because `src\**\*.ts` only descends one folder level in PowerShell!). |
| **Visual & `1280×720` Ergonomics** | **WARN** | All 8 themes + `WelcomeModal` now pass `>= 4.5:1` primary and `>= 3.60:1` UI contrast (`0` WCAG failures). However, screenshot inspection at `1280×720` revealed a tight board-footer overlap (`"Starting Position / Study"` colliding slightly with `<` navigation icon when the board column is narrow) and 6 `/bug-hunter` domains remain at `L2` instead of `L3`. |

---

## 2. Specialist-by-Specialist Grill Findings (All 15 GUI + 4 NNUE Cross-Repo Leads)

### 2.1 PM, Release & GitHub Governance
1. **`shamata-app-pm` (GUI Release Owner):**
   - **What holds up:** `pm_status.ps1` catches version/badge/changelog drift, stale `release/` artifacts, missing `.nnue` nets, `ShowWindow=0` updater regressions, and stale engine/net references cleanly.
   - **Critical gap:** `unified_audit.ps1` cannot execute `..\Shamata-NNUE\.agents\skills\project-manager\scripts\pm_status.ps1` inside a workspace-scoped sandbox (`Access is denied` on sibling directory), and `release/` artifacts stay pinned to `1.5.0` until an explicit release bump + `npm run dist:win` is approved.
   - **Demand:** Keep `package.json` at `1.5.0` during local `v1.5.1` staging (documenting `v1.5.1` under `[Unreleased — v1.5.1]` in `CHANGELOG.md`) until the user approves the `v1.5.1` tag/release bump, and enforce the `Inectha/Shamata-NNUE` `v0.2.0` push/tag prerequisite before any `sync-engine.yml` run.

2. **`shamata-github-lead` (GitHub & CI/CD):**
   - **What holds up:** All 12 NSIS+ZIP releases (`v1.2.0`–`v1.5.0`) satisfy the 4-asset contract (`Setup.exe`, `.blockmap`, `.zip`, `latest.yml`) with exact byte sizes and 88-char SHA-512 hashes matching `electron/updater.ts`.
   - **Critical gaps found:**
     1. **CI Trademark Guard Glob Blind Spot:** `.github/workflows/ci.yml` and `.github/workflows/release.yml` use `Select-String -Path "src\**\*.ts"`, which in PowerShell skips nested directories like `src\core\__tests__\*.ts` — letting `"berekent Shredder Spelers-Elo"` survive at `src/core/__tests__/shamata.test.ts:1779`! Switch CI/Release guards to `Get-ChildItem src,electron -Include *.ts,*.tsx -Recurse` and scrub line 1779.
     2. **Repo Rename Drift (`Inectha/Shamata` → `Inectha/Shamata-GUI`):** `electron/updater.ts`, GitHub repo `homepage`, and `..\Shamata-NNUE\.github\workflows\notify-shamata-app.yml` still target `Inectha/Shamata`. (`ISSUE_TEMPLATE/config.yml`, `README.md`, and `ISSUE_TEMPLATE/bug_report.yml` updated in M6.)
     3. **25/27 Bare Release Bodies & Orphan Tag `v1.1.2`:** `release.yml` uses `generate_release_notes: true`, which produces a bare compare link for direct-commit releases (`v1.4.0`, `v1.5.0`). Replace with an automated `CHANGELOG.md` section extractor or structured release template.
     4. **8 Open Dependabot PRs (`#1`–`#8`):** High-risk major bumps (`electron 36 → 45`, `dockview-core 4 → 8`, `lucide-react 0.5 → 1.9`) must be batched and verified with `dist:win` + `test:e2e:unpacked` rather than auto-merged.

3. **`shamata-community-comms` (Communications & Showcase):**
   - **What holds up:** `README.md` and `USER_GUIDE.md` now match the English-first policy (`AGENTS.md` §7), and all 10 `docs/screenshots/*.png` showcase images are freshly captured at `1400×900` with zero Bug Hunter HUD overlays or stale `1.4.0` links.
   - **Critical gap:** Previous `docs/screenshots/v150-04-syzygy-download-hub.png` actually depicted Broadcast Analysis instead of the Syzygy Download Hub! Also, 25/27 GitHub releases lack curated highlights (drafts ready in `docs/GITHUB_AUDIT_REPORT.md` §5.2), and `Inectha/Shamata-NNUE` lacks a cross-link showcase showing the engine inside Shamata Chess Studio.

---

### 2.2 Architecture, Bug Hunting & Quality Assurance
4. **`shamata-bug-hunter` (E2E & Regression Hunting):**
   - **What holds up:** `03-horizon-and-match` advanced `L1 → L2` (mid-search cancel + Engine Match tab + loading `.shamata-horizon.json` during active sparring with transition confirmation and board unlock). `04-lichess-bot` (`L3`) now verifies JSON config export, clamped import without clobbering `enginePath`, and malformed/array JSON rejection.
   - **Critical gaps & open leads:**
     1. **External-Engine Test Flakiness in Sandboxed/Clean Environments:** `src/core/__tests__/shamata.test.ts` (3 tests at lines 270, 491, 737) fails if `C:\Aquarium2021\Data\Engines` exists on disk while spawning external `.exe`s is blocked or fails in sandbox (`expected null to be truthy`). External-engine tests should either run against bundled `resources/engines/shamata.exe` or gracefully skip when external spawn is disallowed/unavailable rather than failing the unit gate (`148/151` vs `151/151`).
     2. **6 Remaining `L2 → L3` E2E Domains:** `01-board-and-sparring` (sparring promotion abort + 3-variation `ArrowRight` picker), `02-workspaces-and-drills` (Command Palette multi-mode cycle), `05-db-and-books` (50k+ Stage 2 cancel + Polyglot en-passant/castling), `06-windows-pgn-and-pdf` (`second-instance` with open modal + corrupt drag-drop), `07-auto-updater` (unpacked dry-run + non-writable log), `09-download-hub` (TWIC batch cancel at item 2 + physical file removal).

5. **`shamata-app-pm` + M2 Architecture Review (`src/App.tsx` Refactoring):**
   - **What holds up:** M2 extracted `useEngineOrchestrator.ts`, `useRepertoireWorkflow.ts`, and `usePgnFileLifecycle.ts`, shrinking `src/App.tsx` from `8,179` to `5,968` lines (`-27%`) with contract tests passing (`appHooksContract.test.ts`).
   - **Critical gap:** `5,968` lines in `src/App.tsx` is still too large for the upcoming `v2.0` 4-pillar workbench and panel consolidation (`SHAMATA_CONCEPT.md`).
   - **Next extraction wave (`v1.5.2`):** Extract `useSparringAndMatch.ts`, `useDockviewWorkspace.ts`, and `useLichessBotController.ts` + modal orchestration so `App.tsx` drops under `2,500` lines before `v2.0` panel consolidation begins.

---

### 2.3 Top Team: Schaakapp Design (10 Specialists + Visual Designer)
6. **`shamata-design-lead` (Design Orchestration):**
   - **What holds up:** Automated `09-visual-themes-and-contrast.spec.ts` caught real Light-theme contrast leaks (`NAG_BY_CODE` inline styles, `.eval-axis-tick` `/85` opacity, `WelcomeModal` dark-on-dark hero) before release and fixed them systematically at the CSS token layer.
   - **Critical gap:** Modal coverage in `09-visual-themes-and-contrast.spec.ts` currently audits the main workbench + `WelcomeModal`; `DownloadHubModal`, `HorizonMinimaxModal`, `RepertoireStudioModal`, and `LiveBroadcastsModal` still need automated multi-theme contrast snapshots (`light_sage` + `dark_burgundy`).

7. **`shamata-visual-designer` (Aesthetics & Branding):**
   - **R1.2 Crown Icon Verdict:** **REJECT** separate Warm Parchment raster PNG. The universal dark espresso (`#1E1A15`) + antique gold (`#C99A5B`) seal preserves `16.1:1` contrast on Windows taskbars, `~12.6:1` on `WelcomeModal` Warm Parchment, and `~16.2:1` on white A4 PDF paper, while `StudioTopBar`'s Lucide vector `<Crown>` already adapts automatically across all 8 themes and `data-custom-accent`.
   - **Visual defects spotted in PNG inspection:**
     1. At `1280×720` (`theme-dark-en-1280x720.png`), the board footer label (`"Starting Position / Study"`) wraps to 3 lines and collides slightly with the `<` previous-move button.
     2. At `1400×900` (`database-repertoire.png`), when `Database Browser` is docked inside the `Preparation` preset's upper-right column, table headers (`White`/`Elo`, `Event`/`Date`) squeeze slightly together (`WhitelElo`, `EvDate`). Both need `min-w-0 truncate` / responsive column hiding in `v1.5.2`.

8. **`shamata-accessibility` (WCAG & Keyboard/ARIA):**
   - **What holds up:** All 18 cells (`8` themes × `EN/NL` + `2` custom-accent runs) in `contrast-audit.json` passed with `0` violations (`minPrimaryRatio >= 8.6`, `minUiRatio >= 3.60`, `evalBarPolarityRatio === 12.03`). NAG glyphs in Light themes now use `.nag-glyph[data-nag-code]` >= `4.5:1`.
   - **Critical gap:** Colorblind-safe secondary pattern/icon cues on `MoveTreePanel` NAGs (`!!`, `??`, `?!`) and `EvalGraphPanel` turning points should be paired with `aria-label` descriptions for screen readers; focus-ring contrast in `dark_oled` + custom-accent needs a dedicated keyboard-only tab-order E2E check.

9. **`shamata-design-systems` (Tokens & Multi-Theme CSS):**
   - **What holds up:** `src/lightTheme.css` and `src/index.css` handle all 8 studio environments + `[data-custom-accent="true"]` specificity `(0,3,1)`.
   - **Critical gap:** Maintaining manual utility-class remapping (`\.bg-\[\#1B1A18\]` etc.) in `src/lightTheme.css` remains fragile whenever new Tailwind `/opacity` or hex utilities are added to JSX. Moving core surfaces to semantic CSS variables (`--sh-bg-surface`, `--sh-bg-elevated`, `--sh-border`, `--sh-text-muted`) in `v1.5.2` will eliminate an entire defect class.

10. **`shamata-product-designer` (Workbench Ergonomics & Flows):**
    - **What holds up:** `CUSTOM_LAYOUT` auto-restore (`LAYOUT_SCHEMA_VERSION = 2`) and the `LichessBotPanel` Export/Import JSON controls inside Bot Settings are discoverable without hiding inside deep sub-tabs.
    - **Critical gap:** Workspace complexity (6 presets + 14 modals with overlap between `PreparationPanel` and standalone modals) remains the #1 cognitive-load driver. Consolidating into the **4-pillar workbench** + orthogonal **Focus mode** (`v2.0` charter) is validated as the top structural UX priority.

11. **`shamata-ux-researcher` (Workflow Friction & Telemetry):**
    - **Finding:** Click-count to open a `.shamata-horizon.json` project from an active sparring game involves 3 confirmations (`Replace current game?` → `Leave active Sparring game?` → close modal if returning to board). The safety prompts are essential to avoid data loss, but closing/auto-docking or surfacing a clearer post-load *"Jump to Board"* action reduces friction.

12. **`shamata-ux-writer` (Bilingual EN/NL Microcopy & Docs):**
    - **What holds up:** `i18nParity.test.ts` confirms 100% key parity and zero mojibake across `TRANSLATIONS.en` and `TRANSLATIONS.nl`, and M1 eliminated all Dutch strings from `electron/updater.ts` and the NSIS installer (`language: "1033"`).
    - **Critical gap:** `USER_GUIDE.md` and `README.md` had drifted to `v1.4.0` / 4 themes / `138 tests` / missing `Syzygy 3-4-5` until M6 caught and synced them. Making doc-version & screenshot-link checks part of `pm_status.ps1` prevents future drift.

13. **`shamata-data-viz` (Eval Graph, WDL, Sharpness & SPRT):**
    - **What holds up:** `EvalGraphPanel` y-axis ticks (`+3 / 0 / -3`) now render via `.eval-axis-tick` (`>= 5.0:1` across all Light themes), and Engine Match SPRT displays live LLR progress cleanly.
    - **Critical gap:** `05-studio-analysis-panels` and `07-sparring-match-and-bot-panels` (`PlaySparPanel`, `EngineMatchPanel`, `PlayerRatingModal`) still need live-engine populated multi-theme screenshot audits (`L0/L2 → L3`).

14. **`shamata-interaction-motion` (Board Feel, Arrows & Audio):**
    - **What holds up:** Centered piece drag, promotion keyboard shortcuts (`Escape`, `Q/R/N/B`), and non-blocking board lock indicator behave reliably under E2E stress.
    - **Critical gap:** `01-board-and-sparring` `L3` lead: promotion dialog triggered during active sparring followed by immediate mid-game abort + `ArrowRight` Variation Picker with 3+ sibling sidelines still lacks automated Playwright coverage.

15. **`shamata-chess-domain-expert` (Chess Fidelity & GM Semantics):**
    - **What holds up:** `v1.5.0` PGN round-trip fidelity (`startingComment`, bidirectional `[%cal]`/`[%csl]` `G/R/Y/B`, unsigned `[1.5]` prose safety), `tx::side::epd` transposition SRS, and pentanomial SPRT (`elo0 < elo1`, paired-game boundary) pass all domain tests.
    - **Critical gap:** Repertoire **Novelty Scanner** (`minElo`/`minYear`) and **Side-Aware Transposition SRS** should surface an explicit visual indicator when a transposition key matches across different move orders, and `Time-Trouble Risk` (`[%clk]` × `Sharpness`) remains a high-value `v2.0` differentiator.

16. **`shamata-design-qa` (Final Visual Gate):**
    - **What holds up:** `contrast-audit.json` verifies `18/18` cells (`8` themes × `EN/NL` + `2` custom accents) at `1280×720` with `0` `auditLayoutOverflow()` issues and `0` horizontal MoveTree overflows.
    - **Critical gap:** `04-dockview-and-chrome` (`L1`) and `07-sparring-match-and-bot-panels` (`L0`) need screenshot parity in `design-memory.json`, and `ChessBoardPanel` footer truncation at `1280×720` should be fixed in `v1.5.2`.

---

### 2.4 Cross-Repo Shamata-NNUE Specialists (`..\Shamata-NNUE`)
17. **`shamata-pm` (NNUE Lead) & `shamata-uci-gui-bridge`:**
    - **CRITICAL Blocker:** Local `..\Shamata-NNUE` (`0.2.0`, `gen11_c768.nnue`) is ahead of remote `Inectha/Shamata-NNUE` (`main` @ `bc0a14f`, `v0.1.0`, `gen9_p26.nnue`). Do **not** trigger `.github/workflows/sync-engine.yml` until `..\Shamata-NNUE` `0.2.0` is reviewed, scrubbed, pushed, and tagged `v0.2.0`!
18. **`shamata-github-release` (NNUE CI/Release):**
    - `..\Shamata-NNUE\.github\workflows\notify-shamata-app.yml` still points `repository_dispatch` at `Inectha/Shamata` instead of `Inectha/Shamata-GUI` (and failed run `50431000049` on `v0.1.0` — verify `SHAMATA_APP_DISPATCH_TOKEN`).
    - Open Dependabot PR `#6` (`native-tls 0.2.14 -> 0.2.18`) failed CI because `Cargo.toml` intentionally pins `=0.2.14` for `windows-gnu`. Close `#6` / ignore minor bumps for pinned `windows-gnu` dependencies.
19. **`shamata-community-manager` (NNUE Comms):**
    - `..\Shamata-NNUE\README.md:46` contains `"Shredder"` (trademark violation) and documents `0.1.0`/`gen9_p26.nnue` instead of `0.2.0`/`gen11_c768.nnue`. Ready-to-apply diffs are prepared in `docs/GITHUB_AUDIT_REPORT.md` §5.3.

---

## 3. Prioritized Action Items (Synced to `ROADMAP.md`)

1. **Immediate (Before Next Tag/Push — User Approval Required):**
   - Apply `docs/GITHUB_AUDIT_REPORT.md` §5.3 diffs to `..\Shamata-NNUE` (remove `"Shredder"`, update `README.md`/`CHANGELOG.md`/`notify-shamata-app.yml` to `0.2.0` & `Inectha/Shamata-GUI`), commit & tag `v0.2.0` on `Inectha/Shamata-NNUE`.
   - Scrub `"Shredder"` from `src/core/__tests__/shamata.test.ts:1779` and upgrade `.github/workflows/ci.yml` & `release.yml` Trademark Guard from `src\**\*.ts` to recursive `Get-ChildItem`.
   - Update `electron/updater.ts` & GitHub repo metadata (`Inectha/Shamata-GUI` homepage + `v1.4.0`/`v1.5.0` curated release notes).
2. **`v1.5.2` Polish & Architecture:**
   - Fix `ChessBoardPanel` narrow `1280×720` footer text collision (`"Starting Position / Study"` vs `<` button).
   - Guard external-engine tests in `shamata.test.ts` (`C:\Aquarium2021\Data\Engines`) so sandboxed/restricted runs skip cleanly instead of failing.
   - Extract `useSparringAndMatch`, `useDockviewWorkspace`, and `useLichessBotController` from `src/App.tsx` (target `< 2,500` lines).
   - Migrate remaining hardcoded hex background/border utilities in modals to semantic CSS variables (`--sh-bg-*`) and add visual contrast audits for `DownloadHubModal`, `RepertoireStudioModal`, `PlaySparPanel`, and `EngineMatchPanel`.
   - Advance remaining 6 `/bug-hunter` domains (`01`, `02`, `05`, `06`, `07`, `09`) from `L2 → L3`.
   - Triage the 8 open Dependabot PRs (`#1`–`#8`, validating `electron 45` & `dockview-core 8` against `dist:win` + `test:e2e:unpacked`).
3. **`v2.0` North Star:**
   - Execute the 4-Pillar Workbench consolidation, Unified Insight Panel, Multi-Board Live Strip, Time-Trouble Risk (`[%clk]` × `Sharpness`), and "Why not X?" refutation arrows (`ROADMAP.md` & `SHAMATA_CONCEPT.md`).

---

## 4. Post-v1.5.1 Priority Decision & Local-Safe Execution Addendum

**Decision Date:** 2026-12-20  
**Execution Boundary:** Local `c:\Users\arjan\OneDrive\Github\Shamata` only (`..\Shamata-NNUE` untouched/read-only; zero remote GitHub pushes, tags, or `gh` mutations).

### 4.1 Track A — Open GitHub & Cross-Repo Audit Partition (`docs/GITHUB_AUDIT_REPORT.md`)
All open audit items were partitioned into **Remote / Cross-Repo Blocked (awaiting explicit user approval)** versus **Local-Safe Execute Now**:

| Track | Scope | Decision |
| :--- | :--- | :--- |
| **Remote / Cross-Repo Blocked** | `..\Shamata-NNUE` (`README.md:46` trademark scrub, `0.2.0`/`gen11_c768.nnue` docs sync, `notify-shamata-app.yml` → `Inectha/Shamata-GUI`, push & `v0.2.0` tag anti-downgrade prerequisite) and `Inectha/Shamata-GUI` remote mutations (`gh repo edit`, `gh release edit v1.5.0`/`v1.4.0`, orphan tag `v1.1.2`, Dependabot `#1`–`#8`, `git push`, `git tag v1.5.1`). | **DEFERRED** (drafts ready; 0 remote/cross-repo writes performed). |
| **Local-Safe Executed (M1–M4)** | Recursive CI Trademark Guard (`ci.yml`, `release.yml`, `engine-push-build.yml`, `pm_status.ps1`) + `shamata.test.ts:1779` scrub; sandbox-safe external engine test guards; `Inectha/Shamata-GUI` slug alignment (`electron/updater.ts`, strict regex allowlist in `electron/main.ts`, `updaterRelaunch.test.ts`); `release.yml` `CHANGELOG.md` release notes extractor (`release/RELEASE_NOTES.md`, `fetch-depth: 0`); `1280×720` `ChessBoardPanel` footer & docked `DatabaseBrowserModal` responsive layout; `DownloadHubModal` Light-theme contrast tokens; `01-board-and-sparring` `L2 → L3` + `09-visual-themes-and-contrast` modal/geometry checks. | **EXECUTED & VERIFIED** |

### 4.2 Track B — Local `v1.5.1` Packaging Decision (**DEFERRED**)
**Unanimous Decision:** **DEFER** the `package.json` `1.5.1` version bump and `npm.cmd run dist:win` packaging; keep `package.json` and `README.md` badge at **`1.5.0`** and stage `v1.5.1` changes under **`## [Unreleased — v1.5.1]`** in `CHANGELOG.md`.

- **`shamata-app-pm`:** *Pros:* Keeps `package.json` (`1.5.0`), `README.md`, `release/Shamata-Setup-1.5.0-win-x64.exe`, and live GitHub `v1.5.0` aligned (`pm_status.ps1` `0` warnings) without generating ~225 MB unapproved installers mid-remediation. *Cons:* Local `1.5.1` installer waits until user tag approval; mitigated by the 5-step readiness checklist below.
- **`shamata-github-lead`:** *Pros:* Lands canonical `GITHUB_REPO = 'Shamata-GUI'`, recursive Trademark Guard, and automated `CHANGELOG.md` release notes extraction *before* any `1.5.1` tag is created, avoiding `main`-vs-tag drift. *Cons:* `CHANGELOG.md` keeps `[Unreleased — v1.5.1]` until release sign-off.
- **`shamata-bug-hunter`:** *Pros:* Eliminates the 3 sandboxed `C:\Aquarium2021\Data\Engines` Vitest failures (`205/205` green), fixes both layout collisions, and advances `01-board-and-sparring` to `L3` before baking installers. *Cons:* None once packaged later on clean gates.
- **`shamata-design-lead`:** *Pros:* Resolves the `1280×720` `ChessBoardPanel` footer collision, `1400×900` docked `DatabaseBrowserModal` header squeeze, and `DownloadHubModal` `light_sage` contrast defects *before* `dist:win` packaging. *Cons:* Requires a final `dist:win` + `test:e2e:unpacked` confirmation when packaging is triggered.
- **`shamata-community-comms`:** *Pros:* Avoids shipping `v1.5.1` publicly while remote `v1.5.0` release notes and companion `Inectha/Shamata-NNUE` `v0.2.0` (`gen11_c768.nnue`) documentation are still pending user approval. *Cons:* Community announcement waits for synchronized `v1.5.1` / `NNUE v0.2.0` approval.

#### `v1.5.1` Packaging Readiness Checklist (When Approved)
1. Bump `package.json` `"version"` from `"1.5.0"` to `"1.5.1"`.
2. Update `README.md` version badge and download links (`1.5.0` → `1.5.1`) and move `Upcoming in v1.5.1` into `What's New in v1.5.1`.
3. Promote `## [Unreleased — v1.5.1]` in `CHANGELOG.md` to `## [1.5.1] — YYYY-MM-DD`.
4. Run `npm.cmd run dist:win` (produces `Shamata-Setup-1.5.1-win-x64.exe`, `.blockmap`, `Shamata-1.5.1-win-x64.zip`, and `latest.yml`).
5. Run `npm.cmd run test:e2e:unpacked` plus `pm_status.ps1` (`0` warnings) before tagging/pushing.

### 4.3 Track C — `ROADMAP.md` Wave Execution Order & Verified M1–M4 Outcomes
1. **Wave 1 (Executed Now — Local-Safe M1–M5):**
   - **M1:** Recursive Trademark Guard across `ci.yml`, `release.yml`, `engine-push-build.yml`, and `pm_status.ps1`; `shamata.test.ts:1779` scrubbed; sandbox-safe external engine guard (`npm.cmd test`: **23 passed test files, 205/205 passed tests**; 3 external `C:\Aquarium2021\Data\Engines` checks skip cleanly when unavailable/sandboxed, bundled `shamata.exe` strict & green).
   - **M2:** `electron/updater.ts` (`GITHUB_REPO = 'Shamata-GUI'`), `electron/main.ts` strict regex allowlist (`/^https:\/\/github\.com\/Inectha\/Shamata(?:-GUI)?(?:\/|$)/`), `updaterRelaunch.test.ts` (**25/25** offline `https.get` fallback), and `.github/workflows/release.yml` (`fetch-depth: 0` + `CHANGELOG.md` section extractor writing `release/RELEASE_NOTES.md`).
   - **M3 + Light-Theme Modal Repair:** `ChessBoardPanel.tsx` responsive two-row narrow footer (`stripWidth < 500`) + vertical `ResizeObserver` clipping guard; `DatabaseBrowserModal.tsx` `ResizeObserver` (`panelWidth < 880` stacked + responsive columns + bounded preview height); `src/lightTheme.css` & `src/index.css` token coverage for `.bg-[#362819]` / `.text-[#EED09D]` / `.text-[#E8BF84]` in `DownloadHubModal` & `RepertoireStudioModal`.
   - **M4:** `01-board-and-sparring.spec.ts` **5/5 passed** (`L2 → L3`: promotion chooser during sparring + abort, `ArrowRight` 4-sibling Variation Picker); `09-visual-themes-and-contrast.spec.ts` **3/3 passed** (`1280×720` `ChessBoardPanel` footer non-overlap/unclipped, `1400×900` `Preparation` docked `DatabaseBrowserModal` table header non-overlap, `DownloadHubModal` + embedded `RepertoireStudioModal` contrast & overflow across `light_sage` & `dark_burgundy`).
   - **M5:** Synchronized `docs/TEAM_GRILL_v1.5.1.md`, `ROADMAP.md`, `CHANGELOG.md`, `README.md`, and all 5 specialist memory JSON files.
2. **Wave 2 (`v1.5.2` Polish & Architecture — Pre-`v2.0` Prerequisites):**
   - Extract `useSparringAndMatch`, `useDockviewWorkspace`, and `useLichessBotController` (`src/App.tsx` `< 2,500` lines).
   - Migrate remaining hardcoded hex modal/panel surfaces to semantic `--sh-bg-*` tokens (`PlaySparPanel`, `EngineMatchPanel`, remaining modals), triage Dependabot PRs `#1`–`#8` (`electron 36 → 45`, `dockview-core 4 → 8`), and advance remaining `/bug-hunter` domains (`02`, `05`, `06`, `07`, `09`) from `L2 → L3`.
3. **Wave 3 (`v2.0` North Star — `SHAMATA_CONCEPT.md`):**
   - 4-Pillar Workbench + Focus mode (`F11`), `PreparationPanel`/modal deduplication, Unified Insight Panel, Multi-Board Live Strip, `Time-Trouble Risk`, `"Why not X?"` refutation arrows, Broadcast Presentation Mode, Compact Opening Explorer, Repertoire Health/Anti-Prep, Horizon↔Repertoire batch queue, and Remote/Cloud-UCI offloading.
