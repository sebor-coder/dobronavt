import { useEffect, useRef } from 'react';
import { Layers, Minus, Plus, Sparkles, X, Zap } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { getOrbiLine } from '@/data/orbiScripts';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';
import { CockpitButton } from '@/ui/components';
import { OrbiWidget } from '@/ui/orbi';
import { TopBar } from './TopBar';
import { WorldModeDock } from './WorldModeDock';

export interface ObjectInspectHudProps {
  body: CelestialBodySpec;
  onZoomDelta: (delta: number) => void;
  spinBoost?: boolean;
  onToggleSpinBoost?: () => void;
  onTriggerWonder?: () => void;
}

export function ObjectInspectHud({
  body,
  onZoomDelta,
  spinBoost = false,
  onToggleSpinBoost,
  onTriggerWonder,
}: ObjectInspectHudProps) {
  const isCutawayOpen = useAppStore((s) => s.isCutawayOpen);
  const selectedLayerId = useAppStore((s) => s.selectedLayerId);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);

  const setCutawayOpen = useAppStore((s) => s.setCutawayOpen);
  const selectLayer = useAppStore((s) => s.selectLayer);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const awardStamp = useAppStore((s) => s.awardStamp);
  const unlockFactCard = useAppStore((s) => s.unlockFactCard);
  const recordWhatIf = useAppStore((s) => s.recordWhatIf);

  const lastSpokenLayerRef = useRef<string | null>(null);
  const suppressNextAutoLayerVoiceRef = useRef(false);

  useEffect(() => {
    if (!isCutawayOpen || !selectedLayerId) {
      lastSpokenLayerRef.current = null;
      return;
    }
    if (lastSpokenLayerRef.current === selectedLayerId) return;
    lastSpokenLayerRef.current = selectedLayerId;

    if (suppressNextAutoLayerVoiceRef.current) {
      suppressNextAutoLayerVoiceRef.current = false;
      return;
    }

    const layer = body.cutawayLayers.find((l) => l.id === selectedLayerId);
    if (!layer) return;

    if (body.id === 'sun' && layer.id === 'solar_core') {
      awardStamp(body.id, 'sun_b1', { delayMs: 900 });
      unlockFactCard(body.id, 'sun_f1');
      recordWhatIf('sun', 'core_temp');
      const line = getOrbiLine('sun_core_found');
      sayOrbi(line.text, line.mood, line.id);
      return;
    }

    sayOrbi(`${layer.name}. ${layer.summary}`, 'curious', `layer_${layer.id}`);
  }, [isCutawayOpen, selectedLayerId, body, sayOrbi, awardStamp, unlockFactCard, recordWhatIf]);

  function handleToggleCutaway() {
    const next = !isCutawayOpen;
    audioEngine.playSfx('cutaway_toggle');
    setCutawayOpen(next);
    if (next) {
      if (!selectedLayerId && body.cutawayLayers[0]) {
        if (audioEngine.isOrbiSpeaking()) {
          suppressNextAutoLayerVoiceRef.current = true;
        }
        selectLayer(body.cutawayLayers[0].id, body.id);
      } else if (!audioEngine.isOrbiSpeaking()) {
        sayOrbi(
          'Смотри, что внутри! Нажимай на слои справа — каждый подсветится!',
          'curious',
          'cutaway_hint'
        );
      }
    }
  }

  const isDeepSpaceBody = body.mapZone === 'deep_space';
  const openHyperjump = useAppStore((s) => s.openHyperjump);

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Minimal TopBar — smart back returns to Deep Space or Solar System */}
      <TopBar
        mode="subview"
        title={body.name}
        backLabel={isDeepSpaceBody ? 'Дальний космос' : 'В космос'}
        onBack={isDeepSpaceBody ? openHyperjump : undefined}
        showGear
      />

      {/* Middle area: open interactive 3D planet + Cutaway drawer + Right tactile toy strip */}
      <div className="relative flex flex-1 items-center justify-end gap-3 py-2">
        <div className="pointer-events-none flex items-center gap-3">
          <AnimatePresence>
            {isCutawayOpen && !isFactOverlayOpen && (
              <motion.aside
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="cockpit-glass pointer-events-auto flex max-h-[calc(100dvh-220px)] w-[300px] flex-col rounded-[24px] p-3.5"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers size={18} className="text-[#8BF9FF]" />
                    <h2 className="font-display text-[16px] font-bold text-[#F4F7FC]">
                      Слои внутри
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Закрыть слои"
                    onClick={() => {
                      audioEngine.playSfx('ui_tap');
                      setCutawayOpen(false);
                    }}
                    className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full bg-[#1B2847]/80 text-[#B8C6E0] hover:text-[#F4F7FC]"
                  >
                    <X size={19} />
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
                          audioEngine.playSfx('layer_ping');
                          selectLayer(layer.id, body.id);
                        }}
                        className={`flex min-h-[50px] w-full cursor-pointer flex-col items-start justify-center rounded-[16px] border px-3 py-2 text-left transition-all ${
                          isActive
                            ? 'border-[#8BF9FF] bg-[#1D3559] shadow-[0_0_16px_rgba(139,249,255,0.28)]'
                            : 'cockpit-tile hover:bg-[#223359]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`h-[16px] w-[16px] shrink-0 rounded-full border ${
                                isActive ? 'border-[#8BF9FF] ring-2 ring-[#8BF9FF]/50' : 'border-white/50'
                              }`}
                              style={{ backgroundColor: layer.colorHex }}
                            />
                            <span className="font-display text-[15px] font-bold text-[#F4F7FC]">
                              {layer.name}
                            </span>
                          </div>
                          {layer.metricLabel && (
                            <span className="tabular-nums shrink-0 text-[12px] font-bold text-[#8BF9FF]">
                              {layer.metricLabel}
                            </span>
                          )}
                        </div>
                        {isActive && (
                          <p className="mt-1 text-[13px] leading-snug text-[#DCE8FA]">
                            {layer.summary}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Compact tactile toy buttons (icon + 1 word!) */}
          <div className="pointer-events-auto flex flex-col items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={handleToggleCutaway}
              aria-pressed={isCutawayOpen}
              className={`font-display flex min-h-[64px] w-[78px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[20px] border px-1.5 py-1.5 text-[12px] font-bold shadow-lg transition-colors ${
                isCutawayOpen
                  ? 'border-[#FFE0A3]/80 bg-[#F5A623] text-[#131926]'
                  : 'cockpit-glass text-[#F4F7FC] hover:bg-[#223359]/90'
              }`}
            >
              <Layers size={22} strokeWidth={2.3} />
              <span>{isCutawayOpen ? 'Собрать' : 'Разрезать'}</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onToggleSpinBoost}
              aria-pressed={spinBoost}
              aria-label="Крутить быстрее"
              className={`font-display flex min-h-[58px] w-[78px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border px-1 py-1.5 text-[11px] font-bold shadow-md transition-colors ${
                spinBoost
                  ? 'border-[#A8FFE2]/80 bg-[#2EE6A6] text-[#09211B]'
                  : 'cockpit-glass text-[#38D9F5] hover:bg-[#223359]/90'
              }`}
            >
              <Zap size={20} strokeWidth={2.4} />
              <span>Быстро</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={onTriggerWonder}
              aria-label="Чудо планеты"
              className="font-display cockpit-glass flex min-h-[58px] w-[78px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[18px] border-[#FFD166]/60 px-1 py-1.5 text-[11px] font-bold text-[#FFD166] shadow-md hover:bg-[#3A2F18]/80"
            >
              <Sparkles size={20} strokeWidth={2.3} />
              <span>Чудо</span>
            </motion.button>

            <div className="cockpit-glass flex flex-col gap-1 rounded-[16px] p-1">
              <CockpitButton
                variant="ghost"
                size="sm"
                aria-label="Приблизить"
                className="h-[44px] w-[44px] rounded-[12px] px-0"
                onClick={() => onZoomDelta(0.85)}
              >
                <Plus size={20} strokeWidth={2.6} />
              </CockpitButton>
              <CockpitButton
                variant="ghost"
                size="sm"
                aria-label="Отдалить"
                className="h-[44px] w-[44px] rounded-[12px] px-0"
                onClick={() => onZoomDelta(-0.85)}
              >
                <Minus size={20} strokeWidth={2.6} />
              </CockpitButton>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Orbi (left) + Unified WorldModeDock (right) */}
      <div className="flex items-end justify-between gap-4">
        <div className="pointer-events-auto max-w-[340px]">
          <OrbiWidget
            bodyId={body.id}
            onTapHint={() => {
              audioEngine.unlock();
              sayOrbi(
                'Нажми «Разрезать» справа, чтобы заглянуть внутрь, или кнопку опыта внизу!',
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
