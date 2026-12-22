## Summary
<!-- Briefly describe what changed and why. -->

## Verification Checklist
- [ ] `npx tsc --noEmit` passes with 0 errors
- [ ] `npx tsc -p tsconfig.electron.json --noEmit` passes with 0 errors
- [ ] `npx tsc -p tsconfig.e2e.json --noEmit` passes with 0 errors
- [ ] `npm run build` succeeds
- [ ] `npm test` passes
- [ ] `pm_status.ps1` reports `Audit Warnings (0) - CLEAN`
- [ ] EN/NL `src/core/i18n.ts` key parity preserved (`i18nParity.test.ts`)
- [ ] Checked in both **Dark** and **Light** themes at `1280×720` and `1400×900` (if UI changed)
- [ ] No protected third-party trademarks added, 0 native addons added, and `THIRD_PARTY_LICENSES.md` stays accurate
- [ ] Bundled engine (`resources/engines/shamata.exe`) & `.nnue` network intact
