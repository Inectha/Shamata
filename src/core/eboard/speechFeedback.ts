export const SPEECH_CANCEL_STAGGER_MS = 40;
export const SPEECH_AFTER_SOUND_CUE_MS = 120;
export const SPEECH_WATCHDOG_MS = 4000;

export interface SpeechVoiceLike {
  lang: string;
  name?: string;
  default?: boolean;
}

export interface SpeechUtteranceLike {
  text: string;
  lang: string;
  rate: number;
  voice: SpeechVoiceLike | null;
  onend: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

export interface SpeechSynthesisLike {
  cancel(): void;
  speak(utterance: SpeechUtteranceLike): void;
  getVoices(): SpeechVoiceLike[];
}

export interface SpeechFeedbackDeps {
  speechSynthesis?: SpeechSynthesisLike | null;
  createUtterance?: (text: string) => SpeechUtteranceLike;
}

/**
 * Module-level retention set prevents Chromium from garbage-collecting
 * active SpeechSynthesisUtterance instances before `onend` fires.
 */
const activeUtterances = new Set<SpeechUtteranceLike>();

export function getActiveSpeechUtteranceCount(): number {
  return activeUtterances.size;
}

function defaultCreateUtterance(text: string): SpeechUtteranceLike {
  if (typeof SpeechSynthesisUtterance !== 'undefined') {
    return new SpeechSynthesisUtterance(text) as unknown as SpeechUtteranceLike;
  }
  return {
    text,
    lang: 'en-US',
    rate: 1,
    voice: null,
    onend: null,
    onerror: null,
  };
}

function resolveVoiceAndLang(
  voices: SpeechVoiceLike[],
  requestedLang: 'en' | 'nl'
): { voice: SpeechVoiceLike | null; langTag: string } {
  const nlVoice = voices.find((v) => v.lang.toLowerCase().startsWith('nl')) ?? null;
  const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en')) ?? null;

  if (requestedLang === 'nl') {
    if (nlVoice) {
      return { voice: nlVoice, langTag: nlVoice.lang || 'nl-NL' };
    }
    // NL -> EN voice fallback when Dutch TTS voice is unavailable
    return { voice: enVoice, langTag: enVoice?.lang || 'en-US' };
  }

  return { voice: enVoice, langTag: enVoice?.lang || 'en-US' };
}

export class SpeechFeedbackEngine {
  private readonly synth: SpeechSynthesisLike | null;
  private readonly createUtterance: (text: string) => SpeechUtteranceLike;
  private staggerTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private currentUtterance: SpeechUtteranceLike | null = null;
  private currentOnDone: (() => void) | undefined;
  private disposed = false;

  private readonly handleBeforeUnload = (): void => {
    this.cancel();
  };

  constructor(deps?: SpeechFeedbackDeps | SpeechSynthesisLike | null) {
    if (deps && 'speak' in deps && 'cancel' in deps) {
      this.synth = deps;
      this.createUtterance = defaultCreateUtterance;
    } else if (deps && ('speechSynthesis' in deps || 'createUtterance' in deps)) {
      this.synth =
        deps.speechSynthesis !== undefined
          ? deps.speechSynthesis
          : typeof window !== 'undefined' && 'speechSynthesis' in window
            ? (window.speechSynthesis as unknown as SpeechSynthesisLike)
            : null;
      this.createUtterance = deps.createUtterance ?? defaultCreateUtterance;
    } else {
      this.synth =
        typeof window !== 'undefined' && 'speechSynthesis' in window
          ? (window.speechSynthesis as unknown as SpeechSynthesisLike)
          : null;
      this.createUtterance = defaultCreateUtterance;
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('beforeunload', this.handleBeforeUnload);
    }
  }

  hasVoiceForLang(lang: 'en' | 'nl'): boolean {
    if (!this.synth) return false;
    try {
      const voices = this.synth.getVoices?.() ?? [];
      return voices.some((v) => v.lang.toLowerCase().startsWith(lang));
    } catch {
      return false;
    }
  }

  speak(
    text: string,
    options: {
      lang: 'en' | 'nl';
      rate?: number;
      afterSoundCue?: boolean;
      onDone?: () => void;
    }
  ): void {
    if (this.disposed) return;
    const trimmed = text.trim();
    if (!trimmed) {
      options.onDone?.();
      return;
    }
    if (!this.synth) {
      options.onDone?.();
      return;
    }

    this.cancel();

    const delayMs = options.afterSoundCue
      ? SPEECH_AFTER_SOUND_CUE_MS
      : SPEECH_CANCEL_STAGGER_MS;

    this.currentOnDone = options.onDone;

    this.staggerTimer = setTimeout(() => {
      this.staggerTimer = null;
      if (this.disposed || !this.synth) return;

      const utterance = this.createUtterance(trimmed);
      const voices = this.synth.getVoices?.() ?? [];
      const { voice, langTag } = resolveVoiceAndLang(voices, options.lang);
      utterance.lang = langTag;
      utterance.voice = voice;
      utterance.rate =
        typeof options.rate === 'number'
          ? Math.max(0.5, Math.min(2.0, options.rate))
          : 1.0;

      const finalize = () => {
        if (this.watchdogTimer) {
          clearTimeout(this.watchdogTimer);
          this.watchdogTimer = null;
        }
        activeUtterances.delete(utterance);
        if (this.currentUtterance === utterance) {
          this.currentUtterance = null;
          const cb = this.currentOnDone;
          this.currentOnDone = undefined;
          cb?.();
        }
      };

      utterance.onend = finalize;
      utterance.onerror = finalize;

      this.currentUtterance = utterance;
      activeUtterances.add(utterance);

      this.watchdogTimer = setTimeout(() => {
        this.watchdogTimer = null;
        try {
          this.synth?.cancel();
        } catch {
          // ignore synth cancel error
        }
        finalize();
      }, SPEECH_WATCHDOG_MS);

      try {
        this.synth.speak(utterance);
      } catch {
        finalize();
      }
    }, delayMs);
  }

  cancel(): void {
    if (this.staggerTimer) {
      clearTimeout(this.staggerTimer);
      this.staggerTimer = null;
    }
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.currentUtterance) {
      activeUtterances.delete(this.currentUtterance);
      this.currentUtterance.onend = null;
      this.currentUtterance.onerror = null;
      this.currentUtterance = null;
    }
    this.currentOnDone = undefined;
    try {
      this.synth?.cancel();
    } catch {
      // ignore cancel errors
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancel();
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
    }
  }
}
