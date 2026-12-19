import { app } from 'electron';
import { getE2eLoopbackUpdaterApiUrl, isE2eLoopbackDownloadAllowed } from './e2eHarness';
import { execFile } from 'child_process';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import * as os from 'os';
import * as path from 'path';

export const GITHUB_OWNER = 'Inectha';
export const GITHUB_REPO = 'Shamata';
const USER_AGENT = 'Shamata-Chess-Studio/1.0 (+https://github.com/Inectha/Shamata)';

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number | null;
  assetType?: 'nsis' | 'zip' | null;
  htmlUrl: string;
  isPackaged: boolean;
  platformSupported: boolean;
  error?: string;
}

export interface UpdateProgress {
  status: 'downloading' | 'extracting' | 'installing' | 'error';
  percent: number;
  message: string;
}

function normalizeVersion(v: string): string {
  return v.trim().replace(/^v/i, '').split('-')[0];
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function getTransport(url: string): typeof https | typeof http {
  if (url.startsWith('http://') && isE2eLoopbackDownloadAllowed(url)) {
    return http;
  }
  return https;
}

function fetchJson<T>(url: string, redirects = 0): Promise<T> {
  return new Promise((resolve, reject) => {
    if (redirects > 6) {
      reject(new Error('Too many redirects'));
      return;
    }
    const req = getTransport(url).get(
      url,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/vnd.github+json',
        },
        timeout: 15000,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          resolve(fetchJson<T>(res.headers.location, redirects + 1));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`GitHub API HTTP ${status}`));
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body) as T);
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });
  });
}

function downloadFile(
  url: string,
  destPath: string,
  onPercent: (percent: number) => void,
  redirects = 0
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirects > 8) {
      reject(new Error('Too many redirects during download'));
      return;
    }
    const req = getTransport(url).get(
      url,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/octet-stream',
        },
        timeout: 60000,
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          resolve(downloadFile(res.headers.location, destPath, onPercent, redirects + 1));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Download failed with HTTP ${status}`));
          return;
        }

        const totalBytes = parseInt(res.headers['content-length'] ?? '0', 10) || 0;
        let receivedBytes = 0;
        let lastReported = -1;

        const fileStream = fs.createWriteStream(destPath);
        res.on('data', (chunk: Buffer) => {
          receivedBytes += chunk.length;
          if (totalBytes > 0) {
            const pct = Math.min(100, Math.round((receivedBytes / totalBytes) * 100));
            if (pct !== lastReported) {
              lastReported = pct;
              onPercent(pct);
            }
          }
        });
        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close(() => {
            onPercent(100);
            resolve();
          });
        });
        fileStream.on('error', (err) => {
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          reject(err);
        });
        res.on('error', (err) => {
          fileStream.destroy();
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          reject(err);
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Download timed out'));
    });
  });
}

function execPowerShell(command: string, timeoutMs = 300000): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command],
      { windowsHide: true, timeout: timeoutMs },
      (err, _stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        resolve();
      }
    );
  });
}

export function buildWin32DetachedLaunchCommand(psExe: string, scriptPath: string): string {
  const cmdLine = `"${psExe}" -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "${scriptPath}"`;
  return `$si = New-CimInstance -ClassName Win32_ProcessStartup -Property @{ ShowWindow = [uint16]0 } -ClientOnly; Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${cmdLine.replace(/'/g, "''")}'; ProcessStartupInformation = $si } | Select-Object -ExpandProperty ReturnValue`;
}

export function buildWin32RelaunchCommand(targetExe: string, workingDirExpr = '$dst'): string {
  return `Start-Process -FilePath '${targetExe.replace(/'/g, "''")}' -WorkingDirectory ${workingDirExpr} -WindowStyle Normal`;
}

export function buildNsisUpdateScript(opts: {
  logPath: string;
  startedMarker: string;
  parentPid: number;
  installerPath: string;
  installDir: string;
  targetExe: string;
  stagingRoot: string;
}): string {
  const psLines = [
    `$ErrorActionPreference = 'Continue'`,
    `$log = '${opts.logPath.replace(/'/g, "''")}'`,
    `function Write-Log($msg) { Add-Content -LiteralPath $log -Value ("[" + (Get-Date -Format 'HH:mm:ss') + "] " + $msg) -ErrorAction SilentlyContinue }`,
    `Set-Content -LiteralPath $log -Value ("[" + (Get-Date -Format 'HH:mm:ss') + "] NSIS updater started") -ErrorAction SilentlyContinue`,
    `Set-Content -LiteralPath '${opts.startedMarker.replace(/'/g, "''")}' -Value 'started' -ErrorAction SilentlyContinue`,
    ...buildUpdaterProgressUiLines('Shamata wordt bijgewerkt... Even geduld, Shamata start automatisch opnieuw op.'),
    `$parentPid = ${opts.parentPid}`,
    `for ($i = 0; $i -lt 120; $i++) {`,
    `  if (-not (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) { break }`,
    `  try { [System.Windows.Forms.Application]::DoEvents() } catch {}`,
    `  Start-Sleep -Milliseconds 250`,
    `}`,
    `Start-Sleep -Milliseconds 300`,
    `$installer = '${opts.installerPath.replace(/'/g, "''")}'`,
    `$dst = '${opts.installDir.replace(/'/g, "''")}'`,
    `Set-ProgressText 'Nieuwe versie installeren...'`,
    `Write-Log "Running installer $installer /S /D=$dst"`,
    `$p = Start-Process -FilePath $installer -ArgumentList @('/S', "/D=$dst") -PassThru`,
    `while (-not $p.HasExited) {`,
    `  try { [System.Windows.Forms.Application]::DoEvents() } catch {}`,
    `  Start-Sleep -Milliseconds 150`,
    `}`,
    `Write-Log "Installer exit code: $($p.ExitCode)"`,
    `Close-ProgressUi`,
    `if ($p.ExitCode -eq 0 -and (Test-Path -LiteralPath '${opts.targetExe.replace(/'/g, "''")}')) {`,
    `  Write-Log "Relaunching updated app"`,
    `  ${buildWin32RelaunchCommand(opts.targetExe, '$dst')}`,
    `}`,
    `Start-Sleep -Milliseconds 600`,
    `Remove-Item -LiteralPath '${opts.stagingRoot.replace(/'/g, "''")}' -Recurse -Force -ErrorAction SilentlyContinue`,
    `exit 0`,
  ];
  return psLines.join('\r\n');
}

export function buildPortableUpdateScript(opts: {
  logPath: string;
  startedMarker: string;
  parentPid: number;
  installDir: string;
  sourceRoot: string;
  targetExe: string;
  stagingRoot: string;
}): string {
  const psLines = [
    `$ErrorActionPreference = 'Continue'`,
    `$log = '${opts.logPath.replace(/'/g, "''")}'`,
    `function Write-Log($msg) { Add-Content -LiteralPath $log -Value ("[" + (Get-Date -Format 'HH:mm:ss') + "] " + $msg) -ErrorAction SilentlyContinue }`,
    `Set-Content -LiteralPath $log -Value ("[" + (Get-Date -Format 'HH:mm:ss') + "] Updater started") -ErrorAction SilentlyContinue`,
    `Set-Content -LiteralPath '${opts.startedMarker.replace(/'/g, "''")}' -Value 'started' -ErrorAction SilentlyContinue`,
    ...buildUpdaterProgressUiLines('Shamata wordt bijgewerkt... Even geduld, Shamata start automatisch opnieuw op.'),
    `$parentPid = ${opts.parentPid}`,
    `for ($i = 0; $i -lt 120; $i++) {`,
    `  if (-not (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) { break }`,
    `  try { [System.Windows.Forms.Application]::DoEvents() } catch {}`,
    `  Start-Sleep -Milliseconds 250`,
    `}`,
    `$dst = '${opts.installDir.replace(/'/g, "''")}'`,
    `$dstNorm = $dst.TrimEnd('\\') + '\\'`,
    `for ($w = 0; $w -lt 12; $w++) {`,
    `  $locks = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($dstNorm, [System.StringComparison]::OrdinalIgnoreCase) }`,
    `  if (-not $locks) { break }`,
    `  if ($w -ge 6) {`,
    `    foreach ($p in $locks) {`,
    `      Write-Log "Stopping lingering process $($p.Name) ($($p.ProcessId))"`,
    `      Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue`,
    `    }`,
    `  }`,
    `  try { [System.Windows.Forms.Application]::DoEvents() } catch {}`,
    `  Start-Sleep -Milliseconds 250`,
    `}`,
    `Start-Sleep -Milliseconds 400`,
    `$src = '${opts.sourceRoot.replace(/'/g, "''")}'`,
    `Set-ProgressText 'Bestanden bijwerken...'`,
    `Write-Log "Copying from $src to $dst"`,
    `& robocopy $src $dst /E /IS /IT /MT:8 /R:6 /W:1 /NP /NFL /NDL | Out-Null`,
    `$rc = $LASTEXITCODE`,
    `Write-Log "Robocopy exit code: $rc"`,
    `if ($rc -ge 8) {`,
    `  Start-Sleep -Seconds 2`,
    `  & robocopy $src $dst /E /IS /IT /R:6 /W:2 /NP /NFL /NDL | Out-Null`,
    `  $rc = $LASTEXITCODE`,
    `  Write-Log "Robocopy retry exit code: $rc"`,
    `}`,
    `Close-ProgressUi`,
    `if ($rc -lt 8) {`,
    `  Write-Log "Launching updated app: ${opts.targetExe.replace(/'/g, "''")}"`,
    `  ${buildWin32RelaunchCommand(opts.targetExe, '$dst')}`,
    `} else {`,
    `  Write-Log "Update copy failed with robocopy code $rc"`,
    `}`,
    `Start-Sleep -Milliseconds 600`,
    `Remove-Item -LiteralPath '${opts.stagingRoot.replace(/'/g, "''")}' -Recurse -Force -ErrorAction SilentlyContinue`,
    `exit 0`,
  ];
  return psLines.join('\r\n');
}

function buildUpdaterProgressUiLines(initialText: string): string[] {
  return [
    `$script:progressForm = $null`,
    `$script:progressLabel = $null`,
    `try {`,
    `  Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop`,
    `  Add-Type -AssemblyName System.Drawing -ErrorAction Stop`,
    `  [System.Windows.Forms.Application]::EnableVisualStyles()`,
    `  $f = New-Object System.Windows.Forms.Form`,
    `  $f.Text = 'Shamata Update'`,
    `  $f.Size = New-Object System.Drawing.Size(420, 130)`,
    `  $f.StartPosition = 'CenterScreen'`,
    `  $f.FormBorderStyle = 'FixedDialog'`,
    `  $f.MaximizeBox = $false`,
    `  $f.MinimizeBox = $false`,
    `  $f.ControlBox = $false`,
    `  $f.TopMost = $true`,
    `  $f.BackColor = [System.Drawing.Color]::FromArgb(22, 20, 18)`,
    `  $lbl = New-Object System.Windows.Forms.Label`,
    `  $lbl.Text = '${initialText.replace(/'/g, "''")}'`,
    `  $lbl.ForeColor = [System.Drawing.Color]::FromArgb(244, 239, 230)`,
    `  $lbl.Font = New-Object System.Drawing.Font('Segoe UI', 10)`,
    `  $lbl.AutoSize = $false`,
    `  $lbl.Size = New-Object System.Drawing.Size(380, 36)`,
    `  $lbl.Location = New-Object System.Drawing.Point(20, 18)`,
    `  $bar = New-Object System.Windows.Forms.ProgressBar`,
    `  $bar.Style = 'Marquee'`,
    `  $bar.MarqueeAnimationSpeed = 28`,
    `  $bar.Size = New-Object System.Drawing.Size(365, 16)`,
    `  $bar.Location = New-Object System.Drawing.Point(20, 62)`,
    `  $f.Controls.Add($lbl)`,
    `  $f.Controls.Add($bar)`,
    `  $f.Show()`,
    `  [System.Windows.Forms.Application]::DoEvents()`,
    `  $script:progressForm = $f`,
    `  $script:progressLabel = $lbl`,
    `} catch {}`,
    `function Set-ProgressText($txt) { try { if ($script:progressLabel) { $script:progressLabel.Text = $txt; [System.Windows.Forms.Application]::DoEvents() } } catch {} }`,
    `function Close-ProgressUi { try { if ($script:progressForm) { $script:progressForm.Close(); $script:progressForm.Dispose(); $script:progressForm = $null } } catch {} }`,
  ];
}

function launchDetachedPowerShell(psExe: string, scriptPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const launchPs = buildWin32DetachedLaunchCommand(psExe, scriptPath);
    execFile(
      psExe,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', launchPs],
      { windowsHide: true, timeout: 15000 },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        const rv = (stdout || '').trim();
        if (rv !== '0') {
          reject(new Error(`Win32_Process.Create returned code ${rv || 'unknown'}`));
          return;
        }
        resolve();
      }
    );
  });
}

function findExtractedAppRoot(extractDir: string, exeName: string): string | null {
  const directExe = path.join(extractDir, exeName);
  if (fs.existsSync(directExe)) return extractDir;

  const entries = fs.readdirSync(extractDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const candidate = path.join(extractDir, entry.name);
      if (fs.existsSync(path.join(candidate, exeName))) {
        return candidate;
      }
    }
  }
  return null;
}

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GitHubReleaseResponse {
  tag_name: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

function isNsisInstalled(): boolean {
  if (process.platform !== 'win32' || !app.isPackaged) return false;
  try {
    const installDir = path.dirname(process.execPath);
    return fs.readdirSync(installDir).some((name) => /^uninstall.*\.exe$/i.test(name));
  } catch {
    return false;
  }
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = normalizeVersion(app.getVersion());
  const fallbackUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
  const platformSupported = process.platform === 'win32';

  try {
    const apiUrl =
      getE2eLoopbackUpdaterApiUrl() ||
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
    const release = await fetchJson<GitHubReleaseResponse>(apiUrl);
    const latestVersion = normalizeVersion(release.tag_name || currentVersion);
    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const nsisAsset =
      assets.find((a) => /-setup-.*win-x64\.exe$/i.test(a.name)) ??
      assets.find((a) => /setup.*\.exe$/i.test(a.name)) ??
      assets.find((a) => a.name.toLowerCase().endsWith('.exe')) ??
      null;
    const winZipAsset =
      assets.find((a) => a.name.toLowerCase().endsWith('-win-x64.zip')) ??
      assets.find((a) => a.name.toLowerCase().endsWith('.zip')) ??
      null;

    // Prefer NSIS installer for installed builds (keeps .pgn association & shortcuts fresh);
    // prefer portable zip for portable zip builds (or fall back to whichever asset exists).
    const preferNsis = isNsisInstalled();
    const chosenAsset = preferNsis ? (nsisAsset ?? winZipAsset) : (winZipAsset ?? nsisAsset);
    const assetType: 'nsis' | 'zip' | null = chosenAsset
      ? chosenAsset.name.toLowerCase().endsWith('.exe')
        ? 'nsis'
        : 'zip'
      : null;

    return {
      currentVersion,
      latestVersion,
      updateAvailable,
      releaseName: release.name || `Shamata v${latestVersion}`,
      releaseNotes: release.body || '',
      publishedAt: release.published_at || '',
      downloadUrl: chosenAsset?.browser_download_url ?? null,
      assetName: chosenAsset?.name ?? null,
      assetSize: chosenAsset?.size ?? null,
      assetType,
      htmlUrl: release.html_url || fallbackUrl,
      isPackaged: app.isPackaged,
      platformSupported,
    };
  } catch (err) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      releaseName: `Shamata v${currentVersion}`,
      releaseNotes: '',
      publishedAt: '',
      downloadUrl: null,
      assetName: null,
      assetSize: null,
      assetType: null,
      htmlUrl: fallbackUrl,
      isPackaged: app.isPackaged,
      platformSupported,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function parseLatestYmlSha512(ymlContent: string, assetName: string): string | null {
  if (!ymlContent || !assetName) return null;
  const target = assetName.trim();
  const lines = ymlContent.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const urlMatch = /^\s*-?\s*url:\s*['"]?([^'"\s]+)['"]?\s*$/.exec(lines[i]);
    if (urlMatch && urlMatch[1] === target) {
      for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
        if (/^\s*-\s*url:/.test(lines[j])) break;
        const shaMatch = /^\s*sha512:\s*['"]?([^'"\s]+)['"]?\s*$/.exec(lines[j]);
        if (shaMatch) return shaMatch[1];
      }
    }
  }
  // Fallback for single-file latest.yml with top-level path/sha512
  const pathMatch = /^path:\s*['"]?([^'"\s]+)['"]?\s*$/m.exec(ymlContent);
  const topSha = /^sha512:\s*['"]?([^'"\s]+)['"]?\s*$/m.exec(ymlContent);
  if (pathMatch && topSha && pathMatch[1] === target) {
    return topSha[1];
  }
  return null;
}

export function verifyFileSha512(filePath: string, expectedBase64: string): boolean {
  const actual = crypto.createHash('sha512').update(fs.readFileSync(filePath)).digest('base64');
  return actual === expectedBase64.trim();
}

async function fetchTextOptional(url: string, redirectsLeft = 4): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const client = url.startsWith('https://') ? https : http;
      const req = client.get(url, { headers: { 'User-Agent': USER_AGENT } }, (res) => {
        const status = res.statusCode ?? 0;
        if ((status === 301 || status === 302 || status === 307 || status === 308) && res.headers.location && redirectsLeft > 0) {
          res.resume();
          resolve(fetchTextOptional(res.headers.location, redirectsLeft - 1));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      });
      req.setTimeout(5000, () => {
        req.destroy();
        resolve(null);
      });
      req.on('error', () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

export async function downloadAndInstallUpdate(
  downloadUrl: string,
  assetName: string,
  onProgress: (prog: UpdateProgress) => void
): Promise<{ ok: boolean; error?: string }> {
  if (!app.isPackaged) {
    return { ok: false, error: 'In-app update is only available in packaged builds.' };
  }
  if (process.platform !== 'win32') {
    return { ok: false, error: 'In-app update is currently only supported on Windows.' };
  }
  if (!downloadUrl.startsWith('https://') && !isE2eLoopbackDownloadAllowed(downloadUrl)) {
    return { ok: false, error: 'Invalid download URL.' };
  }

  const safeAssetName = path.basename(assetName || 'Shamata-update.zip').replace(/[^a-zA-Z0-9._-]/g, '_');
  const isNsisInstaller = safeAssetName.toLowerCase().endsWith('.exe');
  const stagingRoot = path.join(os.tmpdir(), 'shamata-update');
  const downloadPath = path.join(stagingRoot, safeAssetName);
  const extractDir = path.join(stagingRoot, 'extracted');
  const logPath = path.join(os.tmpdir(), 'shamata-update-last.log');

  try {
    fs.rmSync(stagingRoot, { recursive: true, force: true });
    fs.mkdirSync(isNsisInstaller ? stagingRoot : extractDir, { recursive: true });

    // Pre-check directory writability for portable zip updates
    if (!isNsisInstaller) {
      const installDir = path.dirname(process.execPath);
      const probeFile = path.join(installDir, `.shamata-write-test-${process.pid}`);
      try {
        fs.writeFileSync(probeFile, 'ok');
        fs.unlinkSync(probeFile);
      } catch {
        throw new Error(
          `Installatiemap is niet beschrijfbaar (${installDir}). Gebruik de Shamata Setup installer (.exe) of verplaats de portable map.`
        );
      }
    }

    onProgress({ status: 'downloading', percent: 0, message: 'Update downloaden...' });
    await downloadFile(downloadUrl, downloadPath, (percent) => {
      onProgress({
        status: 'downloading',
        percent: Math.round(percent * (isNsisInstaller ? 0.9 : 0.8)),
        message: `Update downloaden (${percent}%)...`,
      });
    });

    // Verify SHA-512 checksum against sibling latest.yml when published alongside the release
    if (isNsisInstaller) {
      const slashIdx = downloadUrl.lastIndexOf('/');
      if (slashIdx > 0) {
        const latestYmlUrl = `${downloadUrl.slice(0, slashIdx)}/latest.yml`;
        const ymlText = await fetchTextOptional(latestYmlUrl);
        if (ymlText) {
          const expectedSha = parseLatestYmlSha512(ymlText, safeAssetName);
          if (expectedSha && !verifyFileSha512(downloadPath, expectedSha)) {
            throw new Error(
              `SHA-512 verificatie mislukt voor ${safeAssetName}. De download is mogelijk beschadigd.`
            );
          }
        }
      }
    }

    if (isNsisInstaller) {
      onProgress({
        status: 'installing',
        percent: 95,
        message: 'Installer starten en Shamata bijwerken...',
      });
      const installDir = path.dirname(process.execPath);
      const targetExe = process.execPath;
      const scriptPath = path.join(stagingRoot, 'apply-nsis-update.ps1');
      const startedMarker = path.join(stagingRoot, 'updater-started.flag');
      const scriptContent = buildNsisUpdateScript({
        logPath,
        startedMarker,
        parentPid: process.pid,
        installerPath: downloadPath,
        installDir,
        targetExe,
        stagingRoot,
      });
      fs.writeFileSync(scriptPath, scriptContent, 'utf8');

      const psExe = path.join(
        process.env.SystemRoot || 'C:\\Windows',
        'System32',
        'WindowsPowerShell',
        'v1.0',
        'powershell.exe'
      );
      await launchDetachedPowerShell(psExe, scriptPath);

      let confirmed = false;
      for (let i = 0; i < 120; i++) {
        if (fs.existsSync(startedMarker)) {
          confirmed = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      if (!confirmed) {
        throw new Error('NSIS updater script did not start in time. Check %TEMP%\\shamata-update-last.log.');
      }
      setTimeout(() => {
        app.quit();
      }, 150);
      return { ok: true };
    }

    onProgress({ status: 'extracting', percent: 85, message: 'Update-pakket uitpakken...' });
    const escapedZip = downloadPath.replace(/'/g, "''");
    const escapedExtract = extractDir.replace(/'/g, "''");
    await execPowerShell(
      `try { Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${escapedZip}', '${escapedExtract}') } catch { Expand-Archive -LiteralPath '${escapedZip}' -DestinationPath '${escapedExtract}' -Force }`
    );

    const exeName = path.basename(process.execPath);
    const sourceRoot = findExtractedAppRoot(extractDir, exeName);
    if (!sourceRoot) {
      throw new Error(`Could not find ${exeName} in the downloaded archive.`);
    }

    onProgress({ status: 'installing', percent: 95, message: 'Update toepassen en herstarten...' });

    const installDir = path.dirname(process.execPath);
    const targetExe = process.execPath;
    const scriptPath = path.join(stagingRoot, 'apply-update.ps1');
    const startedMarker = path.join(stagingRoot, 'updater-started.flag');
    const scriptContent = buildPortableUpdateScript({
      logPath,
      startedMarker,
      parentPid: process.pid,
      installDir,
      sourceRoot,
      targetExe,
      stagingRoot,
    });
    fs.writeFileSync(scriptPath, scriptContent, 'utf8');

    const psExe = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe'
    );
    await launchDetachedPowerShell(psExe, scriptPath);

    // Wait up to 12 seconds for PowerShell updater script to confirm it started before quitting
    let confirmed = false;
    for (let i = 0; i < 120; i++) {
      if (fs.existsSync(startedMarker)) {
        confirmed = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }

    if (!confirmed) {
      throw new Error('Updater script did not start in time. Check %TEMP%\\shamata-update-last.log.');
    }

    setTimeout(() => {
      app.quit();
    }, 150);

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    try {
      const ts = new Date().toISOString();
      fs.appendFileSync(logPath, `[${ts}] ERROR: ${message}\r\n`, 'utf8');
    } catch {
      // ignore logging error
    }
    onProgress({ status: 'error', percent: 0, message });
    return { ok: false, error: message };
  }
}
