import type { LanguageId } from '../types/chess';
import { ADVANCED_CHAPTERS_EN, ADVANCED_CHAPTERS_NL } from './help/chaptersAdvanced';
import { CORE_CHAPTERS_EN, CORE_CHAPTERS_NL } from './help/chaptersCore';
import { TRAINING_CHAPTERS_EN, TRAINING_CHAPTERS_NL } from './help/chaptersTraining';
import type { HelpChapter } from './help/types';

export type {
  HelpAudience,
  HelpBlockAudience,
  HelpChapter,
  HelpChapterGroup,
  HelpControlEntry,
  HelpDiagramId,
  HelpSectionBlock,
  HelpWorkflowStep,
} from './help/types';

export const HELP_MANUAL_CHAPTERS: Record<LanguageId, HelpChapter[]> = {
  en: [...CORE_CHAPTERS_EN, ...TRAINING_CHAPTERS_EN, ...ADVANCED_CHAPTERS_EN],
  nl: [...CORE_CHAPTERS_NL, ...TRAINING_CHAPTERS_NL, ...ADVANCED_CHAPTERS_NL],
};
