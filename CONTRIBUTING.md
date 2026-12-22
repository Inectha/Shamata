# Contributing to Shamata

Thank you for helping improve **Shamata**!

## Development Setup

```powershell
npm install
npm start
```

## Mandatory Quality Gates

Before opening a pull request, run:

```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
powershell -ExecutionPolicy Bypass -File .\.agents\skills\project-manager\scripts\pm_status.ps1
```

For UI, layout, or E-Board changes, also run:

```powershell
npm.cmd run test:e2e:smoke
```

## Guidelines
- Keep changes focused and covered by Vitest unit tests or Playwright E2E specs where applicable.
- Keep `src/core/i18n.ts` EN/NL key parity intact (`i18nParity.test.ts`).
- Preserve the **8 pinned runtime dependencies / 0 native C++ addons** boundary and document any protocol/license attributions in `THIRD_PARTY_LICENSES.md`.
- Maintain honest 3-tier hardware labels (`Simulator` / `Experimental` / `Community-Verified`) in `SUPPORTED_EBOARDS.md`.
- Do not introduce third-party trademarked engine/product names guarded by CI (`Trademark Compliance Guard`).
- Respect `AGENTS.md` for release packaging (`nsis` + `zip`), bundled `Shamata-NNUE` integrity (companion Rust repo: [Inectha/Shamata-NNUE](https://github.com/Inectha/Shamata-NNUE)), and documentation sync.
