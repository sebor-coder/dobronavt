import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { BatteryCharging, Moon, Sparkles, Sun, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { useAppStore } from '@/store/useAppStore';
import { CockpitButton } from '@/ui/components';
import { OrbiAvatar } from '@/ui/orbi';

const DAD_HOLD_MS = 2000;
const HOLD_MOVE_CANCEL_PX = 24;

export function SolarRechargeModal() {
  const phase = useAppStore((s) => s.restRitualPhase);
  const dailyDiscoveries = useAppStore((s) => s.dailyDiscoveries);
  const selectDailyDiscovery = useAppStore((s) => s.selectDailyDiscovery);
  const setRestRitualPhase = useAppStore((s) => s.setRestRitualPhase);
  const extendSessionMinutes = useAppStore((s) => s.extendSessionMinutes);

  const [confirmedSleep, setConfirmedSleep] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdStartRef = useRef<number | null>(null);
  const holdStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'sleeping') {
      setConfirmedSleep(false);
    }
    if (phase === 'warning') {
      void audioEngine.playOrbiVoice('map_soft_warning', 'thinking', undefined, {
        skipChirp: true,
      });
    } else if (phase === 'choose_discovery') {
      void audioEngine.playOrbiVoice('map_recharge_choose', 'happy', undefined, {
        skipChirp: true,
      });
    } else if (phase === 'sleeping') {
      void audioEngine.playOrbiVoice('map_recharge_sleep', 'sleeping', undefined, {
        skipChirp: true,
      });
    }
  }, [phase]);

  function startHold(e: ReactPointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    holdStartRef.current = performance.now();
    holdStartPosRef.current = { x: e.clientX, y: e.clientY };
    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const pct = Math.min(1, (now - holdStartRef.current) / DAD_HOLD_MS);
      setHoldProgress(pct);
      if (pct >= 1) {
        holdStartRef.current = null;
        holdStartPosRef.current = null;
        rafRef.current = null;
        setHoldProgress(0);
        setConfirmedSleep(false);
        audioEngine.unlock();
        audioEngine.playSfx('ui_tap');
        extendSessionMinutes(5);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function handleHoldMove(e: ReactPointerEvent<HTMLButtonElement>) {
    if (!holdStartPosRef.current) return;
    const dist = Math.hypot(
      e.clientX - holdStartPosRef.current.x,
      e.clientY - holdStartPosRef.current.y
    );
    if (dist > HOLD_MOVE_CANCEL_PX) {
      cancelHold();
    }
  }

  function cancelHold() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    holdStartRef.current = null;
    holdStartPosRef.current = null;
    setHoldProgress(0);
  }

  const discoveryChoices =
    dailyDiscoveries.length > 0
      ? dailyDiscoveries.slice(0, 3)
      : [
          {
            id: 'fallback-cosmos',
            bodyId: 'earth-iss',
            label: 'Исследовал космос!',
            iconKey: 'sparkles',
            timestamp: new Date().toISOString(),
          },
        ];

  return (
    <AnimatePresence>
      {/* Step 1: Non-blocking warm amber pill safely below TopBar */}
      {phase === 'warning' && (
        <motion.div
          key="recharge-warning"
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.3 }}
          className="pointer-events-auto fixed left-1/2 z-[65] -translate-x-1/2"
          style={{ top: 'max(84px, calc(env(safe-area-inset-top) + 64px))' }}
        >
          <button
            type="button"
            onClick={() => {
              audioEngine.playSfx('ui_tap');
              setRestRitualPhase('inactive');
            }}
            className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-full border border-[#FFE1A6]/70 bg-[#F5A623] px-5 py-2 text-[15px] font-bold text-[#131926] shadow-[0_8px_24px_rgba(245,166,35,0.4)]"
          >
            <Sun size={20} className="shrink-0" />
            <span>
              Осталось пару минут до солнечной подзарядки — спокойно закончим опыт!
            </span>
            <span className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full bg-[#131926]/14">
              <X size={16} />
            </span>
          </button>
        </motion.div>
      )}

      {/* Step 2: Cozy discovery-of-the-day picker */}
      {phase === 'choose_discovery' && (
        <motion.div
          key="recharge-choose"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#090E22]/74 px-6"
          role="dialog"
          aria-modal="true"
          aria-label="Выбор открытия дня"
        >
          <motion.div
            initial={{ scale: 0.95, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 12 }}
            className="cockpit-elevated flex w-full max-w-[580px] flex-col items-center gap-5 rounded-[30px] p-7 text-center"
          >
            <OrbiAvatar mood="happy" variant="portrait" size={108} />
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-[0.08em] text-[#FFD166]">
                <Sparkles size={15} />
                <span>Итог экспедиции</span>
              </div>
              <h2 className="font-display text-[26px] font-bold text-[#F4F7FC]">
                Каким открытием дня поделишься с папой?
              </h2>
            </div>

            <div className="flex w-full flex-col gap-2.5">
              {discoveryChoices.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playSfx('ui_tap');
                    selectDailyDiscovery(item.id);
                    setRestRitualPhase('sleeping');
                  }}
                  className="cockpit-tile font-display flex min-h-[60px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[18px] px-4 text-[18px] font-bold text-[#F4F7FC] transition-all hover:border-[#FFD166]/65 hover:bg-[#263861] active:scale-[0.98]"
                >
                  <Sparkles size={18} className="shrink-0 text-[#FFD166]" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Step 3: Calm sleeping screen with 4s breathing battery & 2s Dad hold "+5 мин" */}
      {phase === 'sleeping' && (
        <motion.div
          key="recharge-sleeping"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45 }}
          className="fixed inset-0 z-[85] flex flex-col items-center justify-center bg-[#090E22]/94 px-6 text-center"
          role="dialog"
          aria-modal="true"
          aria-label="Солнечная подзарядка Орби"
        >
          <div className="flex max-w-[540px] flex-col items-center gap-5">
            <div className="relative flex items-center justify-center">
              <div className="animate-breathe-4s pointer-events-none absolute h-[210px] w-[210px] rounded-full bg-[#38D9F5]/16 blur-3xl" />
              <OrbiAvatar mood="sleeping" variant="full" size={186} />
            </div>

            {/* 4-second breathing battery indicator */}
            <div className="animate-breathe-4s inline-flex items-center gap-3 rounded-full border border-[#2EE6A6]/45 bg-[#141E36]/85 px-5 py-2.5">
              <BatteryCharging size={22} className="text-[#2EE6A6]" />
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className="h-[10px] w-[22px] rounded-[4px]"
                    style={{
                      backgroundColor: i < 3 ? '#2EE6A6' : 'rgba(46, 230, 166, 0.35)',
                    }}
                  />
                ))}
              </div>
              <Moon size={18} className="text-[#B8C6E0]" />
            </div>

            <p className="font-display text-[24px] font-bold leading-snug text-[#F4F7FC]">
              {confirmedSleep
                ? 'Орби спит · можно закрыть iPad'
                : 'Всё сохранено. Мне пора на солнечную подзарядку, а твоим глазам — на настоящий мир. До встречи!'}
            </p>

            <div className="flex flex-col items-center gap-4 pt-2">
              {confirmedSleep ? (
                <div className="cockpit-tile rounded-full px-5 py-2.5 text-[15px] font-bold text-[#2EE6A6]">
                  Спокойного отдыха, Капитан!
                </div>
              ) : (
                <CockpitButton
                  variant="secondary"
                  size="lg"
                  onClick={() => {
                    audioEngine.playSfx('ui_tap');
                    setConfirmedSleep(true);
                  }}
                  className="min-w-[230px]"
                >
                  Пора отдыхать
                </CockpitButton>
              )}

              {/* Quiet Dad hold (+5 мин, 2 seconds) */}
              <button
                type="button"
                onPointerDown={startHold}
                onPointerMove={handleHoldMove}
                onPointerUp={cancelHold}
                onPointerCancel={cancelHold}
                onContextMenu={(e) => e.preventDefault()}
                className="relative min-h-[48px] min-w-[200px] cursor-pointer overflow-hidden rounded-full px-5 text-[13px] font-semibold text-[#8FA2C4] transition-colors hover:text-[#B8C6E0]"
                style={{ touchAction: 'none' }}
              >
                <span
                  className="pointer-events-none absolute inset-y-0 left-0 bg-[#FFD166]/20 transition-none"
                  style={{ width: `${holdProgress * 100}%` }}
                />
                <span className="relative z-10">
                  {holdProgress > 0 ? 'Удерживайте...' : '+5 мин (для папы, держи 2 сек)'}
                </span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
