---
name: interaction-motion
description: Audit and refine Shamata chessboard drag/click interactions, right-click arrows, promotion flow, ResizeObserver fluidity, and Web Audio piece sounds in soundEffects.ts and lichessBotSound.ts.
---

# Interaction & Motion Workflow

Volg deze stappen voor een interactie-, animatie- of geluidsaudit op de **Shamata Chess App**.

## 1. Pre-Audit
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
2. Inspecteer `src/components/ChessBoardPanel.tsx`, `src/core/soundEffects.ts`, `src/core/lichessBotSound.ts` en eventuele modal/drawer animaties.

## 2. Interactie-, Timing- & Audio-Audit
1. **Klik vs. Drag Precisie:** Controleer of een snelle klik (`< 4px`) zuiver selecteert en een sleepbeweging (`>= 4px`) direct responsief volgt op `1280×720` en `1400×900`, inclusief omgekeerd bord (`flipped`) en promotie.
2. **Pijlen & Veldmarkering:** Verifieer rechtsklik-slepen op hetzelfde veld (highlight) vs. ander veld (pijl) en controleer dat `canInteractMove === false` visueel duidelijk is zonder dode pointer-states.
3. **Motion & Resize:** Controleer dat `ResizeObserver` en hover-previews (`MiniPreviewBoard`) geen flikkering of scrollsprongen veroorzaken.
4. **Audio Synchronisatie:** Controleer `getSoundKindForSan` en `computeLichessBotSoundAction` op correct onderscheid tussen zet, slagzet, schaak, rokade, promotie en partijeinde.

## 3. Oplevering & Zelfverbetering
- Rapporteer bevindingen en handoff-items aan `shamata-design-lead`, `shamata-accessibility` en `shamata-bug-hunter`.
- Werk opgedane patronen en `nextLeads` bij in `design-memory.json` en `DESIGN_PLAYBOOK.md`.
