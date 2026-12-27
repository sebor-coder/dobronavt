/**
 * Single-instance HTMLAudioElement voice player.
 * Guarantees two voice clips NEVER overlap by fading out and stopping any previous clip.
 * Designed for iPadOS Safari compatibility (playsinline + one-time silent WAV unlock).
 */

export type VoiceStateListener = (playing: boolean, key: string | null) => void;

export interface PlayVoiceOptions {
  /** Logical voice key (e.g. voiceId from ORBI_VOICE_FILES or Dad message id). */
  key?: string;
  /** Invoked once playback actually begins. */
  onStart?: () => void;
  /** Invoked if loading/decoding/playback fails (distinct from natural completion). */
  onError?: () => void;
}

// Tiny valid 16-bit PCM mono silent WAV (zero samples) to unlock HTMLAudioElement on iPadOS Safari.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

type InlineAudioElement = HTMLAudioElement & {
  playsInline?: boolean;
};

let audioEl: InlineAudioElement | null = null;
let currentObjectUrl: string | null = null;
let activeToken = 0;
let activeFadeTimer: number | null = null;
let activeOnEnded: (() => void) | null = null;
let activeOnError: (() => void) | null = null;

let mediaUnlocked = false;
let currentPlaying = false;
let currentKey: string | null = null;
let targetVolume = 0.9;

const stateListeners = new Set<VoiceStateListener>();

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
}

function emitVoiceState(playing: boolean, key: string | null): void {
  const nextKey = playing ? key : null;
  if (currentPlaying === playing && currentKey === nextKey) return;
  currentPlaying = playing;
  currentKey = nextKey;
  stateListeners.forEach((cb) => {
    try {
      cb(currentPlaying, currentKey);
    } catch {
      // Never let a UI subscriber break audio state updates.
    }
  });
}

function revokeCurrentUrl(): void {
  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
}

function clearFadeTimer(): void {
  if (activeFadeTimer !== null) {
    window.clearInterval(activeFadeTimer);
    activeFadeTimer = null;
  }
}

function ensureAudioElement(): InlineAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!audioEl) {
    const el = new Audio() as InlineAudioElement;
    el.preload = 'auto';
    el.playsInline = true;
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
    audioEl = el;
  }
  return audioEl;
}

function resetElement(el: InlineAudioElement): void {
  el.onended = null;
  el.onerror = null;
  try {
    el.pause();
    el.currentTime = 0;
  } catch {
    // Ignore reset errors on unloaded element.
  }
  el.removeAttribute('src');
  try {
    el.load();
  } catch {
    // Ignore load errors during cleanup.
  }
  revokeCurrentUrl();
}

/**
 * Plays a tiny silent inline WAV data URI once on the first user gesture
 * so iPadOS Safari unlocks the shared HTMLAudioElement for automatic subsequent voiceover playback.
 */
export function unlockMediaElement(): void {
  if (mediaUnlocked) return;
  const el = ensureAudioElement();
  if (!el) return;

  // Never interrupt an active real voice clip.
  if (currentPlaying || activeOnEnded !== null || (!el.paused && !el.ended)) {
    mediaUnlocked = true;
    return;
  }

  const unlockToken = activeToken;
  try {
    el.muted = false;
    el.volume = 1;
    el.src = SILENT_WAV_DATA_URI;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      void playPromise
        .then(() => {
          mediaUnlocked = true;
          // Only clean up if no real clip started while unlocking.
          if (activeToken === unlockToken) {
            resetElement(el);
            el.volume = targetVolume;
          }
        })
        .catch(() => {
          // Will retry on the next real user gesture.
          if (activeToken === unlockToken) {
            el.removeAttribute('src');
            el.volume = targetVolume;
          }
        });
    } else {
      mediaUnlocked = true;
      resetElement(el);
      el.volume = targetVolume;
    }
  } catch {
    // Will retry on the next real user gesture.
  }
}

export function isVoicePlaying(): boolean {
  return currentPlaying;
}

export function getCurrentVoiceKey(): string | null {
  return currentKey;
}

export function subscribeVoiceState(cb: VoiceStateListener): () => void {
  stateListeners.add(cb);
  return () => {
    stateListeners.delete(cb);
  };
}

export function setVoiceVolume(volume: number): void {
  targetVolume = clamp01(volume);
  if (audioEl) {
    audioEl.volume = targetVolume;
  }
}

/**
 * Smoothly fade out and stop the current voice clip (~55ms) so there are no pops.
 */
export function stopVoice(): void {
  activeToken += 1;
  const stopToken = activeToken;
  clearFadeTimer();

  const el = audioEl;
  const endedCb = activeOnEnded;
  activeOnEnded = null;
  activeOnError = null;

  if (!el || el.paused) {
    if (el) {
      el.onended = null;
      el.onerror = null;
    }
    revokeCurrentUrl();
    emitVoiceState(false, null);
    endedCb?.();
    return;
  }

  const startVol = el.volume;
  const steps = 4;
  const stepMs = 14;
  let step = 0;

  activeFadeTimer = window.setInterval(() => {
    if (stopToken !== activeToken) {
      clearFadeTimer();
      return;
    }
    step += 1;
    el.volume = Math.max(0, startVol * (1 - step / steps));
    if (step >= steps) {
      clearFadeTimer();
      resetElement(el);
      el.volume = targetVolume;
      emitVoiceState(false, null);
      endedCb?.();
    }
  }, stepMs);
}

/**
 * Quick non-blocking micro-fade before switching to a new clip so there are no clicks or overlaps.
 */
function fadeOutBeforeSwitch(el: InlineAudioElement, expectedToken: number): Promise<void> {
  if (el.paused || el.ended || el.volume <= 0.01) {
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Ignore reset errors.
    }
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const startVol = el.volume;
    const steps = 2;
    const stepMs = 12;
    let step = 0;

    clearFadeTimer();
    activeFadeTimer = window.setInterval(() => {
      if (expectedToken !== activeToken) {
        clearFadeTimer();
        resolve();
        return;
      }
      step += 1;
      el.volume = Math.max(0, startVol * (1 - step / steps));
      if (step >= steps) {
        clearFadeTimer();
        try {
          el.pause();
          el.currentTime = 0;
        } catch {
          // Ignore reset errors.
        }
        resolve();
      }
    }, stepMs);
  });
}

/**
 * Play a Blob or URL string through the single shared voice element.
 * Smoothly fades/stops any previously playing clip before starting the new one.
 */
export async function playBlobOrUrl(
  source: Blob | string,
  volume: number,
  onEnded?: () => void,
  options?: PlayVoiceOptions
): Promise<boolean> {
  const el = ensureAudioElement();
  if (!el) {
    options?.onError?.();
    onEnded?.();
    return false;
  }

  activeToken += 1;
  const playToken = activeToken;
  clearFadeTimer();

  // Notify the interrupted clip immediately so its caller can reset state cleanly.
  const prevEnded = activeOnEnded;
  activeOnEnded = null;
  activeOnError = null;
  el.onended = null;
  el.onerror = null;

  if (prevEnded) {
    prevEnded();
  }

  const key = options?.key ?? (typeof source === 'string' ? source : 'blob');
  targetVolume = clamp01(volume);

  if (!el.paused && !el.ended) {
    await fadeOutBeforeSwitch(el, playToken);
    if (playToken !== activeToken) {
      return false;
    }
  }

  revokeCurrentUrl();

  const srcUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
  if (typeof source !== 'string') {
    currentObjectUrl = srcUrl;
  }

  activeOnEnded = onEnded ?? null;
  activeOnError = options?.onError ?? null;

  let settled = false;
  const finish = (errored: boolean) => {
    if (settled || playToken !== activeToken) return;
    settled = true;
    el.onended = null;
    el.onerror = null;
    revokeCurrentUrl();
    const endedCb = activeOnEnded;
    const errorCb = activeOnError;
    activeOnEnded = null;
    activeOnError = null;
    emitVoiceState(false, null);
    if (errored) {
      errorCb?.();
    }
    endedCb?.();
  };

  el.onended = () => finish(false);
  el.onerror = () => finish(true);
  el.muted = false;
  el.volume = targetVolume;
  el.src = srcUrl;

  try {
    await el.play();
    if (playToken !== activeToken) {
      try {
        el.pause();
      } catch {
        // Ignore pause error during superseding play.
      }
      return false;
    }
    mediaUnlocked = true;
    emitVoiceState(true, key);
    options?.onStart?.();
    return true;
  } catch {
    finish(true);
    return false;
  }
}
