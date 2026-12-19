---
name: chess-domain-expert
description: Validate Shamata Chess App features from an IM/GM perspective, checking GM MoveTree notation, NAG semantics, opening thresholds (ply <= 6), PGN round-trip fidelity, WDL/Sharpness telemetry, and sparring Elo logic.
---

# Chess Domain Expert (IM/GM) Workflow

Volg deze stappen voor een schaakinhoudelijke audit binnen **Top Team: Schaakapp Design**.

## 1. Pre-Audit
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
2. Inspecteer de relevante schaaklogica en UI (`MoveTreePanel.tsx`, `src/core/gameTree.ts`, `src/core/broadcastAnalysis.ts`, `src/core/gmMetrics.ts`, `ShamataStudioPanel.tsx`).

## 2. Schaakinhoudelijke Toets
1. **Notatie & PGN-Fideliteit:** Kloppen zetnummers (`1.` vs `1...`), NAG-symbolen (`$1..$19`), promoties, `.move-note` blokken en round-trip behoud van `[%eval]` / `[%clk]`?
2. **Analyse & Telemetrie:** Zijn `+M1`/`-M1` matscores, `ObjWDL vs HumanWDL`, `Sharpness`, `ACPL/Accuracy` en openingsgrenzen (`ply <= 6`) inhoudelijk accuraat?
3. **Training & Repertoire:** Ondersteunt de UI echte GM-workflows (Hoofdvariant maken, Horizon verdiepen, Novelty Scanner, SRS-drills)?

## 3. Oplevering & Zelfverbetering
- Lever concrete edge-case PGN's en inhoudelijke correcties aan `shamata-visual-designer`, `shamata-data-viz`, `shamata-ux-writer` en `shamata-bug-hunter`.
- Werk opgedane schaak-UI wetten bij in `DESIGN_PLAYBOOK.md` en `design-memory.json` via `shamata-design-lead`.
