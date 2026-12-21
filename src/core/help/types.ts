export type HelpAudience = 'all' | 'beginner' | 'advanced' | 'technical';
export type HelpBlockAudience = 'beginner' | 'advanced' | 'technical';

export type HelpChapterGroup =
  | 'start'
  | 'workbench'
  | 'analysis'
  | 'prep'
  | 'play'
  | 'system';

export type HelpDiagramId =
  | 'workbench-topology'
  | 'topbar-annotated'
  | 'board-controls-annotated'
  | 'movetree-annotated'
  | 'fsrs6-flow'
  | 'shamata-json-pipeline'
  | 'shdb-v3-architecture'
  | 'drill360-mix'
  | 'broadcast-drama-triage'
  | 'lichess-bot-pipeline';

export interface HelpControlEntry {
  /** Exact visible label or icon name of the button, toggle, input, or dropdown. */
  name: string;
  /** Optional keyboard shortcut (e.g. "Ctrl+S", "F11", "W"). */
  shortcut?: string;
  /** Default value and/or valid range (e.g. "600 ms (100–4000)"). */
  defaultRange?: string;
  /** Exhaustive description of what the control does under the hood. */
  description: string;
  /** Concrete guidance on when and how to use it effectively. */
  bestPractice?: string;
}

export interface HelpWorkflowStep {
  title: string;
  detail: string;
  shortcut?: string;
}

export interface HelpSectionBlock {
  heading: string;
  audience?: HelpBlockAudience;
  paragraphs?: string[];
  bullets?: Array<{ lead: string; detail: string }>;
  controls?: HelpControlEntry[];
  steps?: HelpWorkflowStep[];
  diagram?: {
    id: HelpDiagramId;
    caption: string;
  };
  code?: {
    title: string;
    language: string;
    snippet: string;
  };
  tip?: string;
  warning?: string;
  technicalNote?: string;
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface HelpChapter {
  id: string;
  group: HelpChapterGroup;
  title: string;
  subtitle: string;
  badge?: string;
  blocks: HelpSectionBlock[];
}
