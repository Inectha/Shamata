---
name: schaakapp-design-team
description: Orchestrate the 11-specialist "Top Team: Schaakapp Design" workflow (part of the 15-specialist Shamata GUI team) with automatic trigger matrix, parallel domain audits, Design QA gate, self-improving design-memory/playbook updates, and shamata-app-pm handoff.
---

# Top Team: Schaakapp Design — Team Orchestratie & Routing

Dit draaiboek coördineert het autonome, zelflerende **11-koppige Schaakapp Design Team** (onderdeel van het **15-koppige Shamata GUI-team**, inclusief `shamata-visual-designer`) voor de **Shamata Chess App**.

## Teamopstelling
- **Leiding & Go/No-Go:** `shamata-design-lead` (`design-lead`)
- **Specialisten:**
  1. `shamata-product-designer` (`product-designer`)
  2. `shamata-design-systems` (`design-systems`)
  3. `shamata-interaction-motion` (`interaction-motion`)
  4. `shamata-data-viz` (`data-visualization`)
  5. `shamata-ux-researcher` (`ux-researcher`)
  6. `shamata-ux-writer` (`ux-writer`)
  7. `shamata-accessibility` (`accessibility-specialist`)
  8. `shamata-chess-domain-expert` (`chess-domain-expert`)
  9. `shamata-visual-designer` (`visual-designer`)
- **Eindpoort:** `shamata-design-qa` (`design-qa`)

## Automatische Workflow Routing Matrix (Trigger Matrix)
Gebruik deze routing automatisch zodra code, UX-flows of visuele componenten veranderen:

| Wijziging / Opdracht | Verplichte Primaire Agents | Ondersteunende Agents | Eindpoort |
| :--- | :--- | :--- | :--- |
| **Nieuwe UI-feature / Modal / Workspace** | `shamata-design-lead`, `shamata-ux-researcher`, `shamata-product-designer` | `shamata-design-systems`, `shamata-ux-writer`, `shamata-accessibility` | `shamata-design-qa` |
| **Thema's / CSS / Tailwind / `lightTheme.css` / `index.css`** | `shamata-design-lead`, `shamata-design-systems`, `shamata-visual-designer` | `shamata-accessibility` | `shamata-design-qa` |
| **Schaakbord / Stuksets / Materialen (`ChessBoardPanel`, `ChessPieces`)** | `shamata-visual-designer`, `shamata-interaction-motion` | `shamata-accessibility`, `shamata-chess-domain-expert` | `shamata-design-qa` |
| **Bord-interacties / Pijlen / Animaties / Geluid (`soundEffects.ts`, `lichessBotSound.ts`)** | `shamata-interaction-motion`, `shamata-product-designer` | `shamata-accessibility`, `shamata-bug-hunter` | `shamata-design-qa` |
| **MoveTree / PGN / Notatie / NAG's / Openingstheorie / Sparring-Elo** | `shamata-chess-domain-expert`, `shamata-visual-designer` | `shamata-data-viz`, `shamata-ux-writer` | `shamata-design-qa` |
| **Analyse / Eval-bar / WDL / Multi-PV / Horizon / EvalGraph** | `shamata-data-viz`, `shamata-chess-domain-expert` | `shamata-accessibility`, `shamata-design-systems` | `shamata-design-qa` |
| **Teksten / Foutmeldingen / `i18n.ts` / NL↔EN** | `shamata-ux-writer`, `shamata-product-designer` | `shamata-chess-domain-expert`, `shamata-accessibility` | `shamata-design-qa` |
| **Pre-Release / Release Go/No-Go** | `shamata-design-lead`, `shamata-design-qa`, `shamata-visual-designer` | `shamata-bug-hunter` | `shamata-app-pm` |

## 5-Fasen Orchestreatie
1. **Fase 1 — Pre-Audit & Briefing (`shamata-design-lead`):**
   - Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
   - Bepaal het domein met laagste `L0`–`L3` diepte of recente wijziging en activeer de juiste rij uit de Trigger Matrix.
2. **Fase 2 — Parallelle Specialisten-Audit / Ontwerp:**
   - Elke geactiveerde specialist werkt met concrete codepaden, Playwright-screenshots (`read_file` op PNG's) en de `DESIGN_PLAYBOOK.md` regels, en levert zijn vaste Deliverables.
3. **Fase 3 — Synthese & Implementatie (`shamata-design-lead` + `shamata-design-systems` / `shamata-visual-designer`):**
   - `shamata-design-lead` lost conflicten op (bijv. datadichtheid vs. `1280×720` rust). Bij `design-and-implement` worden diffs uitsluitend met gesynchroniseerde `lightTheme.css` + `i18n.ts` doorgevoerd.
4. **Fase 4 — Design QA Eindpoort (`shamata-design-qa`):**
   - Draai `tsc --noEmit`, `tsc -p tsconfig.electron.json --noEmit`, `tsc -p tsconfig.e2e.json --noEmit`, `npm.cmd run build`, `npm.cmd test`, Playwright screenshots (`1280×720` en `1400×900`, Dark + Light) en `auditLayoutOverflow()`.
   - Functionele of state-lekkage bugs worden direct overgedragen aan `shamata-bug-hunter`.
5. **Fase 5 — Zelflerende Update & PM-Handoff (`shamata-design-lead`):**
   - Werk `.agents/skills/visual-designer/design-memory.json` bij (`depth`, `nextLeads`, `lastSummary`) en voeg nieuwe defectklassen toe aan `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
   - Lever het **Design Go / No-Go** oordeel aan `shamata-app-pm`.

## Persona Sparring & Grill-Sessie Protocol (Vaste Toetsing)
Bij elke design-review, concept-sparring of post-release grill-sessie toetst het designteam (`shamata-design-lead`, `shamata-ux-researcher`, `shamata-product-designer`, `shamata-chess-domain-expert`, `shamata-data-viz`, `shamata-visual-designer`) het ontwerp verplicht langs deze **3 vaste schaakpersona's**:

1. **Studio-Analisten & Live Commentatoren** *(referentie: Peter Svidler, Peter Leko, Maurice Ashley)*
   - **Focus:** live-snelheid, multi-board overzicht (`Multi-board Live Strip` + swing-alerts) met behoud van eigen zijlijnen per bord, 1-klik *"Why not X?"* weerleggingspijlen, *Time-Trouble Risk* (`[%clk]` × `Sharpness`), spoiler-vrije modus en schone **Broadcast Presentatiemodus**.
2. **Grootmeesters & Secondanten** *(referentie: top-toernooi & matchvoorbereiding)*
   - **Focus:** compacte **Openingsexplorer** altijd naast het bord, *Repertoire Health / Anti-Prep* lekdetectie, aan repertoire gekoppelde **Horizon-bomen** + batch-queue, optionele **Remote/Cloud-UCI**, en **100% PGN round-trip**.
3. **Serieuze Clubspelers & Toernooispelers** *(1600–2250 Elo)*
   - **Focus:** frictieloze trainingsloop (*Sparren met adaptieve FIDE-Elo & Blunder Coach → Begrijpelijke Move Story nabespreking → Opslaan in Repertoire & SRS-drill*), progressieve openbaarmaking (*Zero Wall of Data*), en rustige `1280×720` ergonomie.

**Verplichte Grill-Output per Persona:**
- *Sterkte (wat blijft)* | *Frictie / Gat (wat irriteert of ontbreekt)* | *Vormgevingsbesluit (layout/interactie/dataviz)* | *Tick-box voor `ROADMAP.md`*.
