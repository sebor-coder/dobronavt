import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Radio, Volume2, X } from 'lucide-react';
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

const BUBBLE_AUTO_HIDE_MS = 7200;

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
  const dadMessages = useAppStore((s) => s.dadMessages);
  const markDadMessageListened = useAppStore((s) => s.markDadMessageListened);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const droidName = useAppStore((s) => s.profile.droidName);

  const [isPlayingDad, setIsPlayingDad] = useState(false);
  const isPlayingDadRef = useRef(false);
  isPlayingDadRef.current = isPlayingDad;

  const contextBodyId = bodyId !== undefined ? bodyId : activeView === 'map' ? null : selectedBodyId;
  const dadMsg = useMemo(
    () => pickDadMessageForContext(dadMessages, contextBodyId),
    [dadMessages, contextBodyId]
  );

  const hasUnreadDadMsg = Boolean(dadMsg && !dadMsg.listenedAt);

  // Auto-dismiss compact speech bubble after ~7s
  useEffect(() => {
    if (!orbiBubble) return;
    const timer = window.setTimeout(() => {
      clearOrbiBubble();
    }, BUBBLE_AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [orbiBubble, clearOrbiBubble]);

  // Ensure dad-playing state resets only when widget unmounts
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

  const handleTapOrbi = () => {
    audioEngine.unlock();
    if (onTapHint) {
      onTapHint();
      return;
    }
    const nextMood: OrbiMood = orbiBubble?.mood === 'curious' ? 'happy' : 'curious';
    audioEngine.playOrbiMood(nextMood);
    if (!orbiBubble) {
      sayOrbi('Я рядом, Капитан {captainName}! Попробуем что-нибудь новое?', nextMood);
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

  return (
    <div
      className={`pointer-events-none fixed bottom-4 left-4 z-30 flex items-end gap-3 sm:bottom-6 sm:left-6 ${className}`}
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
      }}
    >
      {/* Orbi floating medallion button (>= 76x76px tactile touch target) */}
      <div className="pointer-events-auto relative flex flex-col items-start">
        <button
          type="button"
          onClick={handleTapOrbi}
          aria-label={`Поговорить с ${droidName}`}
          className={`group relative flex h-[80px] w-[80px] shrink-0 cursor-pointer items-center justify-center rounded-full p-1 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
            currentMood === 'dad-transmission'
              ? 'ring-2 ring-[#FFD166]/90 shadow-[0_0_24px_rgba(255,209,102,0.45)]'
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

      {/* Beside Orbi: Speech Bubble (stacked above Dad HQ button when both visible) */}
      <div className="flex max-w-[min(360px,54vw)] flex-col items-start gap-2 pb-1">
        <AnimatePresence mode="wait">
          {orbiBubble && (
            <motion.button
              key={orbiBubble.id}
              type="button"
              onClick={() => {
                audioEngine.playSfx('ui_tap');
                clearOrbiBubble();
              }}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className={`pointer-events-auto cockpit-elevated relative cursor-pointer rounded-2xl rounded-bl-sm px-4 py-2.5 text-left text-[15px] leading-snug text-[#F4F7FC] transition-opacity hover:opacity-95 active:scale-[0.99] ${
                orbiBubble.mood === 'dad-transmission'
                  ? 'border-[#FFD166]/60'
                  : 'border-[#B8D6FF]/32'
              }`}
              title="Нажми, чтобы скрыть"
            >
              <div className="flex items-start gap-2">
                <p className="line-clamp-3 font-medium tracking-[0.01em]">{orbiBubble.text}</p>
                <span
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 rounded-full p-0.5 text-[#8FA2C4]"
                >
                  <X className="h-3.5 w-3.5" />
                </span>
              </div>
            </motion.button>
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
