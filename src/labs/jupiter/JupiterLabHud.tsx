import { useEffect, useRef } from 'react';
import { Globe, Shield, Sparkles, Wind, Zap } from 'lucide-react';
import { JUPITER_SPEC } from '@/data/celestial/jupiter';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readJupiterState } from './types';

export default function JupiterLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readJupiterState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('jupiter_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const missionDone = state.compareEarth && state.savedCount > 0;

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Юпитер" backLabel="В космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={JUPITER_SPEC} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto cockpit-tile flex items-center gap-1 rounded-full p-1">
            <button
              type="button"
              onClick={() => {
                api.playSfx('ui_toggle');
                patchLabState({ mode: 'storm' });
              }}
              className={`flex min-h-[46px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[14px] font-bold ${
                state.mode === 'storm' ? 'bg-[#FFB84D] text-[#1A1205]' : 'text-[#B8C6E0]'
              }`}
            >
              <Wind size={17} /> Шторм
            </button>
            <button
              type="button"
              onClick={() => {
                api.playSfx('ui_toggle');
                patchLabState({ mode: 'shield' });
                const l = getOrbiLine('jupiter_shield_mode');
                api.sayOrbi(l.text, l.mood, l.id);
              }}
              className={`flex min-h-[46px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[14px] font-bold ${
                state.mode === 'shield' ? 'bg-[#38D9F5] text-[#071826]' : 'text-[#B8C6E0]'
              }`}
            >
              <Shield size={17} /> Щит
            </button>
          </div>
          <WorldModeDock body={JUPITER_SPEC} activeMode="lab" compact />
        </div>

        <MissionBanner
          done={missionDone}
          text={
            state.mode === 'storm'
              ? 'Сравни шторм с Землёй'
              : 'Запусти астероид мимо Земли'
          }
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[274px] flex-col gap-3">
          {state.mode === 'storm' ? (
            <>
              <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
                <TactileSlider
                  label="🌀 Скорость"
                  valueLabel={`${state.stormSpeed.toFixed(1)}×`}
                  value={state.stormSpeed}
                  min={0.5}
                  max={3}
                  step={0.25}
                  accentColor="#FFB84D"
                  onChange={(stormSpeed) => patchLabState({ stormSpeed })}
                />
              </div>

              <CockpitButton
                variant={state.compareEarth ? 'primary' : 'branch'}
                branchColor="#38D9F5"
                size="md"
                icon={<Globe size={20} />}
                onClick={() => {
                  const next = !state.compareEarth;
                  patchLabState({ compareEarth: next });
                  if (next) {
                    api.playSfx('scale_pop');
                    api.awardStamp('jupiter_b1', { delayMs: 800 });
                    api.unlockFactCard('jupiter_f2');
                    const l = getOrbiLine('jupiter_compare');
                    api.sayOrbi(l.text, l.mood, l.id);
                    if (state.savedCount > 0) api.awardStamp('jupiter_core', { delayMs: 1100 });
                  }
                }}
                className="min-h-[56px] w-full"
              >
                {state.compareEarth ? 'Скрыть Землю' : 'Сравнить'}
              </CockpitButton>

              <CockpitButton
                variant="secondary"
                size="md"
                icon={<Zap size={20} />}
                onClick={() => {
                  api.playSfx('layer_ping');
                  patchLabState({ lightningNonce: state.lightningNonce + 1 });
                  const l = getOrbiLine('jupiter_lightning');
                  api.sayOrbi(l.text, l.mood, l.id);
                }}
                className="min-h-[56px] w-full"
              >
                Молния
              </CockpitButton>
            </>
          ) : (
            <>
              <div className="cockpit-tile flex flex-col items-center rounded-[18px] py-3">
                <span className="text-[30px]">🛡️</span>
                <span className="tabular-nums font-display text-[22px] font-bold text-[#38D9F5]">
                  Отклонено: {state.savedCount}
                </span>
              </div>

              <CockpitButton
                variant="primary"
                size="lg"
                icon={<Sparkles size={21} />}
                onClick={() => {
                  const nextCount = state.savedCount + 1;
                  api.playSfx('rocket_escape');
                  patchLabState({ asteroidNonce: state.asteroidNonce + 1, savedCount: nextCount });
                  api.awardStamp('jupiter_b2', { delayMs: 900 });
                  api.unlockFactCard('jupiter_f3');
                  api.awardStamp('jupiter_core', { delayMs: 1200 });
                  const l = getOrbiLine('jupiter_shield_save');
                  api.sayOrbi(l.text, l.mood, l.id);
                }}
                className="min-h-[60px] w-full"
              >
                Астероид
              </CockpitButton>
            </>
          )}
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="jupiter"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('jupiter_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
