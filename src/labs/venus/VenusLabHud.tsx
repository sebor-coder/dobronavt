import { useEffect, useRef } from 'react';
import { Cloud, Radar, RotateCcw } from 'lucide-react';
import { VENUS_SPEC } from '@/data/celestial/venus';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readVenusState } from './types';

export default function VenusLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readVenusState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const line = getOrbiLine('venus_arrive');
    api.sayOrbi(line.text, line.mood, line.id);
  }, [api]);

  const tempC = Math.round(95 + state.cloudThickness * 370);
  const missionDone = state.visitedThin && state.visitedThick;

  const handleCloudsChange = (val: number) => {
    const patch: Record<string, unknown> = { cloudThickness: val };
    if (val <= 0.25 && !state.visitedThin) {
      patch.visitedThin = true;
      api.playSfx('zone_life');
      const l = getOrbiLine('venus_thin');
      api.sayOrbi(l.text, l.mood, l.id);
      if (state.visitedThick) api.awardStamp('venus_core', { delayMs: 800 });
    } else if (val >= 0.85 && !state.visitedThick) {
      patch.visitedThick = true;
      api.playSfx('zone_hot');
      const l = getOrbiLine('venus_thick');
      api.sayOrbi(l.text, l.mood, l.id);
      if (state.visitedThin) api.awardStamp('venus_core', { delayMs: 800 });
    }
    patchLabState(patch);
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Венера" backLabel="В космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={VENUS_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={VENUS_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={missionDone}
          text={missionDone ? 'Секрет облаков раскрыт!' : 'Сделай облака гуще и тоньше'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[274px] flex-col gap-3">
          <div className="cockpit-tile flex flex-col items-center rounded-[18px] py-3">
            <span className="text-[28px]">{tempC > 320 ? '🔥' : '🌤️'}</span>
            <span className="tabular-nums font-display text-[32px] font-bold text-[#FFB84D]">
              +{tempC} °C
            </span>
          </div>

          <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
            <TactileSlider
              label="☁️ Облака"
              valueLabel={`${Math.round(state.cloudThickness * 100)}%`}
              value={state.cloudThickness}
              min={0}
              max={1}
              step={0.05}
              accentColor="#FFB84D"
              trackGradient="linear-gradient(90deg, #4FD8F7 0%, #FFD166 55%, #FF6B47 100%)"
              markers={[
                { value: 0.08, label: 'Мало', color: '#7CEBFF' },
                { value: 0.92, label: 'Густо', color: '#FF9B73' },
              ]}
              onChange={handleCloudsChange}
            />
          </div>

          <CockpitButton
            variant={state.radarOn ? 'primary' : 'branch'}
            branchColor="#38D9F5"
            size="md"
            icon={<Radar size={20} />}
            onClick={() => {
              const next = !state.radarOn;
              patchLabState({ radarOn: next });
              if (next) {
                api.playSfx('radar_ping');
                api.awardStamp('venus_b1', { delayMs: 800 });
                api.unlockFactCard('venus_f3');
                const l = getOrbiLine('venus_radar');
                api.sayOrbi(l.text, l.mood, l.id);
              }
            }}
            className="min-h-[56px] w-full"
          >
            {state.radarOn ? 'Вулканы!' : 'Радар'}
          </CockpitButton>

          <CockpitButton
            variant={state.reverseSpin ? 'branch' : 'secondary'}
            branchColor="#FFD166"
            size="md"
            icon={<RotateCcw size={20} />}
            onClick={() => {
              const next = !state.reverseSpin;
              patchLabState({ reverseSpin: next });
              if (next) {
                api.playSfx('ui_toggle');
                api.awardStamp('venus_b2', { delayMs: 800 });
                api.unlockFactCard('venus_f2');
                const l = getOrbiLine('venus_reverse');
                api.sayOrbi(l.text, l.mood, l.id);
              }
            }}
            className="min-h-[56px] w-full"
          >
            <Cloud size={0} className="hidden" />
            Обратный ход
          </CockpitButton>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="venus"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const line = getOrbiLine('venus_hint');
          api.sayOrbi(line.text, line.mood, line.id);
        }}
      />
    </div>
  );
}
