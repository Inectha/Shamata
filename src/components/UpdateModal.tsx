import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type { LanguageId } from '../types/chess';

export type UpdateInfo = Awaited<
  ReturnType<NonNullable<Window['shamata']>['updaterCheck']>
>;

interface UpdateModalProps {
  open: boolean;
  lang: LanguageId;
  initialInfo: UpdateInfo | null;
  onClose: () => void;
  onUpdateInfoChange: (info: UpdateInfo) => void;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  lang,
  initialInfo,
  onClose,
  onUpdateInfoChange,
}) => {
  const isNl = lang === 'nl';
  const [info, setInfo] = useState<UpdateInfo | null>(initialInfo);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<{
    status: string;
    percent: number;
    message: string;
  } | null>(null);
  const [installError, setInstallError] = useState<string | null>(null);

  useEffect(() => {
    setInfo(initialInfo);
  }, [initialInfo]);

  useEffect(() => {
    if (!open || !window.shamata?.onUpdaterProgress) return;
    return window.shamata.onUpdaterProgress((prog) => {
      setProgress(prog);
      if (prog.status === 'error') {
        setInstalling(false);
        setInstallError(prog.message);
      }
    });
  }, [open]);

  const handleCheck = async () => {
    if (!window.shamata?.updaterCheck) return;
    setChecking(true);
    setInstallError(null);
    try {
      const res = await window.shamata.updaterCheck();
      setInfo(res);
      onUpdateInfoChange(res);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (open && !info && !checking) {
      void handleCheck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleInstall = async () => {
    if (!window.shamata?.updaterInstall || !info?.downloadUrl || !info?.assetName) return;
    setInstalling(true);
    setInstallError(null);
    setProgress({
      status: 'downloading',
      percent: 0,
      message: isNl ? 'Update downloaden...' : 'Downloading update...',
    });
    const res = await window.shamata.updaterInstall({
      downloadUrl: info.downloadUrl,
      assetName: info.assetName,
    });
    if (!res.ok) {
      setInstalling(false);
      setInstallError(res.error || (isNl ? 'Update mislukt.' : 'Update failed.'));
    }
  };

  const canAutoInstall = Boolean(
    info?.updateAvailable &&
      info?.downloadUrl &&
      info?.assetName &&
      info?.isPackaged &&
      info?.platformSupported
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !installing) onClose();
      }}
    >
      <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-sh-accent-text" />
            <h2 className="text-sm font-semibold tracking-wide">
              {isNl ? 'Shamata Software-update' : 'Shamata Software Update'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={installing}
            className="rounded p-1 text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {checking && !info ? (
            <div className="flex items-center gap-2.5 py-6 text-[var(--sh-text-secondary)]">
              <RefreshCw className="h-4 w-4 animate-spin text-sh-accent-text" />
              <span>
                {isNl ? 'Controleren op nieuwe versies op GitHub...' : 'Checking GitHub for updates...'}
              </span>
            </div>
          ) : info ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-3">
                  <div className="text-[10px] font-semibold text-[var(--sh-text-muted)] uppercase">
                    {isNl ? 'Huidige versie' : 'Current Version'}
                  </div>
                  <div className="mt-1 font-mono text-base font-bold text-[var(--sh-text-primary)]">
                    v{info.currentVersion}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-3">
                  <div className="text-[10px] font-semibold text-[var(--sh-text-muted)] uppercase">
                    {isNl ? 'Nieuwste versie' : 'Latest Version'}
                  </div>
                  <div className="mt-1 flex items-center gap-2 font-mono text-base font-bold text-[#EBC288]">
                    <span>v{info.latestVersion}</span>
                    {info.updateAvailable ? (
                      <span className="rounded-[2px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[var(--sh-accent-text,#9A6C2B)] uppercase">
                        {isNl ? 'Nieuw' : 'New'}
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {info.error ? (
                <div className="flex items-start gap-2 rounded-[3px] border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] p-3 text-[var(--sh-status-danger)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-semibold">
                      {isNl ? 'Kan updateserver niet bereiken' : 'Could not reach update server'}
                    </div>
                    <div className="mt-0.5 text-[11px] opacity-90">{info.error}</div>
                  </div>
                </div>
              ) : info.updateAvailable ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-[var(--sh-text-secondary)]">
                    <span className="font-semibold text-[var(--sh-text-primary)]">{info.releaseName}</span>
                    {info.assetSize ? (
                      <span className="font-mono text-[var(--sh-text-muted)]">{formatBytes(info.assetSize)}</span>
                    ) : null}
                  </div>
                  {info.releaseNotes ? (
                    <div className="max-h-44 overflow-y-auto rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-3 whitespace-pre-wrap text-[11.5px] leading-relaxed text-[var(--sh-text-secondary)]">
                      {info.releaseNotes}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="flex items-center gap-2.5 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] p-3 text-[var(--sh-text-primary)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--sh-accent-text,#9A6C2B)]" />
                  <span>
                    {isNl
                      ? 'Je gebruikt al de nieuwste versie van Shamata.'
                      : 'You are already running the latest version of Shamata.'}
                  </span>
                </div>
              )}

              {info.updateAvailable && !info.isPackaged && (
                <div className="rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-2.5 text-[11px] text-[var(--sh-text-secondary)]">
                  {isNl
                    ? 'Automatisch installeren is alleen beschikbaar in de gebouwde app (Shamata.exe), niet in de ontwikkelomgeving.'
                    : 'Automatic in-app installation is only available in the packaged app (Shamata.exe), not in dev mode.'}
                </div>
              )}

              {progress && (
                <div className="space-y-1.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#EBC288]">{progress.message}</span>
                    <span className="font-mono text-[var(--sh-text-muted)]">{progress.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-[1px] bg-[var(--sh-bg-elevated)]">
                    <div
                      className="h-full rounded-[1px] bg-[var(--sh-accent-text,#9A6C2B)] transition-all duration-200"
                      style={{ width: `${Math.max(4, progress.percent)}%` }}
                    />
                  </div>
                </div>
              )}

              {installError && (
                <div className="flex items-start gap-2 rounded-[3px] border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] p-2.5 text-[11px] text-[var(--sh-status-danger)]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{installError}</span>
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCheck}
              disabled={checking || installing}
              className="flex items-center gap-1.5 rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--sh-text-secondary)] transition hover:border-[#C99A5B]/60 hover:text-[var(--sh-text-primary)] disabled:opacity-40"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{isNl ? 'Opnieuw controleren' : 'Check Again'}</span>
            </button>
            {info?.htmlUrl && (
              <button
                type="button"
                onClick={() => window.shamata?.updaterOpenReleasePage(info.htmlUrl)}
                className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs text-[var(--sh-text-muted)] transition hover:text-[var(--sh-text-primary)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>GitHub</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {canAutoInstall && (
              <button
                type="button"
                onClick={handleInstall}
                disabled={installing}
                className="flex items-center gap-1.5 rounded-md bg-[#C99A5B] px-3.5 py-1.5 text-xs font-semibold text-[#161514] transition hover:bg-[#D8AC6E] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {installing
                    ? isNl
                      ? 'Bezig met updaten...'
                      : 'Updating...'
                    : isNl
                      ? 'Download & Installeer'
                      : 'Download & Install'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
