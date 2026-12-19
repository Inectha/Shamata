---
name: engine-release-audit
description: >-
  Use this skill whenever the user prepares a new Shamata engine release (shamata.exe)
  or asks to audit GUI compatibility before pushing an engine update to GitHub.
---

# Shamata Pre-Release GUI Audit

Run this checklist before pushing a new `resources/engines/shamata.exe` binary to GitHub so new UCI options, `SHAMATA_JSON` fields, or behavior changes do not break the GUI.

## 1. Probe UCI Options & Version

Run `shamata.exe` with `uci` + `quit` and inspect `id name` and every `option name ...`:

```powershell
"uci`nquit" | .\resources\engines\shamata.exe
```

Compare reported options (`type`, `default`, `min`, `max`, `var`) against:
- `electron/uciManager.ts` (`applyEngineOptions`, `applyStudioAnalysisOptions`, `applyPlayStrength`)
- `src/core/shamataProfiles.ts` (`SHAMATA_STYLE_OPTIONS`, `SHAMATA_SPARRING_FOCUS_OPTIONS`, `SHAMATA_PROFILES`)
- `src/components/ShamataStudioPanel.tsx` (inputs, ranges, checkboxes)

Check specifically:
- Are `HumanMode` and `BroadcastJson` respected instead of hardcoded?
- Do `UCI_Elo` min/max bounds and `Style` / `SparringFocus` combo values still match?
- Does `OwnBook = true` with an empty `BookFile` safely fall back to `books/gm2001.bin`?

## 2. Inspect Live `SHAMATA_JSON` & `info string` Output

Test the binary directly on:
1. Start position with `BroadcastJson = true` and `HumanMode = true` AND `HumanMode = false` (`go depth 5`).
2. A tactical position (`r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4`) to catch new `reason` strings and metrics.
3. `go infinite` followed by `stop` after ~1.2s to verify `"live": true` updates, `"live": false` on stop, and clean `bestmove` termination.

Compare all JSON keys and `reason` strings against:
- `parseShamataStudioJson` in `electron/uciManager.ts`
- `ShamataStudioReport` and `ShamataStudioCandidate` in `src/types/chess.ts`
- `translateReason` and `describeCandidate` in `src/core/shamataStory.ts`
- Rendering in `src/components/ShamataStudioPanel.tsx`

## 3. Check Auto-Build Workflow & Verify

- Confirm `.github/workflows/engine-push-build.yml` triggers on `push` to `main` (`paths: ['resources/engines/**']`) and does not conflict with `sync-engine.yml`.
- Run fast local checks after any GUI fix:
  ```powershell
  .\node_modules\.bin\tsc.cmd --noEmit
  .\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
  npm.cmd run build
  ```
- Note: `npm.cmd test` runs `vitest`, where external local Stockfish/Lc0 tests outside the workspace require running `npm test` directly in the user's local PowerShell if full verification is needed.
