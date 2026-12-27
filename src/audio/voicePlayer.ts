/**
 * Single-instance HTMLAudioElement voice player.
 * Guarantees two voice messages NEVER overlap by fading out and stopping any previous clip.
 */

let audioEl: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;
let activeToken = 0;
let activeFadeTimer: number | null = null;
let activeOnEnded: (() => void) | null = null;

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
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

function ensureAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.preload = 'auto';
  }
  return audioEl;
}

export function isVoicePlaying(): boolean {
  return Boolean(audioEl && !audioEl.paused && !audioEl.ended);
}

export function setVoiceVolume(volume: number): void {
  if (audioEl) {
    audioEl.volume = clamp01(volume);
  }
}

/**
 * Stop current voice immediately with a very short fade-out (~55ms) so there are no pops
 * and two voices never overlap.
 */
export function stopVoice(): void {
  activeToken += 1;
  const stopToken = activeToken;
  clearFadeTimer();

  const el = audioEl;
  const endedCb = activeOnEnded;
  activeOnEnded = null;

  if (!el || el.paused) {
    revokeCurrentUrl();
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
      el.pause();
      el.currentTime = 0;
      el.removeAttribute('src');
      el.load();
      revokeCurrentUrl();
      endedCb?.();
    }
  }, stepMs);
}

/**
 * Play a Blob or URL string through the single shared voice element.
 * Stops any previously playing clip immediately before starting the new one.
 */
export async function playBlobOrUrl(
  source: Blob | string,
  volume: number,
  onEnded?: () => void
): Promise<boolean> {
  const el = ensureAudioElement();
  if (!el) return false;

  // Immediately interrupt any previous clip cleanly without waiting for an interval fade
  activeToken += 1;
  const playToken = activeToken;
  clearFadeTimer();

  if (activeOnEnded) {
    const prevCb = activeOnEnded;
    activeOnEnded = null;
    prevCb();
  }

  try {
    el.pause();
    el.currentTime = 0;
  } catch {
    // ignore reset errors on unloaded element
  }
  revokeCurrentUrl();

  const srcUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
  if (typeof source !== 'string') {
    currentObjectUrl = srcUrl;
  }

  activeOnEnded = onEnded ?? null;

  const finalize = () => {
    if (playToken !== activeToken) return;
    el.onended = null;
    el.onerror = null;
    revokeCurrentUrl();
    const cb = activeOnEnded;
    activeOnEnded = null;
    cb?.();
  };

  el.onended = finalize;
  el.onerror = finalize;
  el.src = srcUrl;
  el.volume = clamp01(volume);

  try {
    await el.play();
    if (playToken !== activeToken) {
      el.pause();
      return false;
    }
    return true;
  } catch {
    finalize();
    return false;
  }
}
