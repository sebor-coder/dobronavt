import type { ComponentType } from 'react';
import type { CelestialBodySpec, InterestBranch } from './celestial';
import type { RadarEventInput } from './radar';

export type OrbiMood =
  | 'idle'
  | 'curious'
  | 'happy'
  | 'amazed'
  | 'thinking'
  | 'dad-transmission'
  | 'sleeping';

export interface MiniLabRuntimeApi {
  body: CelestialBodySpec;
  captainName: string;
  droidName: string;
  reducedMotion: boolean;
  sayOrbi: (text: string, mood?: OrbiMood, voiceId?: string, audioUrl?: string) => void;
  trackRadar: (event: Omit<RadarEventInput, 'bodyId' | 'branch'>) => void;
  awardStamp: (stampId: string, opts?: { delayMs?: number }) => void;
  unlockFactCard: (cardId: string) => void;
  updateRecord: (recordKey: string, value: number | string, mode?: 'max' | 'min' | 'set') => void;
  addDailyDiscovery: (label: string, iconKey: string) => void;
  playSfx: (sfxId: string) => void;
  setActivityBusy: (busy: boolean) => void;
}

export interface MiniLabSceneProps {
  api: MiniLabRuntimeApi;
  labState: Record<string, unknown>;
  patchLabState: (partial: Record<string, unknown>) => void;
}

export interface MiniLabHudProps extends MiniLabSceneProps {
  onExitToMap: () => void;
  onExitToObject: () => void;
  onOpenLogbook: () => void;
  onToggleCutaway?: () => void;
  isCutawayOpen?: boolean;
}

export interface MiniLabModule {
  id: string;
  bodyId: string;
  branch: InterestBranch;
  title: string;
  has3DCutaway: boolean;
  loadScene: () => Promise<{ default: ComponentType<MiniLabSceneProps> }>;
  loadHud: () => Promise<{ default: ComponentType<MiniLabHudProps> }>;
  initialState?: Record<string, unknown>;
  recordKeys: string[];
}
