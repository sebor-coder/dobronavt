import { useEffect, useRef, useState } from 'react';
import { Award, BookOpen, ChevronRight, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { BRANCH_META } from '@/data/branches';
import { useAppStore } from '@/store/useAppStore';

const SPARK_OFFSETS = [
  { x: -28, y: -22 },
  { x: 28, y: -20 },
  { x: -30, y: 18 },
  { x: 30, y: 20 },
];

const CORE_DURATION_MS = 4200;
const BONUS_DURATION_MS = 3200;
const QUEUED_GAP_MS = 300;

/**
 * Non-blocking, calm celebratory toast pill positioned in the safe top-left slot
 * on iPad landscape (1024×768 & 1180×820).
 * - ZERO full-screen backdrop, ZERO role="dialog", ZERO pointer interception!
 * - NEVER interrupts active voiceover, never blocks sliders or 3D scenes.
 * - Supports showAfterAt delay, coalesced core+bonus copy, swipe-left dismiss & hold-to-pause.
 */
export function StampCelebration() {
  const queue = useAppStore((s) => s.rewardQueue);
  const activeView = useAppStore((s) => s.activeView);
  const selectedBodyId = useAppStore((s) => s.selectedBodyId);
  const restRitualPhase = useAppStore((s) => s.restRitualPhase);
  const parentalGateOpen = useAppStore((s) => s.parentalGateOpen);
  const isPortrait = useAppStore((s) => s.isPortrait);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
  const dismiss = useAppStore((s) => s.dismissStampCelebration);
  const openLogbook = useAppStore((s) => s.openLogbook);
  const reducedMotionOverride = useAppStore((s) => s.settings.reducedMotionOverride);

  const reduced = reducedMotionOverride === 'on';
  const head = queue[0] ?? null;

  const [readyToShowId, setReadyToShowId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const soundPlayedForRef = useRef<string | null>(null);
  const remainingRef = useRef<number>(CORE_DURATION_MS);
  const lastTickRef = useRef<number>(0);

  // Wait for showAfterAt so the 3D wonder finishes before the quiet badge glides in
  useEffect(() => {
    if (!head) {
      setReadyToShowId(null);
      return;
    }
    const now = Date.now();
    const wait = Math.max(0, head.showAfterAt - now);
    if (wait === 0) {
      setReadyToShowId(head.id);
      return;
    }
    setReadyToShowId(null);
    const t = window.setTimeout(() => setReadyToShowId(head.id), wait);
    return () => window.clearTimeout(t);
  }, [head]);

  const hiddenBySystemModal =
    isPortrait ||
    isFactOverlayOpen ||
    parentalGateOpen ||
    activeView === 'parent' ||
    activeView === 'onboarding' ||
    restRitualPhase === 'choose_discovery' ||
    restRitualPhase === 'sleeping';

  const visibleItem = head && readyToShowId === head.id && !hiddenBySystemModal ? head : null;
  const durationMs = visibleItem?.kind === 'core' ? CORE_DURATION_MS : BONUS_DURATION_MS;

  // Soft chime ONCE per visible toast (ducked automatically while Orbi speaks!)
  useEffect(() => {
    if (!visibleItem) return;
    if (soundPlayedForRef.current === visibleItem.id) return;
    soundPlayedForRef.current = visibleItem.id;
    audioEngine.unlock();
    audioEngine.playSfx('stamp_hit');
    remainingRef.current = visibleItem.kind === 'core' ? CORE_DURATION_MS : BONUS_DURATION_MS;
    lastTickRef.current = Date.now();
  }, [visibleItem]);

  // Auto-dismiss timer with hold-to-pause support
  useEffect(() => {
    if (!visibleItem || paused) return;
    lastTickRef.current = Date.now();
    const t = window.setTimeout(() => {
      dismiss(visibleItem.id);
    }, Math.max(250, remainingRef.current));
    return () => {
      const elapsed = Date.now() - lastTickRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      window.clearTimeout(t);
    };
  }, [visibleItem, paused, dismiss]);

  // Safe gap before next queued item shows
  useEffect(() => {
    if (!visibleItem && head && readyToShowId === head.id && !hiddenBySystemModal) {
      const gap = window.setTimeout(() => setReadyToShowId(head.id), QUEUED_GAP_MS);
      return () => window.clearTimeout(gap);
    }
    return undefined;
  }, [visibleItem, head, readyToShowId, hiddenBySystemModal]);

  // Adaptive non-overlapping top anchor verified against 1024×768 & 1180×820 matrix
  const topPx =
    activeView === 'lab'
      ? selectedBodyId === 'mars'
        ? 250
        : selectedBodyId === 'sun'
          ? 224
          : 188
      : 136;

  const accentColor = visibleItem
    ? visibleItem.kind === 'core'
      ? BRANCH_META[visibleItem.branch].colorHex
      : '#FFD166'
    : '#FFD166';

  return (
    <div
      className="pointer-events-none fixed z-[55]"
      style={{
        left: 'max(24px, env(safe-area-inset-left))',
        top: `max(${topPx}px, calc(env(safe-area-inset-top) + ${topPx - 20}px))`,
        width: 'min(344px, calc(100vw - 380px))',
      }}
      role="status"
      aria-live="polite"
    >
      <AnimatePresence mode="wait">
        {visibleItem && (
          <motion.div
            key={visibleItem.id}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: -34, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -28, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 340, damping: 26 }}
            drag={reduced ? false : 'x'}
            dragConstraints={{ left: -120, right: 0 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.x < -48) {
                dismiss(visibleItem.id);
              }
            }}
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            onPointerCancel={() => setPaused(false)}
            className="pointer-events-auto relative flex min-h-[76px] items-center gap-3 overflow-hidden rounded-[22px] border-[1.5px] px-3 py-2.5 select-none"
            style={{
              backgroundColor: 'rgba(20, 31, 58, 0.94)',
              borderColor: `${accentColor}99`,
              boxShadow: `0 10px 28px rgba(5, 9, 24, 0.54), 0 0 22px ${accentColor}30, inset 0 1px 0 rgba(255,255,255,0.22)`,
            }}
          >
            {/* Medallion with 4 gentle localized sparks */}
            <div className="relative flex h-[52px] w-[52px] shrink-0 items-center justify-center">
              {!reduced &&
                SPARK_OFFSETS.map((pt, i) => (
                  <motion.span
                    key={i}
                    initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                    animate={{ opacity: [0, 1, 0], scale: [0.4, 1.1, 0.3], x: pt.x, y: pt.y }}
                    transition={{ duration: 0.72, delay: 0.08 + i * 0.03, ease: 'easeOut' }}
                    className="pointer-events-none absolute h-[6px] w-[6px] rounded-full"
                    style={{ backgroundColor: i % 2 === 0 ? '#FFD166' : accentColor }}
                  />
                ))}

              <motion.div
                initial={reduced ? { scale: 1 } : { scale: 1.35, rotate: -14 }}
                animate={{ scale: 1, rotate: -4 }}
                transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                className="flex h-[50px] w-[50px] items-center justify-center rounded-full border-2"
                style={{
                  borderColor: accentColor,
                  background: `radial-gradient(circle at 30% 28%, ${accentColor}4A, #141E36 74%)`,
                }}
              >
                {visibleItem.kind === 'core' ? (
                  <Award size={26} color={accentColor} strokeWidth={2.3} />
                ) : (
                  <Star size={25} color="#FFD166" fill="#FFD166" strokeWidth={2} />
                )}
              </motion.div>
            </div>

            {/* Copy */}
            <div className="min-w-0 flex-1 leading-tight">
              <div
                className="font-display text-[12px] font-bold uppercase tracking-[0.06em]"
                style={{ color: accentColor }}
              >
                {visibleItem.kind === 'core'
                  ? 'Штамп получен!'
                  : 'Звезда любопытства!'}
              </div>
              <div className="font-display mt-0.5 line-clamp-2 text-[16px] font-bold text-[#F4F7FC]">
                {visibleItem.title}
              </div>
              {visibleItem.extraBonusTitle && (
                <div className="mt-0.5 truncate text-[12px] font-bold text-[#FFD166]">
                  + ★ {visibleItem.extraBonusTitle}
                </div>
              )}
            </div>

            {/* Right 48×48+ Logbook jump button */}
            <button
              type="button"
              aria-label="Открыть в Журнале"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playSfx('ui_tap');
                dismiss(visibleItem.id);
                openLogbook('stamps');
              }}
              className="flex h-[48px] min-w-[48px] shrink-0 cursor-pointer items-center justify-center gap-0.5 rounded-[15px] border px-2 text-[#F4F7FC] transition-transform active:scale-95"
              style={{
                backgroundColor: `${accentColor}22`,
                borderColor: `${accentColor}55`,
              }}
            >
              <BookOpen size={18} strokeWidth={2.2} />
              <ChevronRight size={16} strokeWidth={2.4} />
            </button>

            {/* Subtle 3px bottom auto-dismiss progress bar */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
              {!reduced && !paused && (
                <motion.div
                  key={`bar-${visibleItem.id}`}
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: durationMs / 1000, ease: 'linear' }}
                  className="h-full origin-left"
                  style={{ backgroundColor: `${accentColor}CC` }}
                />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
