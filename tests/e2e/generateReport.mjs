import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const pwReportPath = path.join(rootDir, 'test-results', 'playwright-report.json');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.join(rootDir, 'test-results', 'bug-hunter', stamp);
fs.mkdirSync(outDir, { recursive: true });

let total = 0;
let passed = 0;
let failed = 0;
let skipped = 0;
const failures = [];

if (fs.existsSync(pwReportPath)) {
  const raw = JSON.parse(fs.readFileSync(pwReportPath, 'utf-8'));
  const walkSuites = (suites) => {
    for (const suite of suites || []) {
      for (const spec of suite.specs || []) {
        for (const test of spec.tests || []) {
          total += 1;
          const status = test.status || 'unknown';
          if (status === 'expected' || status === 'passed') {
            passed += 1;
          } else if (status === 'skipped') {
            skipped += 1;
          } else {
            failed += 1;
            const errMsg = test.results?.[0]?.error?.message || 'Test failed';
            failures.push({
              title: `${suite.title || ''} > ${spec.title || ''}`.trim(),
              error: String(errMsg).slice(0, 500),
            });
          }
        }
      }
      walkSuites(suite.suites);
    }
  };
  walkSuites(raw.suites);
}

const target = process.env.SHAMATA_E2E_TARGET === 'unpacked' ? 'win-unpacked' : 'dev';
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8'));
const goNoGo = failed === 0 && total > 0 ? 'GO' : 'NO-GO';

const summary = {
  timestamp: new Date().toISOString(),
  appVersion: pkg.version,
  target,
  totalSpecs: total,
  passed,
  failed,
  skipped,
  p0Count: failed,
  p1Count: 0,
  p2Count: 0,
  uxFindingsCount: 0,
  goNoGo,
  failures,
};

fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 2), 'utf-8');

const failureSection =
  failures.length === 0
    ? '_Geen functionele fouten gedetecteerd in deze run._'
    : failures.map((f, i) => `### [P0-${i + 1}] ${f.title}\n\`\`\`\n${f.error}\n\`\`\``).join('\n\n');

const memoryPath = path.join(rootDir, '.agents', 'skills', 'bug-hunter', 'hunt-memory.json');
let memorySection = '_Geen hunt-memory.json gevonden._';
if (fs.existsSync(memoryPath)) {
  const mem = JSON.parse(fs.readFileSync(memoryPath, 'utf-8'));
  const rows = Object.entries(mem.domains || {}).map(
    ([id, d]) => `| \`${id}\` | **${d.depth}** | ${d.lastSummary || '-'} |`
  );
  memorySection = ['| Domein | Diepte | Laatste Samenvatting |', '| :--- | :--- | :--- |', ...rows].join('\n');
}

const reportMd = `# Shamata Bug Hunter — Sessierapport (${stamp})

- **App-versie:** \`${pkg.version}\`
- **Test-target:** \`${target}\`
- **Resultaat:** ${passed}/${total} geslaagd, ${failed} gefaald, ${skipped} overgeslagen
- **PM Go/No-Go Advies:** **${goNoGo}**

## 1. Gevonden Bugs (P0 / P1 / P2)
${failureSection}

## 2. UX & Workflow Bevindingen
_Vul aan vanuit exploratieve audit / layout-checks (UX-High / UX-Medium / UX-Nice)._

## 3. Zelflerend Geheugen & Dieptegroei
${memorySection}

## 4. Verplichte Kwaliteitspoort
- \`tsc --noEmit\`, \`tsc -p tsconfig.electron.json --noEmit\`, \`tsc -p tsconfig.e2e.json --noEmit\`
- \`npm run build\`, \`npm test\`, \`npm run test:e2e\`
`;

fs.writeFileSync(path.join(outDir, 'report.md'), reportMd, 'utf-8');
console.log(`Bug Hunter report generated at: ${outDir} (Go/No-Go: ${goNoGo})`);
