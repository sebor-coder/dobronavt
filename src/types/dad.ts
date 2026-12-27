import type { InterestBranch } from './celestial';

export interface DadMessageSpec {
  id: string;
  targetBodyId: string | 'welcome' | 'general';
  title: string;
  recordedAt: string;
  durationSec: number;
  sourceType: 'bundled_file' | 'indexeddb_blob';
  storageKey: string;
  transcript?: string;
  listenedAt?: string;
}

export interface DadPromptSpec {
  id: string;
  branch: InterestBranch;
  bodyId?: string;
  title: string;
  description: string;
  safetyNote?: string;
  category: 'experiment' | 'observe' | 'discuss' | 'media_format';
}
