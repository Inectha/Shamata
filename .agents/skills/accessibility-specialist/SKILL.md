---
name: accessibility-specialist
description: Audit Shamata Chess App contrast across all 8 Dark/Light themes, colorblind-safe telemetry/arrow encodings, keyboard navigation, focus visibility, and ARIA roles/states.
---

# Accessibility Specialist Workflow

Volg deze checklist voor toegankelijkheid en inclusief ontwerp in de **Shamata Chess App**.

## 1. Pre-Audit
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
2. Bepaal welke componenten, thema's en modals onder de loep liggen.

## 2. A11y-Audit (4 Pijlers)
1. **Contrast (8 Thema's + Custom Accent):** Controleer tekst (`text-[#...]`), placeholders, randen, actieve tabs en bordcoördinaten in `light`, `light_cool`, `light_sage` en `dark_oled`.
2. **Kleurenblind-Veiligheid:** Gebruiken `EvalGraphPanel`, `MoveTreePanel` (`CLASSIFICATION_DOT`), `ShamataStudioPanel` (`riskBadgeStyle`) en bordpijlen altijd een vorm, nummer of tekstlabel naast kleur?
3. **Keyboard & Focus:** Werken Tab/Shift+Tab, `Escape` (inclusief sub-states met `stopPropagation`), `Enter`, pijltoetsen en `Alt+1..6` zonder focus-trap of verdwenen focus-ring?
4. **ARIA & Roles:** Hebben modals `role="dialog"`, icon-buttons een leesbare naam (`title`/`aria-label`) en toggle-knoppen `aria-pressed`?

## 3. Oplevering & Zelfverbetering
- Draag kleurtokens over aan `shamata-design-systems`, interactiegaps aan `shamata-interaction-motion` en verificaties aan `shamata-design-qa`.
- Leg nieuwe A11y-regels vast in `DESIGN_PLAYBOOK.md` en werk `design-memory.json` bij via `shamata-design-lead`.
