export type PwaCacheMode = 'wifi_first' | 'offline_full';

export interface AudioChannelSettings {
  masterMuted: boolean;
  sfxVolume: number;
  ambientVolume: number;
  voiceVolume: number;
  textOnlyMode: boolean;
}

export interface ParentSettings {
  gentleBreakMinutes: null | 15 | 20;
  audio: AudioChannelSettings;
  pwaCacheMode: PwaCacheMode;
  reducedMotionOverride: 'system' | 'on' | 'off';
  lowPowerGraphics: boolean;
  showHyperjumpProgress: boolean;
  parentalGateVersion: number;
}
