import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowLeft,
  Compass,
  Settings,
  Star,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { STAGE_1_BODY_IDS } from '@/data/celestial';
import { getCoreStampCount, useAppStore } from '@/store/useAppStore';

export interface TopBarProps {
  mode?: 'map' | 'subview' | 'lab';
  title?: string;
  subtitle?: string;
  backLabel?: string;
  onBack?: () => void;
  showHyperjump?: boolean;
  showGear?: boolean;
  className?: string;
}

const HOLD_DURATION_MS = 3000;
const MOVE_CANCEL_PX = 24;
const RING_RADIUS = 22;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function TopBar({
  mode = 'subview',
  title,
  subtitle,
  backLabel = 'В космос',
  onBack,
  showHyperjump = false,
  showGear = true,
  className = '',
}: TopBarProps) {
  const captainName = useAppStore((s) => s.profile.captainName) || 'Исследователь';
  const rankTitle = useAppStore((s) => s.profile.rankTitle);
  const logbook = useAppStore((s) => s.logbook);
  const showHyperjumpProgress = useAppStore((s) => s.settings.showHyperjumpProgress);
  const masterMuted = useAppStore((s) => s.settings.audio.masterMuted);
  const goToMap = useAppStore((s) => s.goToMap);
  const openHyperjump = useAppStore((s) => s.openHyperjump);
  const toggleMasterMute = useAppStore((s) => s.toggleMasterMute);
  const openParentalGate = useAppStore((s) => s.openParentalGate);

  const coreCount = getCoreStampCount(logbook);
  const totalCore = STAGE_1_BODY_IDS.length;
  const isHyperjumpReady = coreCount >= totalCore;

  // Long-press state for Parental Gate gear icon
  const [holdProgress, setHoldProgress] = useState(0);
  const [showTooltip, setShowTooltip] = useState(false);
  const rafRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const completedRef = useRef(false);
  const tooltipTimerRef = useRef<number | null>(null);

  function completeHold() {
    if (completedRef.current) return;
    completedRef.current = true;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    startTimeRef.current = null;
    startPosRef.current = null;
    setHoldProgress(0);
    audioEngine.unlock();
    audioEngine.playSfx('ui_tap');
    openParentalGate(true);
  }

  function cancelHold(showShortTapHint = false) {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const wasShort =
      showShortTapHint &&
      !completedRef.current &&
      startTimeRef.current !== null &&
      performance.now() - startTimeRef.current < 800;

    startTimeRef.current = null;
    startPosRef.current = null;
    setHoldProgress(0);

    if (wasShort) {
      setShowTooltip(true);
      if (tooltipTimerRef.current !== null) {
        window.clearTimeout(tooltipTimerRef.current);
      }
      tooltipTimerRef.current = window.setTimeout(() => {
        setShowTooltip(false);
      }, 2400);
    }
  }

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (tooltipTimerRef.current !== null) window.clearTimeout(tooltipTimerRef.current);
    };
  }, []);

  function handleGearPointerDown(e: ReactPointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    completedRef.current = false;
    startTimeRef.current = performance.now();
    startPosRef.current = { x: e.clientX, y: e.clientY };
    setShowTooltip(false);

    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
    }
    holdTimerRef.current = window.setTimeout(completeHold, HOLD_DURATION_MS);

    const tick = (now: number) => {
      if (startTimeRef.current === null || completedRef.current) return;
      const elapsed = now - startTimeRef.current;
      const progress = Math.min(1, elapsed / HOLD_DURATION_MS);
      setHoldProgress(progress);

      if (progress >= 1) {
        completeHold();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  function handleGearPointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (!startPosRef.current) return;
    const dx = e.clientX - startPosRef.current.x;
    const dy = e.clientY - startPosRef.current.y;
    if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
      cancelHold(false);
    }
  }

  function handleBackClick() {
    audioEngine.unlock();
    audioEngine.playSfx('ui_tap');
    if (onBack) {
      onBack();
    } else {
      goToMap();
    }
  }

  return (
    <header
      className={`pointer-events-none relative z-40 flex w-full items-center justify-between gap-3 ${className}`}
    >
      {/* Left slot: Captain badge (map) OR single clear ← В космос button */}
      <div className="pointer-events-auto flex items-center gap-2.5">
        {mode === 'map' ? (
          <div className="cockpit-glass flex min-h-[56px] items-center gap-3 rounded-[20px] px-4 py-2">
            <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-[#38D9F5]/20 text-[#38D9F5]">
              <Compass size={20} strokeWidth={2.2} />
            </span>
            <div className="leading-tight">
              <div className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#B8C6E0]">
                {rankTitle}
              </div>
              <div className="font-display max-w-[180px] truncate text-[17px] font-bold text-[#F4F7FC]">
                {captainName}
              </div>
            </div>
          </div>
        ) : (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95, y: 2 }}
            onClick={handleBackClick}
            className="cockpit-glass font-display flex min-h-[56px] min-w-[140px] cursor-pointer items-center justify-center gap-2 rounded-[20px] px-4 py-2 text-[17px] font-bold text-[#F4F7FC] transition-colors hover:bg-[#1B2847]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]"
          >
            <ArrowLeft size={21} strokeWidth={2.5} className="text-[#38D9F5]" />
            <span>{backLabel}</span>
          </motion.button>
        )}
      </div>

      {/* Center slot: Compact ★ progress chip (map) OR View/Object title */}
      <div className="pointer-events-auto flex min-w-0 flex-1 justify-center px-2">
        {showHyperjump && showHyperjumpProgress ? (
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playSfx('ui_tap');
              openHyperjump();
            }}
            aria-label={
              isHyperjumpReady
                ? `Гиперпрыжок готов: ${coreCount} из ${totalCore}`
                : `Открыто миров: ${coreCount} из ${totalCore}`
            }
            className={`cockpit-tile flex min-h-[52px] cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 transition-colors hover:bg-[#223359] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5] ${
              isHyperjumpReady
                ? 'animate-gentle-pulse border-[#38D9F5]/85 shadow-[0_0_24px_rgba(56,217,245,0.45)]'
                : ''
            }`}
          >
            {isHyperjumpReady ? (
              <>
                <Zap size={19} className="text-[#38D9F5]" fill="#38D9F5" />
                <span className="font-display text-[15px] font-bold text-[#F4F7FC]">
                  Гиперпрыжок
                </span>
                <span className="tabular-nums font-display text-[15px] font-bold text-[#38D9F5]">
                  {coreCount}/{totalCore}
                </span>
              </>
            ) : (
              <>
                <Star size={19} className="text-[#FFD166]" fill="#FFD166" />
                <span className="tabular-nums font-display text-[15px] font-bold text-[#F4F7FC]">
                  Миссии: {coreCount}/{totalCore}
                </span>
              </>
            )}
          </motion.button>
        ) : title ? (
          <div className="cockpit-tile flex min-h-[56px] max-w-[380px] flex-col items-center justify-center rounded-[20px] px-5 py-1.5 text-center">
            <div className="font-display truncate text-[18px] font-bold leading-tight text-[#F4F7FC]">
              {title}
            </div>
            {subtitle && (
              <div className="truncate text-[12px] font-semibold text-[#B8C6E0]">
                {subtitle}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Right slot: ONE single Sound mute toggle + subtle dimmed 3s long-press Settings gear */}
      <div className="pointer-events-auto relative flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          aria-label={masterMuted ? 'Включить звук' : 'Выключить звук'}
          onClick={() => {
            audioEngine.unlock();
            toggleMasterMute();
            audioEngine.syncSettings();
            if (masterMuted) {
              audioEngine.playSfx('ui_tap');
            }
          }}
          className="cockpit-tile flex h-[56px] w-[56px] cursor-pointer items-center justify-center rounded-[18px] text-[#F4F7FC] transition-colors hover:bg-[#223359] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]"
        >
          {masterMuted ? (
            <VolumeX size={23} className="text-[#B8C6E0]" />
          ) : (
            <Volume2 size={23} className="text-[#38D9F5]" />
          )}
        </motion.button>

        {showGear && (
          <div className="relative">
            <button
              type="button"
              aria-label="Настройки для папы (удерживать 3 секунды)"
              onPointerDown={handleGearPointerDown}
              onPointerMove={handleGearPointerMove}
              onPointerUp={() => cancelHold(true)}
              onPointerCancel={() => cancelHold(false)}
              onContextMenu={(e) => e.preventDefault()}
              className="relative flex h-[56px] w-[56px] cursor-pointer touch-none items-center justify-center rounded-[18px] text-[#B8C6E0] transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]"
              style={{ opacity: holdProgress > 0 ? 1 : 0.48 }}
            >
              {/* Circular SVG long-press ring */}
              <svg
                width="52"
                height="52"
                viewBox="0 0 52 52"
                className="pointer-events-none absolute inset-0 m-auto -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="26"
                  cy="26"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(184, 198, 224, 0.2)"
                  strokeWidth="3.5"
                  opacity={holdProgress > 0 ? 1 : 0}
                />
                <circle
                  cx="26"
                  cy="26"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#FFD166"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={RING_CIRCUMFERENCE * (1 - holdProgress)}
                  opacity={holdProgress > 0 ? 1 : 0}
                />
              </svg>
              <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-[#141E36]/75">
                <Settings size={20} strokeWidth={2} />
              </span>
            </button>

            <AnimatePresence>
              {showTooltip && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  className="cockpit-tile pointer-events-none absolute top-[62px] right-0 z-50 whitespace-nowrap rounded-[14px] px-3 py-1.5 text-[12px] font-bold text-[#FFD166] shadow-lg"
                >
                  Для папы: держи 3 сек
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </header>
  );
}
