---
name: design-systems
description: Audit and maintain Shamata's multi-theme design system across all 8 environments in src/lightTheme.css and src/index.css, themePresets.ts, Dockview variables, custom accent overrides, and UI primitives.
---

# Design Systems Workflow

Gebruik deze workflow bij het toevoegen, harmoniseren of auditen van thema-tokens en component-stijlen in **Shamata**.

## 1. Pre-Audit
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `src/core/themePresets.ts`.
2. Inventariseer alle gebruikte Tailwind arbitrary hex-klassen (`bg-[#...]`, `border-[#...]`, `text-[#...]`) in gewijzigde componenten.

## 2. Token-, Theme- & Specificity-Audit
1. **Light Theme Mapping (`src/lightTheme.css`):** Controleer dat elke donkere hex-utility een exacte Light-tegenhanger heeft en dat `/opacity`-suffixes niet ongemapt achterblijven.
2. **Tone Overrides (`src/index.css`):** Controleer alle 8 thema-blokken (`dark`, `dark_cool`, `dark_forest`, `dark_burgundy`, `dark_oled`, `light`, `light_cool`, `light_sage`) op oppervlakte-hiërarchie en `[data-eval-bar="true"]` immuniteit.
3. **Custom Accent (`data-custom-accent="true"`):** Gebruik minimaal `html[data-theme][data-tone][data-custom-accent="true"]` specificity en `color-mix(...)`.
4. **Windows Chrome & Dockview:** Verifieer `--dv-*` tokens en `win:setTitleBarOverlay` kleursynchronisatie.

## 3. Handoff, Verificatie & Zelfverbetering
- Draai `npm.cmd test` (`themePresets.test.ts`), `.\node_modules\.bin\tsc.cmd --noEmit` en `npm.cmd run build`.
- Stem contrast af met `shamata-accessibility`, vraag screenshot-verificatie aan `shamata-visual-designer` / `shamata-design-qa`, en werk nieuwe tokenregels bij in `DESIGN_PLAYBOOK.md` en `design-memory.json`.
