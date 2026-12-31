import { useEffect, useRef } from 'react';
import { Gem } from 'lucide-react';
import { NEPTUNE_SPEC } from '@/data/celestial/neptune';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readNeptuneState } from './types';

export default function NeptuneLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readNeptuneState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('neptune_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const supersonic = state.windKmh >= 1200;
  const missionDone = state.reachedSupersonic && state.diamondRain;

  const handleWindChange = (val: number) => {
    const patch: Record<string, unknown> = { windKmh: val };
    if (val >= 1600 && !state.reachedSupersonic) {
      patch.reachedSupersonic = true;
      api.playSfx('rocket_escape');
      api.awardStamp('neptune_b1', { delayMs: 800 });
      api.unlockFactCard('neptune_f1');
      if (state.diamondRain) api.awardStamp('neptune_core', { delayMs: 1100 });
      const l = getOrbiLine('neptune_supersonic');
      api.sayOrbi(l.text, l.mood, l.id);
    }
    patchLabState(patch);
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Нептун" backLabel="В космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={NEPTUNE_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={NEPTUNE_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={missionDone}
          text={missionDone ? 'Ветер и алмазы изучены!' : 'Разгони ветер быстрее самолёта'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[274px] flex-col gap-3">
          <div className="cockpit-tile flex flex-col items-center rounded-[18px] py-3">
            <span className="text-[28px]">{supersonic ? '🌪️' : '🍃'}</span>
            <span className="tabular-nums font-display text-[28px] font-bold text-[#7CEBFF]">
              {state.windKmh} км/ч
            </span>
          </div>

          <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
            <TactileSlider
              label="💨 Ветер"
              valueLabel={supersonic ? 'Быстрее ✈️' : ''}
              value={state.windKmh}
              min={50}
              max={2100}
              step={50}
              accentColor="#38D9F5"
              trackGradient="linear-gradient(90deg, #4FD8F7 0%, #336CE0 55%, #FFB84D 100%)"
              markers={[
                { value: 900, label: '✈️', color: '#FFD166' },
                { value: 2050, label: '🌪️', color: '#7CEBFF' },
              ]}
              onChange={handleWindChange}
            />
          </div>

          <CockpitButton
            variant={state.diamondRain ? 'primary' : 'branch'}
            branchColor="#7CEBFF"
            size="lg"
            icon={<Gem size={20} />}
            onClick={() => {
              const next = !state.diamondRain;
              patchLabState({ diamondRain: next });
              if (next) {
                api.playSfx('layer_ping');
                api.awardStamp('neptune_b2', { delayMs: 800 });
                api.unlockFactCard('neptune_f2');
                if (state.reachedSupersonic) api.awardStamp('neptune_core', { delayMs: 1100 });
                const l = getOrbiLine('neptune_diamonds');
                api.sayOrbi(l.text, l.mood, l.id);
              }
            }}
            className="min-h-[58px] w-full"
          >
            {state.diamondRain ? 'Алмазный дождь!' : 'Алмазы'}
          </CockpitButton>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="neptune"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('neptune_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
