import { useEffect, useMemo } from 'react';
import { BookOpen, LocateFixed, Move } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { CELESTIAL_BODIES } from '@/data/celestial';
import { getOrbiLine } from '@/data/orbiScripts';
import { mapLabelDomRefs, mapLabelHoveredId } from '@/engine/mapLabelProjection';
import { resetSolarMapCamera } from '@/engine/SolarMapScene';
import { getCoreStampCount, useAppStore } from '@/store/useAppStore';
import { MissionBanner } from '@/ui/components';
import { OrbiWidget } from '@/ui/orbi';
import { TopBar } from './TopBar';

export function MapHud() {
  const openLogbook = useAppStore((s) => s.openLogbook);
  const openObject = useAppStore((s) => s.openObject);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const logbook = useAppStore((s) => s.logbook);
  const hasRotatedMap = useAppStore((s) => s.hasRotatedMap);
  const hyperjumpCelebrationPending = useAppStore((s) => s.hyperjumpCelebrationPending);
  const clearHyperjumpCelebration = useAppStore((s) => s.clearHyperjumpCelebration);

  const solarBodies = useMemo(
    () => CELESTIAL_BODIES.filter((b) => b.mapZone === 'solar_system'),
    []
  );

  const coreCount = getCoreStampCount(logbook);
  const allDone = coreCount >= 4;

  const totalStamps = Object.values(logbook).reduce(
    (sum, entry) => sum + entry.earnedStampIds.length,
    0
  );

  useEffect(() => {
    if (!hyperjumpCelebrationPending) return;
    audioEngine.unlock();
    audioEngine.playSfx('hyperjump');
    const line = getOrbiLine('map_hyperjump_ready');
    sayOrbi(line.text, line.mood, 'map_hyperjump_ready');
    clearHyperjumpCelebration();
  }, [hyperjumpCelebrationPending, sayOrbi, clearHyperjumpCelebration]);

  function handleOrbiHint() {
    audioEngine.unlock();
    sayOrbi(
      'Крути космос пальцем во все стороны и нажми на любую планету!',
      'curious',
      'map_rotate_hint'
    );
  }

  return (
    <>
      {/* Ref-projected 2D planet pill labels (no drei <Html> portals, zero React 19 unmount errors) */}
      <div className="pointer-events-none fixed inset-0 z-[15]">
        {solarBodies.map((body) => {
          const isStamped = Boolean(logbook[body.id]?.earnedStampIds.includes(`${body.id}_core`));
          return (
            <button
              key={body.id}
              ref={(el) => {
                mapLabelDomRefs[body.id] = el;
              }}
              type="button"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playSfx('ui_tap');
                openObject(body.id);
              }}
              onPointerEnter={() => {
                mapLabelHoveredId.current = body.id;
              }}
              onPointerLeave={() => {
                if (mapLabelHoveredId.current === body.id) {
                  mapLabelHoveredId.current = null;
                }
              }}
              className={[
                'flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-bold tracking-wide shadow-lg select-none cursor-pointer',
                'border transition-[background-color,border-color,box-shadow,color] duration-150',
                'hover:border-[#5CE0FF] hover:bg-[#162756]/95 hover:text-white hover:shadow-[0_0_18px_rgba(79,216,247,0.5)]',
                isStamped
                  ? 'border-[#4FD8F7]/60 bg-[#0F193A]/92 text-[#F2F6FF]'
                  : 'border-[#7BA0D4]/48 bg-[#0F193A]/92 text-[#EEF4FF]',
              ].join(' ')}
              style={{
                position: 'fixed',
                left: 0,
                top: 0,
                minHeight: '48px',
                opacity: 0,
                pointerEvents: 'none',
                willChange: 'transform',
              }}
              aria-label={`Открыть ${body.name}`}
            >
              <span>{body.name}</span>
              <span
                className={[
                  'inline-flex h-5 w-5 items-center justify-center rounded-full text-xs leading-none',
                  isStamped ? 'bg-[#3CD49A]/28 text-[#68F4BE]' : 'bg-[#FFB534]/28 text-[#FFD985]',
                ].join(' ')}
              >
                {isStamped ? '✓' : '✨'}
              </span>
            </button>
          );
        })}
      </div>

      <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
        {/* Top Bar + crystal-clear 1-line mission goal */}
        <div className="flex flex-col gap-2">
          <TopBar mode="map" showHyperjump showGear />
          <MissionBanner
            done={allDone}
            text={
              allDone
                ? 'Все 4 миссии выполнены! Нажми «Гиперпрыжок» сверху!'
                : 'Задание: Выполни опыты во всех 4 мирах — нажми на любую планету!'
            }
          />
        </div>

        {/* Center-bottom soft disappearing gesture chip (hides once map is rotated) */}
        <div className="pointer-events-none fixed inset-x-0 bottom-[132px] z-20 flex justify-center px-6">
          <AnimatePresence>
            {!hasRotatedMap && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.3 }}
                className="cockpit-tile pointer-events-none inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold text-[#F4F7FC] shadow-lg"
              >
                <Move size={17} className="shrink-0 text-[#38D9F5]" />
                <span>Крути космос пальцем и нажми на планету</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Row: Orbi (left-bottom) + ONLY 2 clean portals: Журнал & Центр */}
        <div className="flex items-end justify-between gap-4">
          <div className="pointer-events-auto max-w-[420px]">
            <OrbiWidget bodyId={null} onTapHint={handleOrbiHint} />
          </div>

          <nav
            aria-label="Порталы корабля"
            className="pointer-events-auto flex items-end gap-3"
          >
            {/* Журнал (Stamps, Cards, Compare Planets, Records) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.94, y: 2 }}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playSfx('ui_tap');
                openLogbook('stamps');
              }}
              className="cockpit-tile relative flex h-[84px] w-[104px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[22px] border-[#A78BFA]/60 transition-colors hover:bg-[#24325B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA]"
            >
              {totalStamps > 0 && (
                <span className="tabular-nums absolute -top-2 -right-2 flex h-[26px] min-w-[26px] items-center justify-center rounded-full bg-[#A78BFA] px-1.5 text-[12px] font-extrabold text-[#1A112E] shadow-md">
                  {totalStamps}
                </span>
              )}
              <BookOpen size={28} strokeWidth={2.2} className="text-[#A78BFA]" />
              <span className="font-display text-[15px] font-bold text-[#F4F7FC]">
                Журнал
              </span>
            </motion.button>

            {/* Центр (re-centers the 360° Solar Map camera) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.94, y: 2 }}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playSfx('ui_tap');
                resetSolarMapCamera();
              }}
              className="cockpit-tile flex h-[84px] w-[104px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[22px] border-[#38D9F5]/60 transition-colors hover:bg-[#24325B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]"
            >
              <LocateFixed size={28} strokeWidth={2.2} className="text-[#38D9F5]" />
              <span className="font-display text-[15px] font-bold text-[#F4F7FC]">
                Центр
              </span>
            </motion.button>
          </nav>
        </div>
      </div>
    </>
  );
}
