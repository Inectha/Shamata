import {
  accumulateActiveThinkInterval,
  type AutoGradeDecision,
  type FsrsCardState,
  type FsrsRating,
} from '../core/repertoireFsrs';
import type { SrsCardProgress } from '../core/repertoireSrs';

export { accumulateActiveThinkInterval };

export interface FsrsOverrideBanner {
  cardKey: string;
  autoRating: FsrsRating;
  reasonCode: AutoGradeDecision['reasonCode'];
  previousEntrySnapshot?: SrsCardProgress;
  overridden?: boolean;
}

export function ensureFsrsCardStateSafe(
  fn: (cardKey: string, entry: SrsCardProgress | undefined, nowMs: number) => FsrsCardState,
  cardKey: string,
  entry: SrsCardProgress | undefined,
  nowMs: number
): FsrsCardState {
  return fn(cardKey, entry, nowMs);
}
