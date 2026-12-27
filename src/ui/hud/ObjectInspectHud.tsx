import {
  BookOpen,
  Layers,
  Minus,
  MoveHorizontal,
  Plus,
  Rocket,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { BRANCH_META } from '@/data/branches';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';
import { CockpitButton } from '@/ui/components';
import { OrbiWidget } from '@/ui/orbi';
import { TopBar } from './TopBar';

export interface ObjectInspectHudProps {
  body: CelestialBodySpec;
  onZoomDelta: (delta: number) => void;
}

export function ObjectInspectHud({ body, onZoomDelta }: ObjectInspectHudProps) {
  const isCutawayOpen = useAppStore((s) => s.isCutawayOpen);
  const selectedLayerId = useAppStore((s) => s.selectedLayerId);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
  const hasRotated = useAppStore((s) => Boolean(s.hasRotatedPlanet[body.id]));
  const entry = useAppStore((s) => s.logbook[body.id]);

  const setCutawayOpen = useAppStore((s) => s.setCutawayOpen);
  const selectLayer = useAppStore((s) => s.selectLayer);
  const setFactOverlayOpen = useAppStore((s) => s.setFactOverlayOpen);
  const openLab = useAppStore((s) => s.openLab);
  const sayOrbi = useAppStore((s) => s.sayOrbi);

  const branchColor = BRANCH_META[body.primaryBranch].colorHex;
  const unlockedFactsCount = entry?.unlockedFactCardIds.length ?? 0;
  const deepCardOpened = Boolean(entry?.deepCardOpened);
  const activeLayer = body.cutawayLayers.find((l) => l.id === selectedLayerId);

  function handleToggleCutaway() {
    const next = !isCutawayOpen;
    audioEngine.playSfx('cutaway_toggle');
    setCutawayOpen(next);
    if (next && !selectedLayerId && body.cutawayLayers[0]) {
      selectLayer(body.cutawayLayers[0].id, body.id);
    }
    if (next) {
      sayOrbi('Смотри, что внутри! Нажимай на слои справа, чтобы рассмотреть каждый.', 'curious');
    }
  }

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar: 1-tap ← Карта + Body title */}
      <TopBar
        mode="subview"
        title={body.name}
        subtitle={body.subtitle}
        backLabel="Карта"
        showGear
      />

      {/* Middle area: Rotate hint + Cutaway Layers Drawer (right side) */}
      <div className="relative flex flex-1 items-center justify-between py-3">
        {/* Gesture affordance chip — disappears forever once planet is rotated */}
        <div className="flex flex-1 items-end justify-center self-end pb-3">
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

        {/* Right-side Cutaway layers panel */}
        <AnimatePresence>
          {isCutawayOpen && !isFactOverlayOpen && (
            <motion.aside
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 28 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="cockpit-glass pointer-events-auto flex max-h-[calc(100dvh-230px)] w-[300px] flex-col rounded-[24px] p-4"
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
                      className={`cockpit-tile flex min-h-[56px] w-full cursor-pointer flex-col items-start rounded-[16px] px-3 py-2 text-left transition-all ${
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
                          <span className="font-display truncate text-[15px] font-bold text-[#F4F7FC]">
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
      </div>

      {/* Bottom Row: Orbi (left) + Zoom / Срез / Факты / В ОПЫТ! (right) */}
      <div className="flex items-end justify-between gap-4">
        <div className="pointer-events-auto max-w-[420px]">
          <OrbiWidget
            bodyId={body.id}
            onTapHint={() => {
              sayOrbi(
                'Попробуй нажать «Срез» для взгляда внутрь или «В ОПЫТ!» для лаборатории.',
                'happy'
              );
              audioEngine.playOrbiMood('happy');
            }}
          />
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2.5">
          {/* Zoom − / + */}
          <div className="flex items-center gap-1.5">
            <CockpitButton
              variant="secondary"
              size="md"
              aria-label="Отдалить"
              className="w-[56px] px-0"
              onClick={() => onZoomDelta(-0.75)}
            >
              <Minus size={22} strokeWidth={2.6} />
            </CockpitButton>
            <CockpitButton
              variant="secondary"
              size="md"
              aria-label="Приблизить"
              className="w-[56px] px-0"
              onClick={() => onZoomDelta(0.75)}
            >
              <Plus size={22} strokeWidth={2.6} />
            </CockpitButton>
          </div>

          {/* Срез toggle */}
          <CockpitButton
            variant={isCutawayOpen ? 'primary' : 'secondary'}
            size="md"
            icon={<Layers size={20} />}
            onClick={handleToggleCutaway}
          >
            Срез
          </CockpitButton>

          {/* Факты button with badge N/3 and sparkle if deep card unopened */}
          <div className="relative">
            <CockpitButton
              variant="branch"
              branchColor={branchColor}
              active={isFactOverlayOpen}
              size="md"
              icon={<BookOpen size={20} />}
              onClick={() => setFactOverlayOpen(!isFactOverlayOpen)}
            >
              Факты
            </CockpitButton>
            <span className="tabular-nums pointer-events-none absolute -top-2.5 -right-2 flex h-[24px] min-w-[36px] items-center justify-center gap-0.5 rounded-full border border-white/25 bg-[#1B2847] px-1.5 text-[11px] font-extrabold text-[#F4F7FC] shadow">
              {Math.min(body.factCards.length, unlockedFactsCount)}/{body.factCards.length}
              {!deepCardOpened && <Sparkles size={11} className="text-[#FFD166]" />}
            </span>
          </div>

          {/* Main CTA: В ОПЫТ! */}
          <CockpitButton
            variant="primary"
            size="lg"
            icon={<Rocket size={24} strokeWidth={2.4} />}
            onClick={() => openLab(body.id)}
            className="min-w-[168px]"
          >
            В ОПЫТ!
          </CockpitButton>
        </div>
      </div>
    </div>
  );
}
