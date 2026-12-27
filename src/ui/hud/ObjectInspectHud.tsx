import { Layers, Minus, MoveHorizontal, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';
import { CockpitButton } from '@/ui/components';
import { OrbiWidget } from '@/ui/orbi';
import { TopBar } from './TopBar';
import { WorldModeDock } from './WorldModeDock';

export interface ObjectInspectHudProps {
  body: CelestialBodySpec;
  onZoomDelta: (delta: number) => void;
}

export function ObjectInspectHud({ body, onZoomDelta }: ObjectInspectHudProps) {
  const isCutawayOpen = useAppStore((s) => s.isCutawayOpen);
  const selectedLayerId = useAppStore((s) => s.selectedLayerId);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
  const hasRotated = useAppStore((s) => Boolean(s.hasRotatedPlanet[body.id]));

  const setCutawayOpen = useAppStore((s) => s.setCutawayOpen);
  const selectLayer = useAppStore((s) => s.selectLayer);
  const sayOrbi = useAppStore((s) => s.sayOrbi);

  const activeLayer = body.cutawayLayers.find((l) => l.id === selectedLayerId);

  function handleToggleCutaway() {
    const next = !isCutawayOpen;
    audioEngine.playSfx('cutaway_toggle');
    setCutawayOpen(next);
    if (next && !selectedLayerId && body.cutawayLayers[0]) {
      selectLayer(body.cutawayLayers[0].id, body.id);
    }
    if (next) {
      sayOrbi(
        'Смотри, что внутри! Нажимай на слои справа, чтобы рассмотреть каждый.',
        'curious',
        'cutaway_hint'
      );
    }
  }

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar: single clear ← В космос + Body title + Sound & 3s Dad Gear */}
      <TopBar
        mode="subview"
        title={body.name}
        subtitle={body.subtitle}
        backLabel="В космос"
        showGear
      />

      {/* Middle area: Rotate hint (top-center) + Cutaway Drawer + Right compact vertical tool strip */}
      <div className="relative flex flex-1 items-center justify-between gap-3 py-3">
        {/* Gesture affordance chip — tucked cleanly under the header, disappears once rotated */}
        <div className="flex flex-1 items-start justify-center self-start pt-1">
          <AnimatePresence>
            {!hasRotated && !isFactOverlayOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.35 }}
                className="cockpit-tile pointer-events-none inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold text-[#F4F7FC]"
              >
                <MoveHorizontal size={18} className="text-[#38D9F5]" />
                <span>Проведи, чтобы покрутить</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right side: optional Cutaway drawer + compact vertical tool strip */}
        <div className="pointer-events-none flex items-center gap-3">
          <AnimatePresence>
            {isCutawayOpen && !isFactOverlayOpen && (
              <motion.aside
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="cockpit-glass pointer-events-auto flex max-h-[calc(100dvh-236px)] w-[322px] flex-col rounded-[24px] p-4"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers size={19} className="text-[#F5A623]" />
                    <h2 className="font-display text-[17px] font-bold text-[#F4F7FC]">
                      Слои внутри
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Закрыть панель слоёв"
                    onClick={() => {
                      audioEngine.playSfx('ui_tap');
                      setCutawayOpen(false);
                    }}
                    className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full bg-[#1B2847]/80 text-[#B8C6E0] hover:text-[#F4F7FC]"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="scroll-region flex flex-col gap-2 pr-0.5">
                  {body.cutawayLayers.map((layer) => {
                    const isActive = selectedLayerId === layer.id;
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => {
                          audioEngine.unlock();
                          audioEngine.playSfx('ui_tap');
                          selectLayer(layer.id, body.id);
                        }}
                        className={`cockpit-tile flex min-h-[48px] w-full cursor-pointer flex-col items-start justify-center rounded-[16px] px-3 py-2 text-left transition-all ${
                          isActive
                            ? 'border-[#F5A623]/80 bg-[#263861]'
                            : 'hover:bg-[#223359]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-[16px] w-[16px] shrink-0 rounded-full border border-white/50 shadow-sm"
                              style={{ backgroundColor: layer.colorHex }}
                            />
                            <span className="font-display text-[15px] leading-tight font-bold text-[#F4F7FC]">
                              {layer.name}
                            </span>
                          </div>
                          {layer.metricLabel && (
                            <span className="tabular-nums shrink-0 text-[11px] font-bold text-[#B8C6E0]">
                              {layer.metricLabel}
                            </span>
                          )}
                        </div>
                        {isActive && (
                          <p className="mt-1.5 text-[13px] leading-snug text-[#B8C6E0]">
                            {layer.summary}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>

                {!activeLayer && (
                  <p className="mt-2 text-center text-[12px] font-semibold text-[#B8C6E0]">
                    Выбери слой, чтобы узнать подробности
                  </p>
                )}
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Compact vertical tool strip: Разрезать (Срез) + subtle zoom −/+ */}
          <div className="pointer-events-auto flex flex-col items-center gap-2.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={handleToggleCutaway}
              aria-pressed={isCutawayOpen}
              className={`font-display flex min-h-[76px] w-[82px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[20px] border px-1.5 py-2 text-[12px] font-bold shadow-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5] ${
                isCutawayOpen
                  ? 'border-[#FFE0A3]/80 bg-[#F5A623] text-[#131926]'
                  : 'cockpit-glass text-[#F4F7FC] hover:bg-[#223359]/90'
              }`}
            >
              <Layers size={24} strokeWidth={2.2} />
              <span>{isCutawayOpen ? 'Собрать' : 'Разрезать'}</span>
            </motion.button>

            <div className="cockpit-glass flex flex-col gap-1.5 rounded-[18px] p-1.5">
              <CockpitButton
                variant="ghost"
                size="sm"
                aria-label="Приблизить"
                className="h-[48px] w-[48px] rounded-[13px] px-0"
                onClick={() => onZoomDelta(0.75)}
              >
                <Plus size={21} strokeWidth={2.6} />
              </CockpitButton>
              <CockpitButton
                variant="ghost"
                size="sm"
                aria-label="Отдалить"
                className="h-[48px] w-[48px] rounded-[13px] px-0"
                onClick={() => onZoomDelta(-0.75)}
              >
                <Minus size={21} strokeWidth={2.6} />
              </CockpitButton>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Orbi (left) + Unified WorldModeDock (center/right) */}
      <div className="flex items-end justify-between gap-4">
        <div className="pointer-events-auto max-w-[380px]">
          <OrbiWidget
            bodyId={body.id}
            onTapHint={() => {
              audioEngine.unlock();
              sayOrbi(
                'Попробуй нажать «Разрезать» для взгляда внутрь или кнопку опыта справа!',
                'happy',
                'inspect_hint'
              );
            }}
          />
        </div>

        <WorldModeDock body={body} activeMode="object" />
      </div>
    </div>
  );
}
