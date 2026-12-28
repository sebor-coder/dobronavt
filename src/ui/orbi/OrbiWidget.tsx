import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Radio, Square, Volume2, X } from 'lucide-react';
import { audioEngine } from '@/audio/AudioEngine';
import { useAppStore } from '@/store/useAppStore';
import type { DadMessageSpec, OrbiMood } from '@/types';
import { OrbiAvatar } from './OrbiAvatar';

export interface OrbiWidgetProps {
  /** Optional celestial body context for matching Dad HQ messages. */
  bodyId?: string | null;
  /** Optional contextual hint handler invoked when the child taps Orbi. */
  onTapHint?: () => void;
  /** Optional override for reduced motion setting. */
  reducedMotion?: boolean;
  /** Optional extra positioning classes (defaults to bottom-left safe floating HUD). */
  className?: string;
}

const BUBBLE_AUTO_HIDE_MS = 7000;
const ORBI_TAPPED_STORAGE_KEY = 'dobronavt:orbi_tapped';

const WAVE_BARS = [
  { id: 'b1', color: '#45E6F5', heights: [5, 13, 6], duration: 0.56, delay: 0 },
  { id: 'b2', color: '#FFD166', heights: [8, 16, 7], duration: 0.48, delay: 0.12 },
  { id: 'b3', color: '#45E6F5', heights: [6, 15, 5], duration: 0.62, delay: 0.24 },
  { id: 'b4', color: '#FFD166', heights: [5, 11, 6], duration: 0.52, delay: 0.08 },
] as const;

function readHasTappedOrbi(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(ORBI_TAPPED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHasTappedOrbi(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ORBI_TAPPED_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage errors (private browsing / quota).
  }
}

function readBubbleVoiceId(bubble: { voiceId?: string } | null): string | undefined {
  if (!bubble) return undefined;
  return typeof bubble.voiceId === 'string' && bubble.voiceId.length > 0 ? bubble.voiceId : undefined;
}

function pickDadMessageForContext(
  messages: DadMessageSpec[],
  selectedBodyId: string | null
): DadMessageSpec | null {
  if (messages.length === 0) return null;

  // Prefer an unlistened message matching the current body, then any matching body,
  // then 'welcome' / 'general'.
  const exact = messages.filter((m) => selectedBodyId && m.targetBodyId === selectedBodyId);
  const exactUnlistened = exact.find((m) => !m.listenedAt);
  if (exactUnlistened) return exactUnlistened;
  if (exact.length > 0) return exact[0];

  const general = messages.filter(
    (m) => m.targetBodyId === 'welcome' || m.targetBodyId === 'general'
  );
  const generalUnlistened = general.find((m) => !m.listenedAt);
  if (generalUnlistened) return generalUnlistened;
  if (general.length > 0) return general[0];

  return null;
}

function VoiceWaveBars({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-[18px] shrink-0 items-center gap-[3px] px-0.5"
    >
      {WAVE_BARS.map((bar) => (
        <motion.span
          key={bar.id}
          className="w-[3px] rounded-full"
          style={{
            backgroundColor: bar.color,
            height: reducedMotion ? 10 : bar.heights[0],
            boxShadow: `0 0 6px ${bar.color}88`,
          }}
          animate={
            reducedMotion
              ? { height: 10, opacity: 0.9 }
              : { height: [...bar.heights], opacity: [0.75, 1, 0.75] }
          }
          transition={
            reducedMotion
              ? { duration: 0.2 }
              : {
                  duration: bar.duration,
                  repeat: Infinity,
                  ease: 'easeInOut',
                  delay: bar.delay,
                }
          }
        />
      ))}
    </span>
  );
}

export function OrbiWidget({
  bodyId,
  onTapHint,
  reducedMotion = false,
  className = '',
}: OrbiWidgetProps) {
  const orbiBubble = useAppStore((s) => s.orbiBubble);
  const clearOrbiBubble = useAppStore((s) => s.clearOrbiBubble);
  const selectedBodyId = useAppStore((s) => s.selectedBodyId);
  const activeView = useAppStore((s) => s.activeView);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
  const dadMessages = useAppStore((s) => s.dadMessages);
  const markDadMessageListened = useAppStore((s) => s.markDadMessageListened);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const droidName = useAppStore((s) => s.profile.droidName);

  const [isSpeaking, setIsSpeaking] = useState(() => audioEngine.isOrbiSpeaking());
  const [isPlayingDad, setIsPlayingDad] = useState(false);
  const [hasTappedOrbi, setHasTappedOrbi] = useState(() => readHasTappedOrbi());

  const isPlayingDadRef = useRef(false);
  isPlayingDadRef.current = isPlayingDad;

  const lastSpokenBubbleIdRef = useRef<string | null>(null);

  const bubbleVoiceId = readBubbleVoiceId(orbiBubble as { voiceId?: string } | null);
  const contextBodyId = bodyId !== undefined ? bodyId : activeView === 'map' ? null : selectedBodyId;
  const dadMsg = useMemo(
    () => pickDadMessageForContext(dadMessages, contextBodyId),
    [dadMessages, contextBodyId]
  );

  const hasUnreadDadMsg = Boolean(dadMsg && !dadMsg.listenedAt);

  // Subscribe to global speaking state (real MP3 / Dad audio playback).
  useEffect(() => {
    setIsSpeaking(audioEngine.isOrbiSpeaking());
    return audioEngine.subscribeSpeaking(setIsSpeaking);
  }, []);

  // Auto-play each new orbiBubble with a voiceId (or direct audioUrl) exactly ONCE.
  useEffect(() => {
    if (!orbiBubble) return;
    if (lastSpokenBubbleIdRef.current === orbiBubble.id) return;

    const voiceId = readBubbleVoiceId(orbiBubble as { voiceId?: string });
    if (voiceId) {
      lastSpokenBubbleIdRef.current = orbiBubble.id;
      void audioEngine.playOrbiVoice(voiceId, orbiBubble.mood);
      return;
    }

    if (orbiBubble.audioUrl) {
      lastSpokenBubbleIdRef.current = orbiBubble.id;
      void audioEngine.playOrbiVoiceByUrl(orbiBubble.audioUrl, orbiBubble.id);
    }
  }, [orbiBubble]);

  // Auto-dismiss compact speech bubble ONLY when Orbi is NOT speaking (4500ms after speech ends).
  useEffect(() => {
    if (!orbiBubble || isSpeaking || isPlayingDad) return;
    const timer = window.setTimeout(() => {
      clearOrbiBubble();
    }, BUBBLE_AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [orbiBubble, isSpeaking, isPlayingDad, clearOrbiBubble]);

  // Ensure dad-playing state resets only when widget unmounts.
  useEffect(() => {
    return () => {
      if (isPlayingDadRef.current) {
        audioEngine.stopVoice();
      }
    };
  }, []);

  const currentMood: OrbiMood = isPlayingDad
    ? 'dad-transmission'
    : orbiBubble?.mood ?? (hasUnreadDadMsg ? 'dad-transmission' : 'idle');

  const markOrbiTapped = () => {
    if (!hasTappedOrbi) {
      setHasTappedOrbi(true);
      writeHasTappedOrbi();
    }
  };

  const handleTapOrbi = () => {
    audioEngine.unlock();
    markOrbiTapped();
    if (onTapHint) {
      onTapHint();
      return;
    }
    const nextMood: OrbiMood = orbiBubble?.mood === 'curious' ? 'happy' : 'curious';
    audioEngine.playOrbiMood(nextMood);
    if (!orbiBubble) {
      sayOrbi('Попробуй нажать на Землю или Солнце — там ждут классные опыты!', nextMood, 'map_idle_hint');
    }
  };

  const handlePlayDadMessage = () => {
    if (!dadMsg) return;
    audioEngine.unlock();

    if (isPlayingDad) {
      audioEngine.stopVoice();
      setIsPlayingDad(false);
      return;
    }

    setIsPlayingDad(true);
    markDadMessageListened(dadMsg.id);
    sayOrbi(
      dadMsg.transcript
        ? dadMsg.transcript
        : 'Капитан {captainName}, входящее сообщение из Центра управления от папы!',
      'dad-transmission'
    );

    void audioEngine.playDadMessage(dadMsg, () => {
      setIsPlayingDad(false);
    });
  };

  const handleReplayOrStopBubbleVoice = () => {
    if (!orbiBubble) return;
    audioEngine.unlock();

    if (isSpeaking || isPlayingDad) {
      audioEngine.stopVoice();
      if (isPlayingDad) setIsPlayingDad(false);
      return;
    }

    if (bubbleVoiceId) {
      void audioEngine.playOrbiVoice(bubbleVoiceId, orbiBubble.mood);
      return;
    }

    if (orbiBubble.audioUrl) {
      void audioEngine.playOrbiVoiceByUrl(orbiBubble.audioUrl, orbiBubble.id);
      return;
    }

    if (dadMsg && orbiBubble.mood === 'dad-transmission') {
      handlePlayDadMessage();
      return;
    }

    audioEngine.playOrbiMood(orbiBubble.mood, { skipCooldown: true });
  };

  const handleDismissBubble = () => {
    audioEngine.playSfx('ui_tap');
    if (isSpeaking && !isPlayingDad) {
      audioEngine.stopVoice();
    }
    clearOrbiBubble();
  };

  const canReplayBubble = Boolean(bubbleVoiceId || orbiBubble?.audioUrl || isSpeaking || isPlayingDad);
  const showSpeakingGlow = isSpeaking && !isPlayingDad;

  return (
    <div
      className={`pointer-events-none fixed bottom-4 left-4 z-30 flex items-end gap-3 sm:bottom-6 sm:left-6 ${className}`}
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
      }}
    >
      {/* Orbi floating medallion button (>= 76x76px tactile touch target) */}
      <div className="pointer-events-auto relative flex flex-col items-center">
        <div className="relative">
          {/* Soft pulsing cyan/gold speaking ring */}
          {showSpeakingGlow && (
            <motion.span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-[5px] rounded-full"
              style={{
                background:
                  'conic-gradient(from 0deg, rgba(69,230,245,0.85), rgba(255,209,102,0.85), rgba(69,230,245,0.85))',
                filter: 'blur(3px)',
              }}
              animate={
                reducedMotion
                  ? { opacity: 0.7 }
                  : { opacity: [0.45, 0.95, 0.45], scale: [0.98, 1.05, 0.98] }
              }
              transition={
                reducedMotion
                  ? { duration: 0.2 }
                  : { duration: 1.35, repeat: Infinity, ease: 'easeInOut' }
              }
            />
          )}

          <button
            type="button"
            onClick={handleTapOrbi}
            aria-label={`Поговорить с ${droidName}`}
            className={`group relative flex h-[80px] w-[80px] shrink-0 cursor-pointer items-center justify-center rounded-full p-1 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
              currentMood === 'dad-transmission'
                ? 'ring-2 ring-[#FFD166]/90 shadow-[0_0_24px_rgba(255,209,102,0.45)]'
                : showSpeakingGlow
                  ? 'ring-2 ring-[#45E6F5]/85 shadow-[0_0_26px_rgba(69,230,245,0.5),0_0_16px_rgba(255,209,102,0.3)]'
                  : 'ring-1 ring-[#45E6F5]/45 shadow-[0_8px_28px_rgba(5,9,24,0.6),0_0_18px_rgba(69,230,245,0.22)]'
            }`}
            style={{
              background:
                currentMood === 'dad-transmission'
                  ? 'radial-gradient(circle at 35% 30%, rgba(255,209,102,0.34), rgba(20,30,54,0.92) 72%)'
                  : 'radial-gradient(circle at 35% 30%, rgba(69,230,245,0.26), rgba(20,30,54,0.92) 72%)',
            }}
          >
            {/* Outer subtle glass ring */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[3px] rounded-full border border-white/20"
            />
            <OrbiAvatar
              mood={currentMood}
              variant="portrait"
              size={68}
              reducedMotion={reducedMotion}
              className="translate-y-[1px]"
            />
          </button>
        </div>

        {/* Non-intrusive tiny caption badge until the user taps Orbi for the first time */}
        <AnimatePresence>
          {!hasTappedOrbi && (
            <motion.span
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 0.92, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 2 }}
              transition={{ duration: 0.25 }}
              className="pointer-events-none mt-1 rounded-full border border-[#45E6F5]/35 bg-[#0F182D]/82 px-2 py-0.5 text-[11px] font-semibold tracking-[0.02em] text-[#BEEAF7] shadow-sm backdrop-blur-sm"
            >
              Подсказка
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Beside Orbi: Speech Bubble (stacked above Dad HQ button when both visible) */}
      <div className="flex max-w-[min(420px,46vw)] flex-col items-start gap-2 pb-1">
        <AnimatePresence mode="wait">
          {orbiBubble && !isFactOverlayOpen && (
            <motion.div
              key={orbiBubble.id}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className={`pointer-events-auto cockpit-elevated relative rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-left text-[15px] leading-snug text-[#F4F7FC] ${
                orbiBubble.mood === 'dad-transmission'
                  ? 'border-[#FFD166]/60'
                  : showSpeakingGlow
                    ? 'border-[#45E6F5]/60 shadow-[0_0_20px_rgba(69,230,245,0.2)]'
                    : 'border-[#B8D6FF]/32'
              }`}
            >
              <div className="flex items-start gap-2">
                {canReplayBubble && (
                  <button
                    type="button"
                    onClick={handleReplayOrStopBubbleVoice}
                    aria-label={isSpeaking || isPlayingDad ? 'Остановить озвучку' : 'Повторить озвучку'}
                    title={isSpeaking || isPlayingDad ? 'Стоп' : 'Повторить'}
                    className={`mt-0.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-transform active:scale-92 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
                      isSpeaking || isPlayingDad
                        ? 'border-[#FFD166]/70 bg-[#FFD166]/18 text-[#FFD166]'
                        : 'border-[#45E6F5]/45 bg-[#45E6F5]/14 text-[#7CECF7] hover:bg-[#45E6F5]/22'
                    }`}
                  >
                    {isSpeaking || isPlayingDad ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleDismissBubble}
                  className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 text-left transition-opacity hover:opacity-95"
                  title="Нажми, чтобы скрыть"
                >
                  <span className="text-[14px] leading-[1.35] font-medium tracking-[0.01em]">{orbiBubble.text}</span>
                </button>

                <div className="mt-0.5 flex shrink-0 items-center gap-1.5">
                  {isSpeaking && <VoiceWaveBars reducedMotion={reducedMotion} />}
                  <button
                    type="button"
                    onClick={handleDismissBubble}
                    aria-label="Скрыть сообщение"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#8FA2C4] transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Warm gold glowing "ЦУП: Папа!" button — only visible when a matching DadMessageSpec exists */}
        {dadMsg && (
          <motion.button
            type="button"
            onClick={handlePlayDadMessage}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            whileTap={{ scale: 0.96 }}
            aria-label={isPlayingDad ? 'Остановить сообщение от папы' : 'Послушать сообщение от папы'}
            className={`pointer-events-auto flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-[#FFE599]/80 px-4 py-2 font-display text-[15px] font-bold tracking-[0.01em] text-[#131926] shadow-[0_0_20px_rgba(255,209,102,0.48),0_4px_14px_rgba(5,9,24,0.45)] transition-transform ${
              hasUnreadDadMsg && !reducedMotion ? 'animate-gentle-pulse' : ''
            }`}
            style={{
              background: 'linear-gradient(135deg, #FFE082 0%, #FFD166 55%, #F5A623 100%)',
            }}
          >
            {isPlayingDad ? (
              <Volume2 className="h-5 w-5 shrink-0" />
            ) : (
              <Radio className="h-5 w-5 shrink-0" />
            )}
            <span>{isPlayingDad ? 'Папа на связи...' : 'ЦУП: Папа!'}</span>
            {hasUnreadDadMsg && !isPlayingDad && (
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full bg-[#131926]/80"
              />
            )}
          </motion.button>
        )}
      </div>
    </div>
  );
}
