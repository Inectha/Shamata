---
name: data-visualization
description: Design and audit Shamata chess data visualizations including eval bars, EvalGraphPanel SVG curves, ObjWDL/HumanWDL bars, Sharpness/Risk badges, Multi-PV engine tables, Horizon trees, and Elo/LOS meters.
---

# Data Visualization Workflow

Volg deze stappen bij het ontwerpen of auditen van analytische grafieken en telemetrie in **Shamata**.

## 1. Pre-Audit
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
2. Inspecteer de relevante componenten (`EvalGraphPanel.tsx`, `ShamataStudioPanel.tsx`, `MultiEnginePanel.tsx`, `EngineMatchPanel.tsx`, `PlayerRatingModal.tsx`, `HorizonMinimaxModal.tsx`).

## 2. Dataviz-Kwaliteitschecklist
1. **Schaal & Leesbaarheid:** Kloppen nul-lijnen, percentages (`formatWdlPct`), `tabular-nums` uitlijning en `+M1` mat-sentinels zonder verspringende kolommen?
2. **Dark/Light & Kleurenblindheid:** Blijven SVG-lijnen, markers en risicobadges (`riskBadgeStyle`, `CLASSIFICATION_DOT`) contrastrijk in alle 8 thema's én leesbaar zonder kleuronderscheid?
3. **Dichtheid op `1280×720`:** Veroorzaken 3+ actieve engines, lange PV's of tooltips horizontale overflow of overlappende labels?
4. **Narratieve Koppeling:** Verwijzen keerpunten in grafieken direct naar aanklikbare zetten in `MoveTreePanel`?

## 3. Oplevering & Zelfverbetering
- Stem datalogica af met `shamata-chess-domain-expert`, kleurtokens met `shamata-design-systems` en `shamata-accessibility`.
- Werk opgedane dataviz-regels en `nextLeads` bij in `DESIGN_PLAYBOOK.md` en `design-memory.json` via `shamata-design-lead`.
