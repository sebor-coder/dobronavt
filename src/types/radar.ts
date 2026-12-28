import type { InterestBranch } from './celestial';

export type RadarEventType =
  | 'object_open'
  | 'cutaway_layer_tap'
  | 'lab_experiment_run'
  | 'what_if_discovery'
  | 'lab_core_stamp'
  | 'fact_card_read'
  | 'deep_card_read'
  | 'journal_compare_use'
  | 'voluntary_revisit'
  | 'dad_prompt_like';

export type BranchScores = Record<InterestBranch, number>;

export interface RadarSessionRecord {
  sessionId: string;
  startedAt: string;
  scores: BranchScores;
}

export interface RadarEventInput {
  type: RadarEventType;
  bodyId: string;
  branch: InterestBranch;
  secondaryBranch?: InterestBranch;
  dedupeKey?: string;
  dwellMs?: number;
}

export interface DadConfirmedSpark {
  id: string;
  branch: InterestBranch;
  note?: string;
  confirmedAt: string;
}

export interface InterestRadarState {
  allTime: BranchScores;
  recentSessions: RadarSessionRecord[];
  recent: BranchScores;
  depthScore: BranchScores;
  seenEvents: Record<string, true>;
  visitExperimentCounts: Record<string, number>;
  lastEventAtByKey: Record<string, number>;
  dadConfirmedSparks: DadConfirmedSpark[];
  totalSessionsCount?: number;
}

export interface InterestRadarSnapshot {
  status: 'insufficient_data' | 'ready';
  weightedScores: BranchScores;
  sharePct: BranchScores;
  depthScore: BranchScores;
  totalWeighted: number;
  sparkBranch: InterestBranch | null;
  isBalancedExplorer: boolean;
  unexploredBranches: InterestBranch[];
  summaryText: string;
}
