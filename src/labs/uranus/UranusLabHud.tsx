import { useEffect, useRef } from 'react';
import { RefreshCw, Snowflake } from 'lucide-react';
import { URANUS_SPEC } from '@/data/celestial/uranus';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readUranusState } from './types';

export default function UranusLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readUranusState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('uranus_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const handleTiltChange = (val: number) => {
    const patch: Record<string, unknown> = { tiltDeg: val };
    if (val >= 90 && !state.triedTilt) {
      patch.triedTilt = true;
      api.playSfx('layer_ping');
      api.unlockFactCard('uranus_f1');
      if (state.triedSeason) api.awardStamp('uranus_core', { delayMs: 800 });
      const l = getOrbiLine('uranus_tilt');
      api.sayOrbi(l.text, l.mood, l.id);
    }
    patchLabState(patch);
  };

  const missionDone = state.triedTilt && state.triedSeason;

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Уран" backLabel="В космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={URANUS_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={URANUS_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={missionDone}
          text={missionDone ? 'Уран катится на боку!' : 'Наклони ось до 98°'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[274px] flex-col gap-3">
          <div className="cockpit-tile flex flex-col items-center rounded-[18px] py-3">
            <span className="tabular-nums font-display text-[34px] font-bold text-[#8CE0EB]">
              {Math.round(state.tiltDeg)}°
            </span>
          </div>

          <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
            <TactileSlider
              label="📐 Наклон оси"
              valueLabel={`${Math.round(state.tiltDeg)}°`}
              value={state.tiltDeg}
              min={0}
              max={98}
              step={2}
              accentColor="#8CE0EB"
              markers={[
                { value: 23, label: '🌍', color: '#38D9F5' },
                { value: 96, label: '98°', color: '#FFD166' },
              ]}
              onChange={handleTiltChange}
            />
          </div>

          <CockpitButton
            variant="primary"
            size="md"
            icon={<RefreshCw size={20} />}
            onClick={() => {
              const next = !state.halfOrbit;
              patchLabState({ halfOrbit: next, triedSeason: true });
              api.playSfx('ui_toggle');
              api.awardStamp('uranus_b1', { delayMs: 800 });
              api.unlockFactCard('uranus_f2');
              if (state.triedTilt) api.awardStamp('uranus_core', { delayMs: 1100 });
              const l = getOrbiLine('uranus_season');
              api.sayOrbi(l.text, l.mood, l.id);
            }}
            className="min-h-[56px] w-full"
          >
            +42 года
          </CockpitButton>

          <CockpitButton
            variant={state.windOn ? 'branch' : 'secondary'}
            branchColor="#8CE0EB"
            size="md"
            icon={<Snowflake size={20} />}
            onClick={() => {
              const next = !state.windOn;
              patchLabState({ windOn: next });
              if (next) {
                api.playSfx('zone_cold');
                api.awardStamp('uranus_b2', { delayMs: 800 });
                api.unlockFactCard('uranus_f3');
                const l = getOrbiLine('uranus_wind');
                api.sayOrbi(l.text, l.mood, l.id);
              }
            }}
            className="min-h-[56px] w-full"
          >
            Метель
          </CockpitButton>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="uranus"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('uranus_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
