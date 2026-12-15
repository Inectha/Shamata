import { app } from 'electron';
import { execFile, spawn } from 'child_process';
import * as fs from 'fs';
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

function fetchJson<T>(url: string, redirects = 0): Promise<T> {
  return new Promise((resolve, reject) => {
    if (redirects > 6) {
      reject(new Error('Too many redirects'));
      return;
    }
    const req = https.get(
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
    const req = https.get(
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

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = normalizeVersion(app.getVersion());
  const fallbackUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
  const platformSupported = process.platform === 'win32';

  try {
    const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
    const release = await fetchJson<GitHubReleaseResponse>(apiUrl);
    const latestVersion = normalizeVersion(release.tag_name || currentVersion);
    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const winZipAsset =
      assets.find((a) => a.name.toLowerCase().endsWith('-win-x64.zip')) ??
      assets.find((a) => a.name.toLowerCase().endsWith('.zip')) ??
      null;

    return {
      currentVersion,
      latestVersion,
      updateAvailable,
      releaseName: release.name || `Shamata v${latestVersion}`,
      releaseNotes: release.body || '',
      publishedAt: release.published_at || '',
      downloadUrl: winZipAsset?.browser_download_url ?? null,
      assetName: winZipAsset?.name ?? null,
      assetSize: winZipAsset?.size ?? null,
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
      htmlUrl: fallbackUrl,
      isPackaged: app.isPackaged,
      platformSupported,
      error: err instanceof Error ? err.message : String(err),
    };
  }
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
  if (!downloadUrl.startsWith('https://')) {
    return { ok: false, error: 'Invalid download URL.' };
  }

  const safeAssetName = path.basename(assetName || 'Shamata-update.zip').replace(/[^a-zA-Z0-9._-]/g, '_');
  const stagingRoot = path.join(os.tmpdir(), 'shamata-update');
  const zipPath = path.join(stagingRoot, safeAssetName);
  const extractDir = path.join(stagingRoot, 'extracted');

  try {
    fs.rmSync(stagingRoot, { recursive: true, force: true });
    fs.mkdirSync(extractDir, { recursive: true });

    onProgress({ status: 'downloading', percent: 0, message: 'Downloading update...' });
    await downloadFile(downloadUrl, zipPath, (percent) => {
      onProgress({
        status: 'downloading',
        percent: Math.round(percent * 0.8),
        message: `Downloading update (${percent}%)...`,
      });
    });

    onProgress({ status: 'extracting', percent: 85, message: 'Extracting update package...' });
    const escapedZip = zipPath.replace(/'/g, "''");
    const escapedExtract = extractDir.replace(/'/g, "''");
    await execPowerShell(
      `try { Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${escapedZip}', '${escapedExtract}') } catch { Expand-Archive -LiteralPath '${escapedZip}' -DestinationPath '${escapedExtract}' -Force }`
    );

    const exeName = path.basename(process.execPath);
    const sourceRoot = findExtractedAppRoot(extractDir, exeName);
    if (!sourceRoot) {
      throw new Error(`Could not find ${exeName} in the downloaded archive.`);
    }

    onProgress({ status: 'installing', percent: 95, message: 'Applying update and restarting...' });

    const installDir = path.dirname(process.execPath);
    const targetExe = process.execPath;
    const scriptPath = path.join(stagingRoot, 'apply-update.ps1');
    const startedMarker = path.join(stagingRoot, 'updater-started.flag');
    const logPath = path.join(os.tmpdir(), 'shamata-update-last.log');

    const psLines = [
      `$ErrorActionPreference = 'Continue'`,
      `$log = '${logPath.replace(/'/g, "''")}'`,
      `function Write-Log($msg) { Add-Content -LiteralPath $log -Value ("[" + (Get-Date -Format 'HH:mm:ss') + "] " + $msg) -ErrorAction SilentlyContinue }`,
      `Set-Content -LiteralPath $log -Value ("[" + (Get-Date -Format 'HH:mm:ss') + "] Updater started") -ErrorAction SilentlyContinue`,
      `Set-Content -LiteralPath '${startedMarker.replace(/'/g, "''")}' -Value 'started' -ErrorAction SilentlyContinue`,
      `$parentPid = ${process.pid}`,
      `for ($i = 0; $i -lt 120; $i++) {`,
      `  if (-not (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) { break }`,
      `  Start-Sleep -Milliseconds 250`,
      `}`,
      `$dst = '${installDir.replace(/'/g, "''")}'`,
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
      `  Start-Sleep -Milliseconds 250`,
      `}`,
      `Start-Sleep -Milliseconds 400`,
      `$src = '${sourceRoot.replace(/'/g, "''")}'`,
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
      `if ($rc -lt 8) {`,
      `  Write-Log "Launching updated app: ${targetExe.replace(/'/g, "''")}"`,
      `  Start-Process -FilePath '${targetExe.replace(/'/g, "''")}' -WorkingDirectory $dst`,
      `} else {`,
      `  Write-Log "Update copy failed with robocopy code $rc"`,
      `}`,
      `Start-Sleep -Milliseconds 600`,
      `Remove-Item -LiteralPath '${stagingRoot.replace(/'/g, "''")}' -Recurse -Force -ErrorAction SilentlyContinue`,
    ];
    fs.writeFileSync(scriptPath, psLines.join('\r\n'), 'utf8');

    const psExe = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe'
    );
    let spawnError: Error | null = null;
    const child = spawn(
      'cmd.exe',
      [
        '/d',
        '/s',
        '/c',
        `start "" /MIN "${psExe}" -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "${scriptPath}"`,
      ],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }
    );
    child.on('error', (err) => {
      spawnError = err;
    });
    child.unref();

    // Wait up to 12 seconds for PowerShell updater script to confirm it started before quitting
    let confirmed = false;
    for (let i = 0; i < 120; i++) {
      if (spawnError) {
        throw spawnError;
      }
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
    onProgress({ status: 'error', percent: 0, message });
    return { ok: false, error: message };
  }
}
