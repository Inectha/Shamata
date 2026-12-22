import React from 'react';
import type { EBoardAnnouncement } from '../../hooks/useEBoardController';

export interface EBoardLiveAnnouncerProps {
  announcement: EBoardAnnouncement | null;
  lastSpokenMoveId: string | null;
}

/**
 * Permanent sr-only dual-channel live region mounted outside collapsing action bars.
 * Deduplicates against Web Speech TTS so screen readers never double-announce moves.
 */
export const EBoardLiveAnnouncer: React.FC<EBoardLiveAnnouncerProps> = ({
  announcement,
  lastSpokenMoveId,
}) => {
  const shouldSuppressForTts = Boolean(
    announcement && (announcement.spokenByTts || announcement.id === lastSpokenMoveId)
  );
  const politeText =
    announcement && !shouldSuppressForTts && announcement.politeness === 'polite'
      ? announcement.text
      : '';
  const assertiveText =
    announcement && !shouldSuppressForTts && announcement.politeness === 'assertive'
      ? announcement.text
      : '';

  return (
    <div data-testid="eboard-live-announcer" className="sr-only">
      <div aria-live="polite" aria-atomic="true">
        {politeText}
      </div>
      <div aria-live="assertive" aria-atomic="true">
        {assertiveText}
      </div>
    </div>
  );
};
