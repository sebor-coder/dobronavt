import type { OrbiMood } from '@/types';

export type SfxId =
  | 'ui_tap'
  | 'ui_toggle'
  | 'slider_tick'
  | 'cutaway_toggle'
  | 'layer_ping'
  | 'stamp_hit'
  | 'deep_sparkle'
  | 'gate_open'
  | 'rocket_snap'
  | 'countdown_beep'
  | 'countdown_go'
  | 'stage_sep'
  | 'ocean_splash'
  | 'orbit_dock'
  | 'rocket_escape'
  | 'hammer_thud'
  | 'jump_spring'
  | 'feather_sync'
  | 'crater_thump'
  | 'photon_rise'
  | 'scale_pop'
  | 'zone_hot'
  | 'zone_cold'
  | 'zone_life'
  | 'rover_step'
  | 'laser_scan'
  | 'drill_tap'
  | 'radar_ping'
  | 'hyperjump';

const noiseBufferCache = new WeakMap<BaseAudioContext, AudioBuffer>();
const lastPlayedAt = new Map<string, number>();

const ORBI_MOOD_COOLDOWN_MS = 180;
const ORBI_BUS_LOWPASS_HZ = 3800;
const ORBI_BUS_GAIN = 0.22;

const SFX_COOLDOWNS_MS: Record<string, number> = {
  ui_tap: 60,
  ui_toggle: 100,
  slider_tick: 85,
  cutaway_toggle: 400,
  layer_ping: 140,
  stamp_hit: 500,
  deep_sparkle: 400,
  gate_open: 250,
  rocket_snap: 120,
  countdown_beep: 150,
  countdown_go: 400,
  stage_sep: 400,
  ocean_splash: 600,
  orbit_dock: 1000,
  rocket_escape: 1000,
  hammer_thud: 200,
  jump_spring: 300,
  feather_sync: 500,
  crater_thump: 350,
  photon_rise: 300,
  scale_pop: 70,
  zone_hot: 500,
  zone_cold: 500,
  zone_life: 500,
  rover_step: 220,
  laser_scan: 350,
  drill_tap: 350,
  radar_ping: 450,
  hyperjump: 2500,
};

function canPlay(key: string, cooldownMs: number): boolean {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prev = lastPlayedAt.get(key) ?? -Infinity;
  if (now - prev < cooldownMs) return false;
  lastPlayedAt.set(key, now);
  return true;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const cached = noiseBufferCache.get(ctx);
  if (cached) return cached;

  const length = Math.max(1, Math.floor(ctx.sampleRate * 1.2));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

interface ToneOptions {
  wave?: OscillatorType;
  freq: number;
  endFreq?: number;
  startOffset?: number;
  duration: number;
  attack?: number;
  release?: number;
  gain?: number;
  lowpassHz?: number;
  vibratoHz?: number;
  vibratoDepth?: number;
}

function scheduleTone(ctx: AudioContext, dest: AudioNode, opts: ToneOptions): void {
  const now = ctx.currentTime + (opts.startOffset ?? 0);
  const duration = Math.max(0.02, opts.duration);
  const attack = Math.min(opts.attack ?? 0.012, duration * 0.45);
  const release = Math.min(opts.release ?? Math.min(0.08, duration * 0.5), duration - attack);
  const peak = Math.max(0.0005, opts.gain ?? 0.35);

  const osc = ctx.createOscillator();
  osc.type = opts.wave ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(20, opts.freq), now);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), now + duration);
  }

  let lfo: OscillatorNode | null = null;
  let lfoGain: GainNode | null = null;
  if (opts.vibratoHz && opts.vibratoDepth) {
    lfo = ctx.createOscillator();
    lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(opts.vibratoHz, now);
    lfoGain.gain.setValueAtTime(opts.vibratoDepth, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start(now);
    lfo.stop(now + duration + 0.03);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(peak, now + attack);
  const sustainEnd = Math.max(now + attack, now + duration - release);
  env.gain.setValueAtTime(peak, sustainEnd);
  env.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.005);

  let output: AudioNode = osc;
  if (opts.lowpassHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(opts.lowpassHz, now);
    osc.connect(filter);
    output = filter;
  }

  output.connect(env);
  env.connect(dest);

  osc.start(now);
  osc.stop(now + duration + 0.03);

  osc.onended = () => {
    osc.disconnect();
    env.disconnect();
    if (lfo) lfo.disconnect();
    if (lfoGain) lfoGain.disconnect();
  };
}

interface NoiseOptions {
  startOffset?: number;
  duration: number;
  filterType?: BiquadFilterType;
  freq: number;
  endFreq?: number;
  q?: number;
  attack?: number;
  gain?: number;
}

function scheduleNoise(ctx: AudioContext, dest: AudioNode, opts: NoiseOptions): void {
  const now = ctx.currentTime + (opts.startOffset ?? 0);
  const duration = Math.max(0.02, opts.duration);
  const attack = Math.min(opts.attack ?? 0.01, duration * 0.4);
  const peak = Math.max(0.0005, opts.gain ?? 0.15);

  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(Math.max(40, opts.freq), now);
  filter.Q.setValueAtTime(opts.q ?? 1.4, now);
  if (opts.endFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.endFreq), now + duration);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(peak, now + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);

  src.start(now);
  src.stop(now + duration + 0.02);

  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    env.disconnect();
  };
}

function createOrbiBus(
  ctx: AudioContext,
  dest: AudioNode,
  gainScale = 1
): { input: BiquadFilterNode; cleanup: () => void } {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(ORBI_BUS_LOWPASS_HZ, ctx.currentTime);
  filter.Q.setValueAtTime(0.7, ctx.currentTime);

  const busGain = ctx.createGain();
  busGain.gain.setValueAtTime(ORBI_BUS_GAIN * Math.max(0.05, Math.min(1.5, gainScale)), ctx.currentTime);

  filter.connect(busGain);
  busGain.connect(dest);

  return {
    input: filter,
    cleanup: () => {
      filter.disconnect();
      busGain.disconnect();
    },
  };
}

export interface PlayOrbiMoodOptions {
  /** Relative gain multiplier (0.05–1.5), e.g. 0.3 for a subtle intro chirp before MP3 speech. */
  gainScale?: number;
  /** Skip the 180ms anti-spam cooldown (used for soft intro chirps or immediate fallbacks). */
  skipCooldown?: boolean;
}

/**
 * Play warm, musical emotional beep-boop for Orbi D1.
 * All moods route through lowpass 3800Hz, gain 0.22, with 180ms anti-spam cooldown.
 */
export function playOrbiMood(
  ctx: AudioContext,
  dest: AudioNode,
  mood: OrbiMood,
  options?: PlayOrbiMoodOptions
): void {
  if (!options?.skipCooldown && !canPlay('__orbi_mood__', ORBI_MOOD_COOLDOWN_MS)) return;

  const { input, cleanup } = createOrbiBus(ctx, dest, options?.gainScale ?? 1);
  let cleanupMs = 950;

  switch (mood) {
    case 'curious': {
      // Rising 520->660Hz pair with gentle harmonic shimmer and inquisitive tail
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 520,
        endFreq: 660,
        startOffset: 0,
        duration: 0.1,
        attack: 0.012,
        release: 0.03,
        gain: 0.68,
      });
      scheduleTone(ctx, input, {
        wave: 'triangle',
        freq: 1040,
        endFreq: 1320,
        startOffset: 0,
        duration: 0.1,
        attack: 0.012,
        release: 0.03,
        gain: 0.14,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 660,
        endFreq: 880,
        startOffset: 0.125,
        duration: 0.145,
        attack: 0.012,
        release: 0.055,
        gain: 0.72,
      });
      scheduleTone(ctx, input, {
        wave: 'triangle',
        freq: 1320,
        endFreq: 1760,
        startOffset: 0.125,
        duration: 0.14,
        attack: 0.012,
        release: 0.055,
        gain: 0.12,
      });
      cleanupMs = 400;
      break;
    }

    case 'happy': {
      // C5-E5-G5 triangle arpeggio with gentle vibrato smile on G5
      scheduleTone(ctx, input, {
        wave: 'triangle',
        freq: 523.25,
        startOffset: 0,
        duration: 0.12,
        attack: 0.01,
        release: 0.065,
        gain: 0.65,
        lowpassHz: 2600,
      });
      scheduleTone(ctx, input, {
        wave: 'triangle',
        freq: 659.25,
        startOffset: 0.075,
        duration: 0.125,
        attack: 0.01,
        release: 0.07,
        gain: 0.68,
        lowpassHz: 2600,
      });
      scheduleTone(ctx, input, {
        wave: 'triangle',
        freq: 783.99,
        startOffset: 0.15,
        duration: 0.21,
        attack: 0.012,
        release: 0.11,
        gain: 0.75,
        lowpassHz: 2600,
        vibratoHz: 8,
        vibratoDepth: 11,
      });
      cleanupMs = 480;
      break;
    }

    case 'amazed': {
      // 420->1180Hz delighted sweep + rounded chirp
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 420,
        endFreq: 1180,
        startOffset: 0,
        duration: 0.1,
        attack: 0.008,
        release: 0.03,
        gain: 0.7,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 1046.5,
        endFreq: 980,
        startOffset: 0.125,
        duration: 0.125,
        attack: 0.01,
        release: 0.06,
        gain: 0.62,
      });
      scheduleTone(ctx, input, {
        wave: 'triangle',
        freq: 1568,
        endFreq: 1480,
        startOffset: 0.125,
        duration: 0.1,
        attack: 0.01,
        release: 0.05,
        gain: 0.14,
      });
      cleanupMs = 380;
      break;
    }

    case 'thinking': {
      // Mellow E4-D4-G4 thoughtful trio
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 329.63,
        startOffset: 0,
        duration: 0.13,
        attack: 0.014,
        release: 0.055,
        gain: 0.64,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 293.66,
        startOffset: 0.185,
        duration: 0.13,
        attack: 0.014,
        release: 0.06,
        gain: 0.6,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 392.0,
        startOffset: 0.365,
        duration: 0.13,
        attack: 0.014,
        release: 0.065,
        gain: 0.45,
        lowpassHz: 1800,
      });
      cleanupMs = 600;
      break;
    }

    case 'dad-transmission': {
      // Radio bandpass hiss + G4-C5-E5 warm chime + double 1318Hz beep
      scheduleNoise(ctx, input, {
        startOffset: 0,
        duration: 0.075,
        filterType: 'bandpass',
        freq: 1400,
        q: 2.5,
        attack: 0.01,
        gain: 0.24,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 392.0,
        startOffset: 0.055,
        duration: 0.125,
        attack: 0.012,
        release: 0.05,
        gain: 0.66,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 523.25,
        startOffset: 0.165,
        duration: 0.125,
        attack: 0.012,
        release: 0.05,
        gain: 0.72,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 659.25,
        startOffset: 0.275,
        duration: 0.21,
        attack: 0.012,
        release: 0.13,
        gain: 0.78,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 1318.5,
        startOffset: 0.47,
        duration: 0.048,
        attack: 0.006,
        release: 0.024,
        gain: 0.44,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 1318.5,
        startOffset: 0.545,
        duration: 0.052,
        attack: 0.006,
        release: 0.028,
        gain: 0.46,
      });
      cleanupMs = 760;
      break;
    }

    case 'sleeping': {
      // Very soft warm lullaby hum for "Solar Recharge"
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 261.63,
        endFreq: 256,
        startOffset: 0,
        duration: 0.58,
        attack: 0.12,
        release: 0.28,
        gain: 0.28,
        lowpassHz: 950,
      });
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 392.0,
        endFreq: 384,
        startOffset: 0.08,
        duration: 0.52,
        attack: 0.14,
        release: 0.28,
        gain: 0.18,
        lowpassHz: 950,
      });
      cleanupMs = 780;
      break;
    }

    case 'idle':
    default: {
      // Soft single warm chirp
      scheduleTone(ctx, input, {
        wave: 'sine',
        freq: 560,
        endFreq: 640,
        startOffset: 0,
        duration: 0.11,
        attack: 0.015,
        release: 0.055,
        gain: 0.42,
      });
      cleanupMs = 260;
      break;
    }
  }

  window.setTimeout(cleanup, cleanupMs);
}

/**
 * Play tactile, warm, kid-safe Web Audio SFX by ID.
 * No harsh sirens, clicks, or loud explosions — scientifically honest vacuum pulse on Moon!
 */
export function playSfxById(ctx: AudioContext, dest: AudioNode, sfxId: string): void {
  const cooldown = SFX_COOLDOWNS_MS[sfxId] ?? 80;
  if (!canPlay(`sfx:${sfxId}`, cooldown)) return;

  switch (sfxId) {
    // --- UI & HUD ---
    case 'ui_tap': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 520,
        endFreq: 260,
        duration: 0.052,
        attack: 0.006,
        release: 0.032,
        gain: 0.16,
      });
      scheduleNoise(ctx, dest, {
        duration: 0.028,
        filterType: 'bandpass',
        freq: 1800,
        q: 2,
        attack: 0.004,
        gain: 0.04,
      });
      break;
    }

    case 'ui_toggle': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 700,
        endFreq: 620,
        startOffset: 0,
        duration: 0.038,
        attack: 0.006,
        release: 0.02,
        gain: 0.13,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 950,
        endFreq: 1020,
        startOffset: 0.048,
        duration: 0.046,
        attack: 0.006,
        release: 0.028,
        gain: 0.14,
      });
      break;
    }

    case 'slider_tick': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 640 + Math.random() * 140,
        duration: 0.026,
        attack: 0.004,
        release: 0.016,
        gain: 0.065,
      });
      break;
    }

    case 'cutaway_toggle': {
      scheduleNoise(ctx, dest, {
        duration: 0.36,
        filterType: 'bandpass',
        freq: 220,
        endFreq: 920,
        q: 1.8,
        attack: 0.06,
        gain: 0.09,
      });
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 392,
        startOffset: 0.08,
        duration: 0.34,
        attack: 0.04,
        release: 0.2,
        gain: 0.08,
        lowpassHz: 1800,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 587.33,
        startOffset: 0.12,
        duration: 0.36,
        attack: 0.04,
        release: 0.22,
        gain: 0.09,
      });
      break;
    }

    case 'layer_ping': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 660,
        duration: 0.24,
        attack: 0.008,
        release: 0.19,
        gain: 0.14,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 1320,
        duration: 0.16,
        attack: 0.008,
        release: 0.12,
        gain: 0.05,
      });
      break;
    }

    case 'stamp_hit': {
      // Soft tactile stamp thud + paper brush + bright star chime
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 135,
        endFreq: 56,
        duration: 0.15,
        attack: 0.006,
        release: 0.11,
        gain: 0.28,
      });
      scheduleNoise(ctx, dest, {
        duration: 0.08,
        filterType: 'lowpass',
        freq: 950,
        attack: 0.008,
        gain: 0.07,
      });
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 1046.5,
        startOffset: 0.07,
        duration: 0.28,
        attack: 0.008,
        release: 0.2,
        gain: 0.14,
        lowpassHz: 3200,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 1318.5,
        startOffset: 0.13,
        duration: 0.3,
        attack: 0.008,
        release: 0.22,
        gain: 0.12,
      });
      break;
    }

    case 'deep_sparkle': {
      const notes = [587.33, 880, 1174.66];
      notes.forEach((freq, i) => {
        scheduleTone(ctx, dest, {
          wave: 'triangle',
          freq,
          startOffset: i * 0.065,
          duration: 0.22,
          attack: 0.01,
          release: 0.15,
          gain: 0.1,
          lowpassHz: 3200,
        });
      });
      break;
    }

    case 'gate_open': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 523.25,
        startOffset: 0,
        duration: 0.13,
        attack: 0.01,
        release: 0.08,
        gain: 0.14,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 783.99,
        startOffset: 0.075,
        duration: 0.18,
        attack: 0.01,
        release: 0.12,
        gain: 0.16,
      });
      break;
    }

    // --- Earth & ISS (Rocketry) ---
    case 'rocket_snap': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 185,
        endFreq: 95,
        duration: 0.11,
        attack: 0.006,
        release: 0.08,
        gain: 0.24,
      });
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 820,
        endFreq: 1120,
        startOffset: 0.012,
        duration: 0.065,
        attack: 0.005,
        release: 0.04,
        gain: 0.11,
        lowpassHz: 2800,
      });
      break;
    }

    case 'countdown_beep': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 587.33,
        duration: 0.16,
        attack: 0.01,
        release: 0.09,
        gain: 0.18,
      });
      break;
    }

    case 'countdown_go': {
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 880,
        duration: 0.28,
        attack: 0.01,
        release: 0.18,
        gain: 0.22,
        lowpassHz: 2800,
      });
      // Warm gentle thrust bloom (never harsh)
      scheduleNoise(ctx, dest, {
        startOffset: 0.06,
        duration: 0.6,
        filterType: 'lowpass',
        freq: 280,
        endFreq: 520,
        attack: 0.12,
        gain: 0.11,
      });
      break;
    }

    case 'stage_sep': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 280,
        endFreq: 110,
        duration: 0.14,
        attack: 0.006,
        release: 0.1,
        gain: 0.2,
      });
      scheduleNoise(ctx, dest, {
        startOffset: 0.02,
        duration: 0.22,
        filterType: 'bandpass',
        freq: 950,
        endFreq: 380,
        q: 1.5,
        attack: 0.012,
        gain: 0.1,
      });
      break;
    }

    case 'ocean_splash': {
      // Friendly bubbly parachute splashdown (not a failure sound!)
      scheduleNoise(ctx, dest, {
        duration: 0.42,
        filterType: 'bandpass',
        freq: 620,
        endFreq: 280,
        q: 1.1,
        attack: 0.03,
        gain: 0.13,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 320,
        endFreq: 540,
        startOffset: 0.06,
        duration: 0.12,
        attack: 0.01,
        release: 0.07,
        gain: 0.12,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 440,
        endFreq: 690,
        startOffset: 0.16,
        duration: 0.14,
        attack: 0.01,
        release: 0.09,
        gain: 0.1,
      });
      break;
    }

    case 'orbit_dock': {
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, i) => {
        scheduleTone(ctx, dest, {
          wave: 'triangle',
          freq,
          startOffset: i * 0.075,
          duration: 0.56,
          attack: 0.02,
          release: 0.36,
          gain: 0.11,
          lowpassHz: 2600,
        });
      });
      break;
    }

    case 'rocket_escape': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 330,
        endFreq: 1240,
        duration: 0.65,
        attack: 0.05,
        release: 0.32,
        gain: 0.15,
      });
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 659.25,
        endFreq: 1568,
        startOffset: 0.08,
        duration: 0.62,
        attack: 0.06,
        release: 0.32,
        gain: 0.08,
        lowpassHz: 2900,
      });
      break;
    }

    // --- Moon (Physics) ---
    case 'hammer_thud': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 170,
        endFreq: 72,
        duration: 0.12,
        attack: 0.006,
        release: 0.09,
        gain: 0.24,
      });
      scheduleNoise(ctx, dest, {
        duration: 0.05,
        filterType: 'lowpass',
        freq: 650,
        attack: 0.004,
        gain: 0.06,
      });
      break;
    }

    case 'jump_spring': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 210,
        endFreq: 470,
        duration: 0.22,
        attack: 0.015,
        release: 0.11,
        gain: 0.15,
      });
      scheduleNoise(ctx, dest, {
        startOffset: 0.18,
        duration: 0.14,
        filterType: 'lowpass',
        freq: 420,
        attack: 0.02,
        gain: 0.05,
      });
      break;
    }

    case 'feather_sync': {
      // Pure simultaneous unison chime celebrating Galileo's vacuum result
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 523.25,
        duration: 0.38,
        attack: 0.008,
        release: 0.28,
        gain: 0.16,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 1046.5,
        duration: 0.38,
        attack: 0.008,
        release: 0.28,
        gain: 0.12,
      });
      break;
    }

    case 'crater_thump': {
      // Scientifically honest vacuum science: soft low seismic sensor pulse, NO loud bang!
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 92,
        endFreq: 34,
        duration: 0.56,
        attack: 0.018,
        release: 0.42,
        gain: 0.3,
      });
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 138,
        endFreq: 52,
        duration: 0.34,
        attack: 0.02,
        release: 0.25,
        gain: 0.1,
        lowpassHz: 320,
      });
      scheduleNoise(ctx, dest, {
        duration: 0.32,
        filterType: 'lowpass',
        freq: 340,
        attack: 0.025,
        gain: 0.055,
      });
      break;
    }

    // --- Sun (Deep Space) ---
    case 'photon_rise': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 310,
        endFreq: 980,
        duration: 0.48,
        attack: 0.05,
        release: 0.24,
        gain: 0.14,
        vibratoHz: 6,
        vibratoDepth: 10,
      });
      break;
    }

    case 'scale_pop': {
      const pitchBoost = 1 + Math.random() * 0.25;
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 460 * pitchBoost,
        endFreq: 690 * pitchBoost,
        duration: 0.055,
        attack: 0.005,
        release: 0.032,
        gain: 0.13,
      });
      break;
    }

    case 'zone_hot': {
      // Gentle warm steam hiss (not scary)
      scheduleNoise(ctx, dest, {
        duration: 0.4,
        filterType: 'bandpass',
        freq: 1650,
        endFreq: 1100,
        q: 1.6,
        attack: 0.05,
        gain: 0.075,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 311.13,
        endFreq: 277.18,
        duration: 0.34,
        attack: 0.03,
        release: 0.2,
        gain: 0.09,
      });
      break;
    }

    case 'zone_cold': {
      // Crisp delicate ice crystal sparkles
      [1174.66, 1567.98].forEach((freq, i) => {
        scheduleTone(ctx, dest, {
          wave: 'sine',
          freq,
          startOffset: i * 0.08,
          duration: 0.34,
          attack: 0.008,
          release: 0.26,
          gain: 0.085,
        });
      });
      break;
    }

    case 'zone_life': {
      // Cozy warm green Goldilocks chord
      [392.0, 493.88, 587.33, 783.99].forEach((freq, i) => {
        scheduleTone(ctx, dest, {
          wave: 'triangle',
          freq,
          startOffset: i * 0.055,
          duration: 0.55,
          attack: 0.025,
          release: 0.34,
          gain: 0.095,
          lowpassHz: 2200,
        });
      });
      break;
    }

    // --- Mars (Planets) ---
    case 'rover_step': {
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 122,
        endFreq: 142,
        duration: 0.14,
        attack: 0.015,
        release: 0.08,
        gain: 0.11,
        lowpassHz: 360,
      });
      scheduleNoise(ctx, dest, {
        duration: 0.08,
        filterType: 'lowpass',
        freq: 520,
        attack: 0.01,
        gain: 0.04,
      });
      break;
    }

    case 'laser_scan': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 1580,
        endFreq: 620,
        duration: 0.16,
        attack: 0.008,
        release: 0.06,
        gain: 0.11,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 880,
        startOffset: 0.17,
        duration: 0.075,
        attack: 0.008,
        release: 0.04,
        gain: 0.1,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 1174.66,
        startOffset: 0.25,
        duration: 0.1,
        attack: 0.008,
        release: 0.065,
        gain: 0.11,
      });
      break;
    }

    case 'drill_tap': {
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 210,
        endFreq: 140,
        startOffset: 0,
        duration: 0.07,
        attack: 0.006,
        release: 0.045,
        gain: 0.15,
        lowpassHz: 750,
      });
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 225,
        endFreq: 148,
        startOffset: 0.095,
        duration: 0.08,
        attack: 0.006,
        release: 0.055,
        gain: 0.13,
        lowpassHz: 750,
      });
      break;
    }

    case 'radar_ping': {
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 740,
        endFreq: 715,
        duration: 0.42,
        attack: 0.01,
        release: 0.34,
        gain: 0.13,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 1480,
        startOffset: 0.02,
        duration: 0.26,
        attack: 0.01,
        release: 0.2,
        gain: 0.045,
      });
      break;
    }

    case 'hyperjump': {
      // Warm ascending star shimmer -> gentle whoosh -> crystal exhale
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 220,
        endFreq: 880,
        duration: 1.05,
        attack: 0.22,
        release: 0.48,
        gain: 0.14,
      });
      scheduleTone(ctx, dest, {
        wave: 'triangle',
        freq: 330,
        endFreq: 1320,
        startOffset: 0.08,
        duration: 1.0,
        attack: 0.22,
        release: 0.52,
        gain: 0.08,
        lowpassHz: 2400,
      });
      scheduleNoise(ctx, dest, {
        startOffset: 0.25,
        duration: 0.95,
        filterType: 'bandpass',
        freq: 260,
        endFreq: 1500,
        q: 1.2,
        attack: 0.2,
        gain: 0.09,
      });
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 1046.5,
        startOffset: 1.02,
        duration: 0.55,
        attack: 0.06,
        release: 0.42,
        gain: 0.09,
      });
      break;
    }

    default: {
      // Safe soft fallback for any unknown custom SFX id
      scheduleTone(ctx, dest, {
        wave: 'sine',
        freq: 520,
        endFreq: 380,
        duration: 0.055,
        attack: 0.006,
        release: 0.035,
        gain: 0.1,
      });
      break;
    }
  }
}
