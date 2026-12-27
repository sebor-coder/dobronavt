import { ORBI_VOICE_FILES } from '@/data/orbiVoiceManifest';
import { useAppStore } from '@/store/useAppStore';
import type { DadMessageSpec, OrbiMood } from '@/types';
import { getDadAudioBlob } from './dadMessageStore';
import { playOrbiMood as synthOrbiMood, playSfxById } from './sfxSynth';
import {
  getCurrentVoiceKey,
  isVoicePlaying,
  playBlobOrUrl,
  setVoiceVolume,
  stopVoice as stopVoicePlayer,
  subscribeVoiceState,
  unlockMediaElement,
} from './voicePlayer';

export type AmbientMood = 'map' | 'earth-iss' | 'moon' | 'sun' | 'mars' | 'sleep';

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
    baseHz: 110, // A2 warm cosmic pad
    fifthMultiplier: 1.5,
    filterHz: 520,
    filterQ: 0.7,
    lfoHz: 0.07,
    lfoDepthHz: 140,
    gainScale: 0.14,
  },
  'earth-iss': {
    baseHz: 130.81, // C3 bright orbital calm
    fifthMultiplier: 1.498,
    filterHz: 620,
    filterQ: 0.75,
    lfoHz: 0.085,
    lfoDepthHz: 160,
    gainScale: 0.13,
  },
  moon: {
    baseHz: 98.0, // G2 spacious serene vacuum feel
    fifthMultiplier: 1.5,
    filterHz: 360,
    filterQ: 0.65,
    lfoHz: 0.055,
    lfoDepthHz: 95,
    gainScale: 0.12,
  },
  sun: {
    baseHz: 146.83, // D3 warm radiant drone
    fifthMultiplier: 1.5,
    filterHz: 740,
    filterQ: 0.8,
    lfoHz: 0.09,
    lfoDepthHz: 185,
    gainScale: 0.13,
  },
  mars: {
    baseHz: 103.83, // G#2 subtle dusty amber calm
    fifthMultiplier: 1.498,
    filterHz: 460,
    filterQ: 1.05,
    lfoHz: 0.065,
    lfoDepthHz: 130,
    gainScale: 0.12,
  },
  sleep: {
    baseHz: 87.31, // F2 gentle Solar Recharge lullaby pad
    fifthMultiplier: 1.5,
    filterHz: 290,
    filterQ: 0.55,
    lfoHz: 0.045,
    lfoDepthHz: 55,
    gainScale: 0.09,
  },
};

const DUCK_VOICE_GAIN = 0.316; // approx -10 dB
const DUCK_DAD_GAIN = 0.2; // approx -14 dB
const DUCK_DAD_SFX_GAIN = 0.5; // approx -6 dB
const INTRO_CHIRP_GAIN_SCALE = 0.3;

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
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

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxDuckGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientDuckGain: GainNode | null = null;

  private ambientStarted = false;
  private ambientMood: AmbientMood = 'map';
  private ambientOsc1: OscillatorNode | null = null;
  private ambientOsc2: OscillatorNode | null = null;
  private ambientOsc3: OscillatorNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientPadGain: GainNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;

  private listenersBound = false;
  private storeUnsub: (() => void) | null = null;
  private activeDadMessageId: string | null = null;
  private voiceRequestToken = 0;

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

      this.sfxDuckGain.gain.setValueAtTime(1, ctx.currentTime);
      this.ambientDuckGain.gain.setValueAtTime(1, ctx.currentTime);

      this.sfxGain.connect(this.sfxDuckGain);
      this.sfxDuckGain.connect(this.masterGain);

      this.ambientGain.connect(this.ambientDuckGain);
      this.ambientDuckGain.connect(this.masterGain);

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

    document.addEventListener('visibilitychange', () => {
      const ctx = this.ctx;
      if (!ctx) return;
      if (document.hidden) {
        if (ctx.state === 'running') {
          void ctx.suspend().catch(() => undefined);
        }
      } else {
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

  /**
   * Unlocks Web Audio and HTMLAudioElement on the first user gesture (required by iPadOS Safari).
   * Also requests playback audioSession so silent-mode switches don't mute educational voiceovers.
   * Safe to call repeatedly.
   */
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

  /**
   * Push latest volumes/mute flags from Zustand store into Web Audio gain nodes.
   */
  public syncSettings(): void {
    const audio = useAppStore.getState().settings.audio;
    setVoiceVolume(audio.masterMuted || audio.textOnlyMode ? 0 : audio.voiceVolume);

    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;

    const targetMaster = audio.masterMuted ? 0 : 1;
    const targetSfx = clamp01(audio.sfxVolume);
    const targetAmbient = clamp01(audio.ambientVolume);

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.04);

    this.sfxGain.gain.cancelScheduledValues(now);
    this.sfxGain.gain.setTargetAtTime(targetSfx, now, 0.04);

    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setTargetAtTime(targetAmbient, now, 0.12);
  }

  private setDucking(mode: 'none' | 'voice' | 'dad'): void {
    if (!this.ctx || !this.ambientDuckGain || !this.sfxDuckGain) return;
    const now = this.ctx.currentTime;
    const ambTarget = mode === 'dad' ? DUCK_DAD_GAIN : mode === 'voice' ? DUCK_VOICE_GAIN : 1;
    const sfxTarget = mode === 'dad' ? DUCK_DAD_SFX_GAIN : 1;

    this.ambientDuckGain.gain.cancelScheduledValues(now);
    this.ambientDuckGain.gain.setTargetAtTime(ambTarget, now, mode === 'none' ? 0.35 : 0.1);

    this.sfxDuckGain.gain.cancelScheduledValues(now);
    this.sfxDuckGain.gain.setTargetAtTime(sfxTarget, now, 0.08);
  }

  private isDadPlaybackActive(): boolean {
    return this.activeDadMessageId !== null && isVoicePlaying();
  }

  public playSfx(sfxId: string): void {
    const audio = useAppStore.getState().settings.audio;
    if (audio.masterMuted || audio.sfxVolume <= 0.001) return;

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

    // Never interrupt an active Dad HQ message (P0 priority) with ordinary Orbi chirps.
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

  /**
   * Starts the procedural zero-download space ambient pad (2 detuned warm oscillators
   * + subtle fifth harmonic through a slow LFO-modulated lowpass filter).
   */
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
   * Plays a real Russian neural voiceover MP3 for Orbi by manifest key (`ORBI_VOICE_FILES`).
   * Gracefully falls back to soft procedural beep-boop if missing, offline, or in text-only mode.
   * Respects P0 priority for Dad HQ messages.
   */
  public async playOrbiVoice(
    voiceId: string,
    fallbackMood: OrbiMood = 'idle',
    onEnded?: () => void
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

    if (audio.textOnlyMode || audio.voiceVolume <= 0.001) {
      this.playOrbiMood(fallbackMood);
      onEnded?.();
      return;
    }

    const relPath = ORBI_VOICE_FILES[voiceId];
    if (!relPath) {
      // Zero-404 graceful fallback: never request an unknown audio path.
      this.playOrbiMood(fallbackMood);
      onEnded?.();
      return;
    }

    const token = ++this.voiceRequestToken;
    const url = resolveBundledUrl(relPath);
    const introMood: OrbiMood =
      fallbackMood === 'happy' || fallbackMood === 'amazed' ? 'happy' : 'curious';

    // Very soft short intro chirp before neural speech begins.
    this.playOrbiMood(introMood, { gainScale: INTRO_CHIRP_GAIN_SCALE, skipCooldown: true });
    this.setDucking('voice');

    let fellBack = false;
    const started = await playBlobOrUrl(
      url,
      audio.voiceVolume,
      () => {
        if (this.voiceRequestToken === token && !this.activeDadMessageId) {
          this.setDucking('none');
        }
        onEnded?.();
      },
      {
        key: voiceId,
        onError: () => {
          if (this.voiceRequestToken !== token || fellBack) return;
          fellBack = true;
          this.playOrbiMood(fallbackMood, { skipCooldown: true });
        },
      }
    );

    if (!started && this.voiceRequestToken === token && !this.activeDadMessageId) {
      this.setDucking('none');
    }
  }

  /**
   * Plays a direct voiceover URL (resolved safely against import.meta.env.BASE_URL when relative).
   * Respects mute, text-only mode, and P0 priority for Dad HQ messages.
   */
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

    const token = ++this.voiceRequestToken;
    const resolvedUrl = resolveBundledUrl(url);
    this.setDucking('voice');

    const started = await playBlobOrUrl(
      resolvedUrl,
      audio.voiceVolume,
      () => {
        if (this.voiceRequestToken === token && !this.activeDadMessageId) {
          this.setDucking('none');
        }
        onEnded?.();
      },
      { key }
    );

    if (!started && this.voiceRequestToken === token && !this.activeDadMessageId) {
      this.setDucking('none');
    }

    return started;
  }

  /**
   * Plays a personal voice message from Dad ("ЦУП") at P0 priority.
   * Ducks ambient by -14dB and plays the warm radio chime beforehand.
   */
  public async playDadMessage(msg: DadMessageSpec, onEnded?: () => void): Promise<boolean> {
    this.unlock();
    const audio = useAppStore.getState().settings.audio;

    if (audio.masterMuted || audio.textOnlyMode || audio.voiceVolume <= 0.001) {
      this.playOrbiMood('dad-transmission');
      onEnded?.();
      return false;
    }

    const token = ++this.voiceRequestToken;
    this.activeDadMessageId = msg.id;
    this.setDucking('dad');
    this.playOrbiMood('dad-transmission', { skipCooldown: true });

    let source: Blob | string | null = null;
    if (msg.sourceType === 'indexeddb_blob') {
      source = await getDadAudioBlob(msg.storageKey);
    } else {
      source = resolveBundledUrl(msg.storageKey);
    }

    if (this.voiceRequestToken !== token) {
      return false;
    }

    if (!source) {
      this.activeDadMessageId = null;
      this.setDucking('none');
      onEnded?.();
      return false;
    }

    const started = await playBlobOrUrl(
      source,
      audio.voiceVolume,
      () => {
        if (this.activeDadMessageId === msg.id) {
          this.activeDadMessageId = null;
        }
        if (this.voiceRequestToken === token) {
          this.setDucking('none');
        }
        onEnded?.();
      },
      { key: `dad:${msg.id}` }
    );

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
    this.voiceRequestToken += 1;
    this.activeDadMessageId = null;
    stopVoicePlayer();
    this.setDucking('none');
  }

  public isPlayingVoice(): boolean {
    return isVoicePlaying();
  }

  public isOrbiSpeaking(): boolean {
    return isVoicePlaying();
  }

  public getCurrentVoiceKey(): string | null {
    return getCurrentVoiceKey();
  }

  public subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
    let last = isVoicePlaying();
    return subscribeVoiceState((playing) => {
      if (playing === last) return;
      last = playing;
      cb(playing);
    });
  }
}

export const audioEngine = new AudioEngine();

export function isOrbiSpeaking(): boolean {
  return audioEngine.isOrbiSpeaking();
}

export function subscribeSpeaking(cb: (speaking: boolean) => void): () => void {
  return audioEngine.subscribeSpeaking(cb);
}
