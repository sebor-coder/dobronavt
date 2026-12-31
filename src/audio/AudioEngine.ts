import { ORBI_VOICE_FILES } from '@/data/orbiVoiceManifest';
import { useAppStore } from '@/store/useAppStore';
import type { DadMessageSpec, OrbiMood } from '@/types';
import { getDadAudioBlob } from './dadMessageStore';
import { playOrbiMood as synthOrbiMood, playSfxById } from './sfxSynth';
import {
  getCurrentVoiceKey,
  isVoicePlaying,
  playBlobOrUrl,
  setVoiceMuted,
  setVoiceVolume,
  stopVoice as stopVoicePlayer,
  subscribeVoiceState,
  unlockMediaElement,
} from './voicePlayer';

export type AmbientMood =
  | 'map'
  | 'earth-iss'
  | 'moon'
  | 'sun'
  | 'mars'
  | 'mercury'
  | 'venus'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'
  | 'black-hole'
  | 'nebula'
  | 'exoplanet'
  | 'galaxy'
  | 'sleep';

export interface PlayOrbiVoiceOptions {
  /** True when user explicitly tapped "Слушать" / "Повторить" (bypasses textOnlyMode). */
  manual?: boolean;
  /** Skip the intro chirp before speech (defaults to true for routine reactions). */
  skipChirp?: boolean;
}

export interface AudioLogEntry {
  ts: number;
  event: 'play' | 'stop' | 'cut' | 'end';
  key: string | null;
}

interface AmbientProfile {
  baseHz: number;
  fifthMultiplier: number;
  filterHz: number;
  filterQ: number;
  lfoHz: number;
  lfoDepthHz: number;
  gainScale: number;
}

const AMBIENT_PROFILES: Record<AmbientMood, AmbientProfile> = {
  map: {
    baseHz: 110,
    fifthMultiplier: 1.5,
    filterHz: 520,
    filterQ: 0.7,
    lfoHz: 0.07,
    lfoDepthHz: 140,
    gainScale: 0.14,
  },
  'earth-iss': {
    baseHz: 130.81,
    fifthMultiplier: 1.498,
    filterHz: 620,
    filterQ: 0.75,
    lfoHz: 0.085,
    lfoDepthHz: 160,
    gainScale: 0.13,
  },
  moon: {
    baseHz: 98.0,
    fifthMultiplier: 1.5,
    filterHz: 360,
    filterQ: 0.65,
    lfoHz: 0.055,
    lfoDepthHz: 95,
    gainScale: 0.12,
  },
  sun: {
    baseHz: 146.83,
    fifthMultiplier: 1.5,
    filterHz: 740,
    filterQ: 0.8,
    lfoHz: 0.09,
    lfoDepthHz: 185,
    gainScale: 0.13,
  },
  mars: {
    baseHz: 103.83,
    fifthMultiplier: 1.498,
    filterHz: 460,
    filterQ: 1.05,
    lfoHz: 0.065,
    lfoDepthHz: 130,
    gainScale: 0.12,
  },
  mercury: {
    baseHz: 138.59,
    fifthMultiplier: 1.5,
    filterHz: 680,
    filterQ: 0.9,
    lfoHz: 0.1,
    lfoDepthHz: 150,
    gainScale: 0.11,
  },
  venus: {
    baseHz: 123.47,
    fifthMultiplier: 1.498,
    filterHz: 540,
    filterQ: 1.0,
    lfoHz: 0.07,
    lfoDepthHz: 140,
    gainScale: 0.12,
  },
  jupiter: {
    baseHz: 82.41,
    fifthMultiplier: 1.5,
    filterHz: 400,
    filterQ: 0.85,
    lfoHz: 0.06,
    lfoDepthHz: 110,
    gainScale: 0.14,
  },
  saturn: {
    baseHz: 92.5,
    fifthMultiplier: 1.5,
    filterHz: 480,
    filterQ: 0.75,
    lfoHz: 0.05,
    lfoDepthHz: 120,
    gainScale: 0.13,
  },
  uranus: {
    baseHz: 116.54,
    fifthMultiplier: 1.5,
    filterHz: 620,
    filterQ: 0.65,
    lfoHz: 0.055,
    lfoDepthHz: 90,
    gainScale: 0.11,
  },
  neptune: {
    baseHz: 73.42,
    fifthMultiplier: 1.5,
    filterHz: 340,
    filterQ: 0.8,
    lfoHz: 0.08,
    lfoDepthHz: 130,
    gainScale: 0.12,
  },
  'black-hole': {
    baseHz: 65.41,
    fifthMultiplier: 1.498,
    filterHz: 260,
    filterQ: 1.15,
    lfoHz: 0.04,
    lfoDepthHz: 75,
    gainScale: 0.14,
  },
  nebula: {
    baseHz: 130.81,
    fifthMultiplier: 1.5,
    filterHz: 720,
    filterQ: 0.65,
    lfoHz: 0.06,
    lfoDepthHz: 180,
    gainScale: 0.12,
  },
  exoplanet: {
    baseHz: 146.83,
    fifthMultiplier: 1.5,
    filterHz: 640,
    filterQ: 0.7,
    lfoHz: 0.075,
    lfoDepthHz: 140,
    gainScale: 0.11,
  },
  galaxy: {
    baseHz: 110,
    fifthMultiplier: 1.5,
    filterHz: 680,
    filterQ: 0.65,
    lfoHz: 0.045,
    lfoDepthHz: 150,
    gainScale: 0.13,
  },
  sleep: {
    baseHz: 87.31,
    fifthMultiplier: 1.5,
    filterHz: 290,
    filterQ: 0.55,
    lfoHz: 0.045,
    lfoDepthHz: 55,
    gainScale: 0.09,
  },
};

const DUCK_VOICE_AMB_GAIN = 0.316; // ~ -10 dB
const DUCK_VOICE_SFX_GAIN = 0.32; // ~ -10 dB (never drowns Orbi speech!)
const DUCK_DAD_AMB_GAIN = 0.2; // ~ -14 dB
const DUCK_DAD_SFX_GAIN = 0.18; // ~ -15 dB
const INTRO_CHIRP_GAIN_SCALE = 0.26;
const INTRO_CHIRP_DELAY_MS = 70;
const DAD_CHIME_DELAY_MS = 580;
const MAX_BUFFER_CACHE = 24;
const MAX_AUDIO_LOG = 100;

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
  __dobronavtAudioLog?: AudioLogEntry[];
};

type NavigatorWithAudioSession = Navigator & {
  audioSession?: { type?: string };
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function resolveBundledUrl(storageKey: string): string {
  if (/^(https?:|blob:|data:)/i.test(storageKey)) return storageKey;
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${storageKey.replace(/^\//, '')}`;
}

function pushAudioLog(event: AudioLogEntry['event'], key: string | null): void {
  if (typeof window === 'undefined') return;
  const win = window as WindowWithWebkitAudio;
  if (!win.__dobronavtAudioLog) {
    win.__dobronavtAudioLog = [];
  }
  win.__dobronavtAudioLog.push({
    ts: Math.round(performance.now()),
    event,
    key,
  });
  if (win.__dobronavtAudioLog.length > MAX_AUDIO_LOG) {
    win.__dobronavtAudioLog.splice(0, win.__dobronavtAudioLog.length - MAX_AUDIO_LOG);
  }
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxDuckGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientDuckGain: GainNode | null = null;
  private voiceVolumeGain: GainNode | null = null;
  private voiceFadeGain: GainNode | null = null;

  private ambientStarted = false;
  private ambientMood: AmbientMood = 'map';
  private ambientOsc1: OscillatorNode | null = null;
  private ambientOsc2: OscillatorNode | null = null;
  private ambientOsc3: OscillatorNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientPadGain: GainNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;

  // Web Audio voice buffer cache & active node tracking (true volume + instant mute on iPadOS Safari)
  private bufferCache = new Map<string, AudioBuffer>();
  private activeSource: AudioBufferSourceNode | null = null;
  private activeWebAudioKey: string | null = null;
  private activeWebAudioOnEnded: (() => void) | null = null;
  private webAudioPlaying = false;
  private speakingListeners = new Set<(speaking: boolean) => void>();
  private lastEmittedSpeaking = false;

  private listenersBound = false;
  private storeUnsub: (() => void) | null = null;
  private activeDadMessageId: string | null = null;
  private voiceRequestToken = 0;
  private delayTimer: number | null = null;

  private clearDelayTimer(): void {
    if (this.delayTimer !== null) {
      window.clearTimeout(this.delayTimer);
      this.delayTimer = null;
    }
  }

  private emitSpeaking(): void {
    const speaking = this.isOrbiSpeaking();
    if (speaking === this.lastEmittedSpeaking) return;
    this.lastEmittedSpeaking = speaking;
    this.speakingListeners.forEach((cb) => {
      try {
        cb(speaking);
      } catch {
        // Never break audio lifecycle on UI listener error.
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const Ctx = window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!Ctx) return null;

    try {
      const ctx = new Ctx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.sfxGain = ctx.createGain();
      this.sfxDuckGain = ctx.createGain();
      this.ambientGain = ctx.createGain();
      this.ambientDuckGain = ctx.createGain();
      this.voiceVolumeGain = ctx.createGain();
      this.voiceFadeGain = ctx.createGain();

      this.sfxDuckGain.gain.setValueAtTime(1, ctx.currentTime);
      this.ambientDuckGain.gain.setValueAtTime(1, ctx.currentTime);
      this.voiceFadeGain.gain.setValueAtTime(1, ctx.currentTime);

      this.sfxGain.connect(this.sfxDuckGain);
      this.sfxDuckGain.connect(this.masterGain);

      this.ambientGain.connect(this.ambientDuckGain);
      this.ambientDuckGain.connect(this.masterGain);

      this.voiceFadeGain.connect(this.voiceVolumeGain);
      this.voiceVolumeGain.connect(this.masterGain);

      this.masterGain.connect(ctx.destination);

      this.bindLifecycle();
      this.syncSettings();
      return ctx;
    } catch {
      return null;
    }
  }

  private bindLifecycle(): void {
    if (this.listenersBound || typeof document === 'undefined') return;
    this.listenersBound = true;

    subscribeVoiceState(() => this.emitSpeaking());

    document.addEventListener('visibilitychange', () => {
      const ctx = this.ctx;
      if (document.hidden) {
        this.stopVoice();
        if (ctx && ctx.state === 'running') {
          void ctx.suspend().catch(() => undefined);
        }
      } else if (ctx) {
        const audio = useAppStore.getState().settings.audio;
        if (!audio.masterMuted && ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }
      }
    });

    if (!this.storeUnsub) {
      let prev = useAppStore.getState().settings.audio;
      this.storeUnsub = useAppStore.subscribe((state) => {
        const next = state.settings.audio;
        if (next !== prev) {
          prev = next;
          this.syncSettings();
        }
      });
    }
  }

  public unlock(): void {
    try {
      const nav = navigator as NavigatorWithAudioSession;
      if (nav.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Feature not supported on this browser — safe to ignore.
    }

    unlockMediaElement();

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          this.syncSettings();
          this.startAmbient();
        })
        .catch(() => undefined);
    } else {
      this.syncSettings();
      this.startAmbient();
    }
  }

  public syncSettings(): void {
    const audio = useAppStore.getState().settings.audio;
    setVoiceMuted(audio.masterMuted);
    setVoiceVolume(audio.masterMuted ? 0 : audio.voiceVolume);

    if (audio.masterMuted && this.isOrbiSpeaking()) {
      this.stopVoice();
    }

    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambientGain || !this.voiceVolumeGain) {
      return;
    }
    const now = this.ctx.currentTime;

    const targetMaster = audio.masterMuted ? 0 : 1;
    const targetSfx = clamp01(audio.sfxVolume);
    const targetAmbient = clamp01(audio.ambientVolume);
    const targetVoice = clamp01(audio.voiceVolume);

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.03);

    this.sfxGain.gain.cancelScheduledValues(now);
    this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.04);

    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(targetAmbient, now, 0.12);

    this.voiceVolumeGain.gain.cancelScheduledValues(now);
    this.voiceVolumeGain.gain.setTargetAtTime(targetVoice, now, 0.03);
  }

  private setDucking(mode: 'none' | 'voice' | 'dad'): void {
    if (!this.ctx || !this.ambientDuckGain || !this.sfxDuckGain) return;
    const now = this.ctx.currentTime;
    const ambTarget =
      mode === 'dad' ? DUCK_DAD_AMB_GAIN : mode === 'voice' ? DUCK_VOICE_AMB_GAIN : 1;
    const sfxTarget =
      mode === 'dad' ? DUCK_DAD_SFX_GAIN : mode === 'voice' ? DUCK_VOICE_SFX_GAIN : 1;

    this.ambientDuckGain.gain.cancelScheduledValues(now);
    this.ambientDuckGain.gain.setTargetAtTime(ambTarget, now, mode === 'none' ? 0.35 : 0.08);

    this.sfxDuckGain.gain.cancelScheduledValues(now);
    this.sfxDuckGain.gain.setTargetAtTime(sfxTarget, now, mode === 'none' ? 0.25 : 0.06);
  }

  private isDadPlaybackActive(): boolean {
    return this.activeDadMessageId !== null && this.isOrbiSpeaking();
  }

  private stopWebAudioVoice(reason: 'cut' | 'stop' = 'stop'): void {
    const src = this.activeSource;
    const prevKey = this.activeWebAudioKey;
    const prevEnded = this.activeWebAudioOnEnded;

    this.activeSource = null;
    this.activeWebAudioKey = null;
    this.activeWebAudioOnEnded = null;

    if (src) {
      src.onended = null;
      const ctx = this.ctx;
      const fade = this.voiceFadeGain;
      if (ctx && fade) {
        const now = ctx.currentTime;
        fade.gain.cancelScheduledValues(now);
        fade.gain.setValueAtTime(Math.max(0.0001, fade.gain.value), now);
        fade.gain.linearRampToValueAtTime(0.0001, now + 0.032);
        try {
          src.stop(now + 0.036);
        } catch {
          try {
            src.stop();
          } catch {
            // Already stopped.
          }
        }
      } else {
        try {
          src.stop();
        } catch {
          // Already stopped.
        }
      }
      if (prevKey) pushAudioLog(reason, prevKey);
    }

    if (this.webAudioPlaying) {
      this.webAudioPlaying = false;
      this.emitSpeaking();
    }
    prevEnded?.();
  }

  private async loadDecodedBuffer(url: string, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(url);
    if (cached) {
      // Refresh LRU position
      this.bufferCache.delete(url);
      this.bufferCache.set(url, cached);
      return cached;
    }

    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(arr.slice(0));
      this.bufferCache.set(url, buf);
      if (this.bufferCache.size > MAX_BUFFER_CACHE) {
        const oldestKey = this.bufferCache.keys().next().value;
        if (oldestKey) this.bufferCache.delete(oldestKey);
      }
      return buf;
    } catch {
      return null;
    }
  }

  private playBufferOnVoiceBus(
    buf: AudioBuffer,
    key: string,
    token: number,
    onEnded?: () => void
  ): boolean {
    const ctx = this.ctx;
    const fade = this.voiceFadeGain;
    if (!ctx || !fade || ctx.state !== 'running') return false;
    if (this.voiceRequestToken !== token) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const now = ctx.currentTime;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setValueAtTime(1, now);

    src.connect(fade);
    this.activeSource = src;
    this.activeWebAudioKey = key;
    this.activeWebAudioOnEnded = onEnded ?? null;
    this.webAudioPlaying = true;
    pushAudioLog('play', key);
    this.emitSpeaking();

    src.onended = () => {
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      if (this.activeSource !== src) return;
      const endedCb = this.activeWebAudioOnEnded;
      this.activeSource = null;
      this.activeWebAudioKey = null;
      this.activeWebAudioOnEnded = null;
      this.webAudioPlaying = false;
      pushAudioLog('end', key);
      this.emitSpeaking();
      endedCb?.();
    };

    try {
      src.start(now);
      return true;
    } catch {
      this.activeSource = null;
      this.activeWebAudioKey = null;
      this.activeWebAudioOnEnded = null;
      this.webAudioPlaying = false;
      this.emitSpeaking();
      return false;
    }
  }

  public playSfx(sfxId: string): void {
    const audio = useAppStore.getState().settings.audio;
    if (audio.masterMuted || audio.sfxVolume <= 0.001) return;

    // Never tick/step loudly on top of active Orbi speech or Dad HQ message!
    if ((sfxId === 'slider_tick' || sfxId === 'rover_step') && this.isOrbiSpeaking()) {
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.sfxGain) playSfxById(ctx, this.sfxGain, sfxId);
        })
        .catch(() => undefined);
      return;
    }

    playSfxById(ctx, this.sfxGain, sfxId);
  }

  public playOrbiMood(
    mood: OrbiMood,
    options?: { gainScale?: number; skipCooldown?: boolean }
  ): void {
    const audio = useAppStore.getState().settings.audio;
    if (audio.masterMuted || audio.sfxVolume <= 0.001) return;
    if (mood !== 'dad-transmission' && this.isDadPlaybackActive()) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.sfxGain && (mood === 'dad-transmission' || !this.isDadPlaybackActive())) {
            synthOrbiMood(ctx, this.sfxGain, mood, options);
          }
        })
        .catch(() => undefined);
      return;
    }

    synthOrbiMood(ctx, this.sfxGain, mood, options);
  }

  public startAmbient(): void {
    if (this.ambientStarted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.ambientGain) return;

    const profile = AMBIENT_PROFILES[this.ambientMood];
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(profile.filterHz, now);
    filter.Q.setValueAtTime(profile.filterQ, now);

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, now);
    padGain.gain.linearRampToValueAtTime(profile.gainScale, now + 1.8);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(profile.baseHz, now);
    osc1.detune.setValueAtTime(-5, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(profile.baseHz, now);
    osc2.detune.setValueAtTime(5.5, now);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(profile.baseHz * profile.fifthMultiplier, now);
    osc3.detune.setValueAtTime(2, now);

    const osc2Mix = ctx.createGain();
    osc2Mix.gain.setValueAtTime(0.28, now);
    const osc3Mix = ctx.createGain();
    osc3Mix.gain.setValueAtTime(0.22, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(profile.lfoHz, now);

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(profile.lfoDepthHz, now);

    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    osc1.connect(filter);
    osc2.connect(osc2Mix);
    osc2Mix.connect(filter);
    osc3.connect(osc3Mix);
    osc3Mix.connect(filter);

    filter.connect(padGain);
    padGain.connect(this.ambientGain);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    lfo.start(now);

    this.ambientOsc1 = osc1;
    this.ambientOsc2 = osc2;
    this.ambientOsc3 = osc3;
    this.ambientFilter = filter;
    this.ambientPadGain = padGain;
    this.ambientLfo = lfo;
    this.ambientLfoGain = lfoGain;
    this.ambientStarted = true;
  }

  public setAmbientMood(mood: AmbientMood): void {
    this.ambientMood = mood;
    if (!this.ambientStarted || !this.ctx) return;

    const profile = AMBIENT_PROFILES[mood];
    const now = this.ctx.currentTime;
    const tc = 0.7;

    this.ambientOsc1?.frequency.setTargetAtTime(profile.baseHz, now, tc);
    this.ambientOsc2?.frequency.setTargetAtTime(profile.baseHz, now, tc);
    this.ambientOsc3?.frequency.setTargetAtTime(profile.baseHz * profile.fifthMultiplier, now, tc);
    this.ambientFilter?.frequency.setTargetAtTime(profile.filterHz, now, tc);
    this.ambientFilter?.Q.setTargetAtTime(profile.filterQ, now, tc);
    this.ambientPadGain?.gain.setTargetAtTime(profile.gainScale, now, tc);
    this.ambientLfo?.frequency.setTargetAtTime(profile.lfoHz, now, tc);
    this.ambientLfoGain?.gain.setTargetAtTime(profile.lfoDepthHz, now, tc);
  }

  /**
   * Plays a real Russian MP3 voiceover for Orbi through Web Audio (works reliably with
   * volume slider & Mute on iPadOS Safari), falling back cleanly to HTMLAudioElement.
   */
  public async playOrbiVoice(
    voiceId: string,
    fallbackMood: OrbiMood = 'idle',
    onEnded?: () => void,
    options?: PlayOrbiVoiceOptions
  ): Promise<void> {
    const audio = useAppStore.getState().settings.audio;

    if (audio.masterMuted) {
      onEnded?.();
      return;
    }

    if (this.isDadPlaybackActive()) {
      onEnded?.();
      return;
    }

    // textOnlyMode suppresses ONLY automatic voiceovers — manual clicks always play!
    if ((!options?.manual && audio.textOnlyMode) || audio.voiceVolume <= 0.001) {
      if (!options?.skipChirp) {
        this.playOrbiMood(fallbackMood);
      }
      onEnded?.();
      return;
    }

    const relPath = ORBI_VOICE_FILES[voiceId];
    if (!relPath) {
      this.playOrbiMood(fallbackMood);
      onEnded?.();
      return;
    }

    this.clearDelayTimer();
    const token = ++this.voiceRequestToken;
    const url = resolveBundledUrl(relPath);

    // Stop any previous voice cleanly (logged as 'cut' only if it was actually mid-speech)
    if (this.webAudioPlaying) {
      this.stopWebAudioVoice('cut');
    }
    if (isVoicePlaying()) {
      pushAudioLog('cut', getCurrentVoiceKey());
      stopVoicePlayer();
    }

    this.setDucking('voice');

    // Optional soft chirp for celebratory lines — delayed so it NEVER overlaps syllable 1!
    const shouldChirp = options?.skipChirp === false;
    if (shouldChirp) {
      const introMood: OrbiMood =
        fallbackMood === 'happy' || fallbackMood === 'amazed' ? 'happy' : 'curious';
      this.playOrbiMood(introMood, { gainScale: INTRO_CHIRP_GAIN_SCALE, skipCooldown: true });
      await new Promise<void>((resolve) => {
        this.delayTimer = window.setTimeout(() => {
          this.delayTimer = null;
          resolve();
        }, INTRO_CHIRP_DELAY_MS);
      });
      if (this.voiceRequestToken !== token) return;
    }

    const finishCleanup = () => {
      if (this.voiceRequestToken === token && !this.activeDadMessageId) {
        this.setDucking('none');
      }
      onEnded?.();
    };

    // Preferred path: Web Audio API (full volume slider + instant mute on iPadOS Safari)
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'running') {
      const buf = await this.loadDecodedBuffer(url, ctx);
      if (this.voiceRequestToken !== token) return;
      if (buf && this.playBufferOnVoiceBus(buf, voiceId, token, finishCleanup)) {
        return;
      }
    }

    // Fallback path: shared HTMLAudioElement (still respects masterMuted via el.muted)
    let fellBack = false;
    pushAudioLog('play', voiceId);
    const started = await playBlobOrUrl(url, audio.voiceVolume, finishCleanup, {
      key: voiceId,
      onError: () => {
        if (this.voiceRequestToken !== token || fellBack) return;
        fellBack = true;
        this.playOrbiMood(fallbackMood, { skipCooldown: true });
      },
    });

    if (!started && this.voiceRequestToken === token && !this.activeDadMessageId) {
      this.setDucking('none');
    }
  }

  public async playOrbiVoiceByUrl(
    url: string,
    key: string,
    onEnded?: () => void
  ): Promise<boolean> {
    const audio = useAppStore.getState().settings.audio;

    if (audio.masterMuted || audio.textOnlyMode || audio.voiceVolume <= 0.001) {
      onEnded?.();
      return false;
    }

    if (this.isDadPlaybackActive()) {
      onEnded?.();
      return false;
    }

    this.clearDelayTimer();
    const token = ++this.voiceRequestToken;
    const resolvedUrl = resolveBundledUrl(url);

    if (this.webAudioPlaying) this.stopWebAudioVoice('cut');
    this.setDucking('voice');

    const finishCleanup = () => {
      if (this.voiceRequestToken === token && !this.activeDadMessageId) {
        this.setDucking('none');
      }
      onEnded?.();
    };

    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'running') {
      const buf = await this.loadDecodedBuffer(resolvedUrl, ctx);
      if (this.voiceRequestToken !== token) return false;
      if (buf && this.playBufferOnVoiceBus(buf, key, token, finishCleanup)) {
        return true;
      }
    }

    pushAudioLog('play', key);
    const started = await playBlobOrUrl(resolvedUrl, audio.voiceVolume, finishCleanup, { key });

    if (!started && this.voiceRequestToken === token && !this.activeDadMessageId) {
      this.setDucking('none');
    }

    return started;
  }

  /**
   * Plays a personal voice message from Dad ("ЦУП") at P0 priority.
   * Ignores textOnlyMode so Dad's voice ALWAYS works! Waits for radio chime to finish first.
   */
  public async playDadMessage(msg: DadMessageSpec, onEnded?: () => void): Promise<boolean> {
    this.unlock();
    const audio = useAppStore.getState().settings.audio;

    if (audio.masterMuted || audio.voiceVolume <= 0.001) {
      this.playOrbiMood('dad-transmission');
      onEnded?.();
      return false;
    }

    this.clearDelayTimer();
    const token = ++this.voiceRequestToken;
    if (this.webAudioPlaying) this.stopWebAudioVoice('cut');
    if (isVoicePlaying()) stopVoicePlayer();

    this.activeDadMessageId = msg.id;
    this.setDucking('dad');
    this.playOrbiMood('dad-transmission', { skipCooldown: true });

    let source: Blob | string | null = null;
    if (msg.sourceType === 'indexeddb_blob') {
      source = await getDadAudioBlob(msg.storageKey);
    } else {
      source = resolveBundledUrl(msg.storageKey);
    }

    if (this.voiceRequestToken !== token) return false;

    if (!source) {
      this.activeDadMessageId = null;
      this.setDucking('none');
      onEnded?.();
      return false;
    }

    // Wait briefly so warm radio chime never collides with Dad's first word
    await new Promise<void>((resolve) => {
      this.delayTimer = window.setTimeout(() => {
        this.delayTimer = null;
        resolve();
      }, DAD_CHIME_DELAY_MS);
    });
    if (this.voiceRequestToken !== token) return false;

    const finishDad = () => {
      if (this.activeDadMessageId === msg.id) {
        this.activeDadMessageId = null;
      }
      if (this.voiceRequestToken === token) {
        this.setDucking('none');
      }
      onEnded?.();
    };

    pushAudioLog('play', `dad:${msg.id}`);
    const started = await playBlobOrUrl(source, audio.voiceVolume, finishDad, {
      key: `dad:${msg.id}`,
    });

    if (!started) {
      if (this.activeDadMessageId === msg.id) {
        this.activeDadMessageId = null;
      }
      if (this.voiceRequestToken === token) {
        this.setDucking('none');
      }
    }

    return started;
  }

  public stopVoice(): void {
    this.clearDelayTimer();
    this.voiceRequestToken += 1;
    this.activeDadMessageId = null;
    if (this.webAudioPlaying) {
      this.stopWebAudioVoice('stop');
    }
    if (isVoicePlaying()) {
      pushAudioLog('stop', getCurrentVoiceKey());
      stopVoicePlayer();
    }
    this.setDucking('none');
  }

  public isPlayingVoice(): boolean {
    return this.isOrbiSpeaking();
  }

  public isOrbiSpeaking(): boolean {
    return this.webAudioPlaying || isVoicePlaying();
  }

  public getCurrentVoiceKey(): string | null {
    return this.activeWebAudioKey ?? getCurrentVoiceKey();
  }

  public subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
    this.speakingListeners.add(cb);
    return () => {
      this.speakingListeners.delete(cb);
    };
  }
}

export const audioEngine = new AudioEngine();

export function isOrbiSpeaking(): boolean {
  return audioEngine.isOrbiSpeaking();
}

export function subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
  return audioEngine.subscribeSpeaking(cb);
}
