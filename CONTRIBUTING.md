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
```

## Guidelines
- Keep changes focused and covered by Vitest unit tests or Playwright E2E specs where applicable.
- Keep `src/core/i18n.ts` EN/NL key parity intact (`i18nParity.test.ts`).
- Do not introduce third-party trademarked engine/product names guarded by CI (`Trademark Compliance Guard`).
- Respect `AGENTS.md` for release packaging (`nsis` + `zip`), bundled `Shamata-NNUE` integrity, and documentation sync.
