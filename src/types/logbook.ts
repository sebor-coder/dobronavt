export type DroidNameOption = 'Орби' | 'Пикс' | 'Люми';

export interface CaptainProfile {
  captainName: string;
  droidName: DroidNameOption;
  createdAt: string;
  onboardingSeen: boolean;
  rankTitle: 'Капитан' | 'Старший Капитан' | 'Мастер Космоса';
}

export interface LogbookEntry {
  bodyId: string;
  firstVisitedAt: string;
  lastVisitedAt: string;
  visitCount: number;
  earnedStampIds: string[];
  unlockedFactCardIds: string[];
  deepCardOpened: boolean;
  inspectedLayerIds: string[];
  discoveredWhatIfIds: string[];
  records: Record<string, number | string>;
}

export interface DailyDiscoveryItem {
  id: string;
  bodyId: string;
  label: string;
  iconKey: string;
  timestamp: string;
}

export type RestRitualPhase =
  | 'inactive'
  | 'warning'
  | 'choose_discovery'
  | 'sleeping';

export type LogbookTab = 'stamps' | 'cards' | 'compare' | 'records';

export type ActiveView =
  | 'onboarding'
  | 'map'
  | 'object'
  | 'lab'
  | 'logbook'
  | 'hyperjump'
  | 'parent';
