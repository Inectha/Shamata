---
name: community-comms
description: Craft authentic, non-AI-slop community announcements (Reddit, GitHub Releases, devlogs), align visual screenshot storytelling, and triage community feedback for Shamata Chess App.
---

# Shamata Community Manager & Communications Workflow

Gebruik deze skill voor Reddit-posts (`r/ComputerChess`, `r/chess`), GitHub Release-aankondigingen, devlogs, community-feedback triage en merk-/conceptpositionering rond **Shamata Chess App** en **Shamata-NNUE**.

## 1. Voorbereiding & Waarheidscheck
1. Lees `package.json`, `CHANGELOG.md`, `SHAMATA_CONCEPT.md` en `.agents/skills/community-comms/comms-memory.json`.
2. Controleer exact welke engine (`Shamata NNUE 0.2.0`), welk netwerk (`gen11_c768.nnue`) en welke release-assets (`Setup.exe` + portable `.zip`) daadwerkelijk live staan.
3. Bekijk eventuele eerdere posts van de gebruiker om aan te sluiten op de echte historie en toon.

## 2. Anti-AI-Slop Schrijfrichtlijnen
- Vermijd hype-adjectieven (*massive*, *revolutionary*, *next-level*, *seamless*) en overmatige em-dashes (`—`).
- Schrijf in korte, natuurlijke alinea's vanuit het perspectief van één maker die dit uit liefde voor computerschaak bouwt.
- Bedank testers expliciet wanneer vervelende bugs (zoals de auto-updater) zijn opgelost.
- Geef bij Reddit-posts een gebalanceerde set **Light + Dark** screenshots (`docs/screenshots/`) mee en leg kort uit hoe ze in de Reddit Text-editor gesleept worden.

## 3. Zelfverbeteringsloop
Werk na elke campagne of feedbackronde `.agents/skills/community-comms/comms-memory.json` en `COMMS_PLAYBOOK.md` bij en deel terugkerende gebruikerswensen direct met `shamata-app-pm` en `shamata-ux-researcher`.
