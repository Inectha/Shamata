import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatMoveSpeechText } from '../moveSpeech';
import {
  SPEECH_AFTER_SOUND_CUE_MS,
  SPEECH_CANCEL_STAGGER_MS,
  SPEECH_WATCHDOG_MS,
  SpeechFeedbackEngine,
  getActiveSpeechUtteranceCount,
  type SpeechSynthesisLike,
  type SpeechUtteranceLike,
} from '../speechFeedback';

describe('Move Speech Formatting & SpeechFeedbackEngine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('formats EN and NL SAN & UCI moves with B 4 spacing, NATO phonetic opt-in, and NL neuter grammar', () => {
    // "B 4" coordinate spacing
    expect(formatMoveSpeechText('b4', 'b2b4', 'w', { lang: 'en' })).toBe('White B 4');
    expect(formatMoveSpeechText('Nb4+', 'c6b4', 'b', { lang: 'en' })).toBe(
      'Black knight B 4, check'
    );

    // NL neuter ("wit paard" / "zwart paard" vs "witte dame" / "zwarte loper")
    expect(formatMoveSpeechText('Nf3', 'g1f3', 'w', { lang: 'nl' })).toBe('wit paard F 3');
    expect(formatMoveSpeechText('Nc6', 'b8c6', 'b', { lang: 'nl' })).toBe('zwart paard C 6');
    expect(formatMoveSpeechText('Qd4', 'd1d4', 'w', { lang: 'nl' })).toBe('witte dame D 4');
    expect(formatMoveSpeechText('Bxf7#', 'c4f7', 'b', { lang: 'nl' })).toBe(
      'zwarte loper slaat F 7, schaakmat'
    );

    // Castling & promotions
    expect(formatMoveSpeechText('O-O', 'e1g1', 'w', { lang: 'en' })).toBe(
      'White castles kingside'
    );
    expect(formatMoveSpeechText('O-O-O', 'e8c8', 'b', { lang: 'nl' })).toBe(
      'Zwart rokeert lang'
    );
    expect(formatMoveSpeechText('e8=Q', 'e7e8q', 'w', { lang: 'en' })).toBe(
      'White E 8 promotes to queen'
    );
    expect(formatMoveSpeechText('exd8=N', 'e7d8n', 'w', { lang: 'nl' })).toBe(
      'Wit E slaat D 8 promoveert tot paard'
    );

    // NATO phonetic opt-in
    expect(
      formatMoveSpeechText('Nb4', 'c6b4', 'w', { lang: 'en', natoPhonetic: true })
    ).toBe('White knight Bravo 4');
    expect(
      formatMoveSpeechText('e4', 'e2e4', 'w', { lang: 'nl', natoPhonetic: true })
    ).toBe('Wit Echo 4');

    // UCI fallback when SAN is absent/unrecognized
    expect(formatMoveSpeechText('', 'g1f3', 'w', { lang: 'en' })).toBe('White G 1 to F 3');
    expect(formatMoveSpeechText('', 'e7e8q', 'w', { lang: 'nl' })).toBe(
      'Wit E 7 naar E 8 promoveert tot dame'
    );
  });

  it('suppresses embedded engine eval spoilers when evalSpoilerLocked is true', () => {
    expect(
      formatMoveSpeechText('Nf3 (+1.45)', 'g1f3', 'w', {
        lang: 'en',
        evalSpoilerLocked: true,
      })
    ).toBe('White knight F 3');

    expect(
      formatMoveSpeechText('e4 [-0.80] eval:+1.2', 'e2e4', 'w', {
        lang: 'nl',
        evalSpoilerLocked: true,
      })
    ).toBe('Wit E 4');

    expect(
      formatMoveSpeechText('Qh5 (#2)', 'd1h5', 'w', {
        lang: 'en',
        evalSpoilerLocked: true,
      })
    ).toBe('White queen H 5');
  });

  it('manages cancel()+40ms stagger, 120ms after-sound delay, GC utterance retention, 4000ms watchdog, NL->EN fallback, and beforeunload cancel', () => {
    let spoken: SpeechUtteranceLike[] = [];
    let availableVoices = [{ lang: 'en-US', name: 'English' }];
    const cancelSpy = vi.fn();
    const speakSpy = vi.fn((u: SpeechUtteranceLike) => {
      spoken.push(u);
    });

    const synth: SpeechSynthesisLike = {
      cancel: cancelSpy,
      speak: speakSpy,
      getVoices: () => availableVoices,
    };

    const windowListeners = new Map<string, Set<() => void>>();
    const origWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        addEventListener: (type: string, cb: () => void) => {
          if (!windowListeners.has(type)) windowListeners.set(type, new Set());
          windowListeners.get(type)!.add(cb);
        },
        removeEventListener: (type: string, cb: () => void) => {
          windowListeners.get(type)?.delete(cb);
        },
      },
    });

    try {
      const engine = new SpeechFeedbackEngine({ speechSynthesis: synth });
      const onDone1 = vi.fn();

      // NL requested without NL voice -> falls back to EN voice
      engine.speak('Wit E 4', { lang: 'nl', afterSoundCue: false, onDone: onDone1 });
      expect(cancelSpy).toHaveBeenCalledTimes(1);
      expect(speakSpy).not.toHaveBeenCalled();

      vi.advanceTimersByTime(SPEECH_CANCEL_STAGGER_MS - 1);
      expect(speakSpy).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(speakSpy).toHaveBeenCalledTimes(1);
      expect(spoken[0].lang).toBe('en-US');
      expect(getActiveSpeechUtteranceCount()).toBe(1);

      // Watchdog clears stuck utterance after 4000ms
      vi.advanceTimersByTime(SPEECH_WATCHDOG_MS);
      expect(getActiveSpeechUtteranceCount()).toBe(0);
      expect(onDone1).toHaveBeenCalledTimes(1);
      expect(cancelSpy).toHaveBeenCalledTimes(2);

      // afterSoundCue uses 120ms delay, and NL voice is selected when available
      expect(engine.hasVoiceForLang('nl')).toBe(false);
      expect(engine.hasVoiceForLang('en')).toBe(true);
      availableVoices = [
        { lang: 'en-US', name: 'English' },
        { lang: 'nl-NL', name: 'Dutch' },
      ];
      expect(engine.hasVoiceForLang('nl')).toBe(true);
      const onDone2 = vi.fn();
      engine.speak('wit paard F 3', { lang: 'nl', afterSoundCue: true, onDone: onDone2 });
      vi.advanceTimersByTime(SPEECH_AFTER_SOUND_CUE_MS - 1);
      expect(speakSpy).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1);
      expect(speakSpy).toHaveBeenCalledTimes(2);
      expect(spoken[1].lang).toBe('nl-NL');
      expect(getActiveSpeechUtteranceCount()).toBe(1);

      // beforeunload cancels active speech and releases GC retention
      for (const cb of windowListeners.get('beforeunload') ?? []) {
        cb();
      }
      expect(getActiveSpeechUtteranceCount()).toBe(0);

      // Normal onend releases retention and invokes onDone
      const onDone3 = vi.fn();
      engine.speak('White E 4', { lang: 'en', onDone: onDone3 });
      vi.advanceTimersByTime(SPEECH_CANCEL_STAGGER_MS);
      expect(getActiveSpeechUtteranceCount()).toBe(1);
      spoken[2].onend?.({});
      expect(getActiveSpeechUtteranceCount()).toBe(0);
      expect(onDone3).toHaveBeenCalledTimes(1);

      engine.dispose();
      expect(windowListeners.get('beforeunload')?.size ?? 0).toBe(0);
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: origWindow });
    }
  });
});
