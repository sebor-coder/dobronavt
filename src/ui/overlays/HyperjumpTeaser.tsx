import { useEffect, useMemo } from 'react';
import { BookOpen, LocateFixed, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { CELESTIAL_BODIES, DEEP_SPACE_BODY_IDS } from '@/data/celestial';
import { getOrbiLine } from '@/data/orbiScripts';
import { resetDeepSpaceCamera } from '@/engine/DeepSpaceMapScene';
import { mapLabelDomRefs, mapLabelHoveredId } from '@/engine/mapLabelProjection';
import { useAppStore } from '@/store/useAppStore';
import { TopBar } from '@/ui/hud/TopBar';
import { OrbiWidget } from '@/ui/orbi';

/**
 * Interactive 3D Deep Space Map HUD («Дальний космос»):
 * Чёрная дыра, Туманность, Экзопланета, Галактика.
 */
export function HyperjumpTeaser() {
  const openObject = useAppStore((s) => s.openObject);
  const openLogbook = useAppStore((s) => s.openLogbook);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const logbook = useAppStore((s) => s.logbook);

  const deepBodies = useMemo(
    () =>
      DEEP_SPACE_BODY_IDS.map((id) => CELESTIAL_BODIES.find((b) => b.id === id)).filter(
        (b): b is NonNullable<typeof b> => Boolean(b)
      ),
    []
  );

  const totalStamps = Object.values(logbook).reduce(
    (sum, entry) => sum + entry.earnedStampIds.length,
    0
  );

  useEffect(() => {
    const l = getOrbiLine('deep_space_welcome');
    sayOrbi(l.text, l.mood, l.id);
  }, [sayOrbi]);

  return (
    <>
      {/* 2D projected pills for the 4 Deep Space worlds */}
      <div className="pointer-events-none fixed inset-0 z-[15]">
        {deepBodies.map((body) => {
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
              className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-bold shadow-md select-none ${
                isStamped
                  ? 'border-[#3CD49A]/70 bg-[#0D1E2E]/92 text-[#C8FFE8]'
                  : 'border-[#A78BFA]/60 bg-[#141336]/92 text-[#F2EEFF]'
              }`}
              style={{
                position: 'fixed',
                left: 0,
                top: 0,
                minHeight: '34px',
                opacity: 0,
                pointerEvents: 'none',
                willChange: 'transform',
              }}
              aria-label={`Открыть ${body.name}`}
            >
              <Sparkles size={13} className="text-[#FFD166]" />
              <span>{body.name}</span>
              {isStamped && <span className="text-[#68F4BE]">✓</span>}
            </button>
          );
        })}
      </div>

      <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
        <TopBar
          mode="subview"
          title="Дальний космос"
          backLabel="К планетам"
          showGear
        />

        {/* Bottom Dock: Orbi + 4 Deep Space shortcuts + Logbook & Center */}
        <div className="flex items-end justify-between gap-2.5">
          <div className="pointer-events-auto w-[92px] shrink-0">
            <OrbiWidget
              bodyId={null}
              bubbleAbove
              onTapHint={() => {
                const l = getOrbiLine('deep_space_hint');
                sayOrbi(l.text, l.mood, l.id);
              }}
            />
          </div>

          <nav
            aria-label="Миры дальнего космоса"
            className="scroll-region cockpit-glass pointer-events-auto flex items-center gap-2 overflow-x-auto rounded-[24px] px-3 py-2"
          >
            {deepBodies.map((body) => {
              const isStamped = Boolean(
                logbook[body.id]?.earnedStampIds.includes(`${body.id}_core`)
              );
              return (
                <motion.button
                  key={`deep-rail-${body.id}`}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playSfx('ui_tap');
                    openObject(body.id);
                  }}
                  aria-label={`Лететь: ${body.name}`}
                  className={`relative flex min-h-[52px] shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-[14px] font-bold transition-colors ${
                    isStamped
                      ? 'border-[#3CD49A]/80 bg-[#102E2C]/90 text-[#C8FFE8]'
                      : 'border-[#A78BFA]/45 bg-[#1B1840]/90 text-[#F4F7FC] hover:border-[#38D9F5]'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full"
                    style={{
                      backgroundColor: body.visual.primaryColorHex,
                      boxShadow: `0 0 10px ${body.visual.primaryColorHex}`,
                    }}
                  />
                  <span>{body.name}</span>
                  {isStamped && <span className="text-[#2EE6A6]">✓</span>}
                </motion.button>
              );
            })}
          </nav>

          <nav aria-label="Управление картой" className="pointer-events-auto flex items-end gap-2">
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
                resetDeepSpaceCamera();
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
