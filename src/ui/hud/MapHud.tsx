import { useEffect, useMemo, useState } from 'react';
import { BookOpen, FastForward, LocateFixed, Move, Pause, Play } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { CELESTIAL_BODIES, SOLAR_SYSTEM_BODY_IDS } from '@/data/celestial';
import { getOrbiLine } from '@/data/orbiScripts';
import { mapLabelDomRefs, mapLabelHoveredId } from '@/engine/mapLabelProjection';
import { resetSolarMapCamera, solarMapOrbitSpeedRef } from '@/engine/SolarMapScene';
import { useAppStore } from '@/store/useAppStore';
import { OrbiWidget } from '@/ui/orbi';
import { TopBar } from './TopBar';

type OrbitSpeedMode = 1 | 5 | 0;

export function MapHud() {
  const openLogbook = useAppStore((s) => s.openLogbook);
  const openObject = useAppStore((s) => s.openObject);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const logbook = useAppStore((s) => s.logbook);
  const hasRotatedMap = useAppStore((s) => s.hasRotatedMap);
  const hyperjumpCelebrationPending = useAppStore((s) => s.hyperjumpCelebrationPending);
  const clearHyperjumpCelebration = useAppStore((s) => s.clearHyperjumpCelebration);

  const [speedMode, setSpeedMode] = useState<OrbitSpeedMode>(1);

  const solarBodies = useMemo(
    () =>
      SOLAR_SYSTEM_BODY_IDS.map((id) => CELESTIAL_BODIES.find((b) => b.id === id)).filter(
        (b): b is NonNullable<typeof b> => Boolean(b)
      ),
    []
  );

  const totalStamps = Object.values(logbook).reduce(
    (sum, entry) => sum + entry.earnedStampIds.length,
    0
  );

  useEffect(() => {
    solarMapOrbitSpeedRef.multiplier = speedMode;
  }, [speedMode]);

  useEffect(() => {
    if (!hyperjumpCelebrationPending) return;
    audioEngine.unlock();
    audioEngine.playSfx('hyperjump');
    const line = getOrbiLine('map_hyperjump_ready');
    sayOrbi(line.text, line.mood, 'map_hyperjump_ready');
    clearHyperjumpCelebration();
  }, [hyperjumpCelebrationPending, sayOrbi, clearHyperjumpCelebration]);

  function handleCycleSpeed() {
    audioEngine.unlock();
    audioEngine.playSfx('ui_toggle');
    setSpeedMode((prev) => (prev === 1 ? 5 : prev === 5 ? 0 : 1));
  }

  function handleOrbiHint() {
    audioEngine.unlock();
    sayOrbi(
      'Крути космос и нажимай на любую планету — можно прямо на полоске внизу!',
      'curious',
      'map_idle_hint'
    );
  }

  return (
    <>
      {/* Ref-projected 2D compact planet pills (no portals) */}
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
                'flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] font-bold tracking-wide shadow-md select-none cursor-pointer',
                'border transition-[background-color,border-color,box-shadow,color] duration-150',
                'hover:border-[#5CE0FF] hover:bg-[#162756]/95 hover:text-white',
                isStamped
                  ? 'border-[#3CD49A]/70 bg-[#0D1E2E]/92 text-[#C8FFE8]'
                  : 'border-[#7BA0D4]/45 bg-[#0F193A]/88 text-[#EEF4FF]',
              ].join(' ')}
              style={{
                position: 'fixed',
                left: 0,
                top: 0,
                minHeight: '32px',
                opacity: 0,
                pointerEvents: 'none',
                willChange: 'transform',
              }}
              aria-label={`Открыть ${body.name}`}
            >
              <span>{body.name}</span>
              {isStamped && (
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#3CD49A]/30 text-[10px] leading-none text-[#68F4BE]">
                  ✓
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
        {/* Clean TopBar — ZERO long banner clutter on Solar Map! */}
        <TopBar mode="map" showHyperjump showGear />

        {/* Tiny disappearing 360° icon chip */}
        <div className="pointer-events-none fixed inset-x-0 top-[76px] z-20 flex justify-center px-6">
          <AnimatePresence>
            {!hasRotatedMap && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
                className="cockpit-tile pointer-events-none inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-bold text-[#F4F7FC] shadow-lg"
              >
                <Move size={15} className="shrink-0 text-[#38D9F5]" />
                <span>360°</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Dock: Orbi (left) + 10-planet Solar Rail (center) + 3 compact icon tools (right) */}
        <div className="flex items-end justify-between gap-2.5">
          {/* Spacer for floating OrbiWidget bottom-left (bubble opens ABOVE so Solar Rail stays clear!) */}
          <div className="pointer-events-auto w-[92px] shrink-0">
            <OrbiWidget bodyId={null} bubbleAbove onTapHint={handleOrbiHint} />
          </div>

          {/* 1-tap Solar Rail for ALL 10 bodies */}
          <nav
            aria-label="Все планеты Солнечной системы"
            className="scroll-region cockpit-glass pointer-events-auto flex max-w-[min(640px,calc(100vw-340px))] items-center gap-1.5 overflow-x-auto rounded-[24px] px-2.5 py-2"
          >
            {solarBodies.map((body) => {
              const isStamped = Boolean(
                logbook[body.id]?.earnedStampIds.includes(`${body.id}_core`)
              );
              const isRinged = body.id === 'saturn';
              return (
                <motion.button
                  key={`rail-${body.id}`}
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playSfx('ui_tap');
                    openObject(body.id);
                  }}
                  aria-label={`Лететь: ${body.name}`}
                  title={body.name}
                  className={`relative flex h-[52px] w-[52px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-full border transition-colors ${
                    isStamped
                      ? 'border-[#3CD49A]/80 bg-[#102E2C]/90'
                      : 'border-white/15 bg-[#121D3A]/85 hover:border-[#5CE0FF]/70'
                  }`}
                >
                  <span
                    className="relative flex items-center justify-center rounded-full shadow-inner"
                    style={{
                      width: body.id === 'sun' ? 28 : body.id === 'jupiter' ? 26 : 22,
                      height: body.id === 'sun' ? 28 : body.id === 'jupiter' ? 26 : 22,
                      background:
                        body.id === 'sun'
                          ? 'radial-gradient(circle at 35% 35%, #FFF2A6, #FF9E2C 65%, #E8591C)'
                          : `radial-gradient(circle at 32% 30%, #FFFFFF44, ${body.visual.primaryColorHex} 55%, #0B1128 110%)`,
                      boxShadow:
                        body.id === 'sun' ? '0 0 12px rgba(255,180,60,0.8)' : undefined,
                    }}
                  >
                    {isRinged && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute h-[9px] w-[36px] -rotate-[18deg] rounded-full border-2 border-[#EBD6A8]/90"
                      />
                    )}
                  </span>
                  {isStamped && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-[17px] w-[17px] items-center justify-center rounded-full bg-[#2EE6A6] text-[10px] font-black text-[#09211B] shadow">
                      ✓
                    </span>
                  )}
                </motion.button>
              );
            })}
          </nav>

          {/* Right compact icon tools: Orbit Speed + Logbook + Center */}
          <nav aria-label="Управление картой" className="pointer-events-auto flex items-end gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={handleCycleSpeed}
              aria-label={
                speedMode === 1
                  ? 'Ускорить орбиты'
                  : speedMode === 5
                    ? 'Пауза орбит'
                    : 'Запустить орбиты'
              }
              title={speedMode === 1 ? '1×' : speedMode === 5 ? '5×' : 'Пауза'}
              className={`cockpit-tile flex h-[64px] w-[64px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[20px] border transition-colors ${
                speedMode === 5
                  ? 'border-[#FFD166]/80 bg-[#3B2E16]/90 text-[#FFD166]'
                  : speedMode === 0
                    ? 'border-[#FF9B73]/70 bg-[#361E1E]/90 text-[#FF9B73]'
                    : 'border-[#38D9F5]/55 text-[#38D9F5]'
              }`}
            >
              {speedMode === 1 ? (
                <Play size={22} strokeWidth={2.4} />
              ) : speedMode === 5 ? (
                <FastForward size={22} strokeWidth={2.4} />
              ) : (
                <Pause size={22} strokeWidth={2.4} />
              )}
              <span className="tabular-nums text-[11px] font-extrabold text-[#F4F7FC]">
                {speedMode === 0 ? 'Стоп' : `${speedMode}×`}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playSfx('ui_tap');
                openLogbook('stamps');
              }}
              aria-label="Журнал"
              className="cockpit-tile relative flex h-[64px] w-[64px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[20px] border-[#A78BFA]/60 text-[#A78BFA] hover:bg-[#24325B]"
            >
              {totalStamps > 0 && (
                <span className="tabular-nums absolute -top-2 -right-2 flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#A78BFA] px-1 text-[11px] font-extrabold text-[#1A112E] shadow">
                  {totalStamps}
                </span>
              )}
              <BookOpen size={22} strokeWidth={2.3} />
              <span className="text-[11px] font-bold text-[#F4F7FC]">Журнал</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playSfx('ui_tap');
                resetSolarMapCamera();
              }}
              aria-label="Центр"
              className="cockpit-tile flex h-[64px] w-[64px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[20px] border-[#38D9F5]/60 text-[#38D9F5] hover:bg-[#24325B]"
            >
              <LocateFixed size={22} strokeWidth={2.3} />
              <span className="text-[11px] font-bold text-[#F4F7FC]">Центр</span>
            </motion.button>
          </nav>
        </div>
      </div>
    </>
  );
}
