import { useEffect, useRef } from 'react';
import { Orbit, Sparkles, Waves } from 'lucide-react';
import { SATURN_SPEC } from '@/data/celestial/saturn';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readSaturnState, type OceanPlanetChoice } from './types';

export default function SaturnLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readSaturnState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('saturn_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const handleDropPlanet = (choice: OceanPlanetChoice) => {
    api.playSfx(choice === 'saturn' ? 'zone_life' : 'ocean_splash');
    const isFloat = choice === 'saturn';
    const nextTriedFloat = state.triedFloat || isFloat;
    const nextTriedSink = state.triedSink || !isFloat;
    patchLabState({
      droppedBody: choice,
      dropNonce: state.dropNonce + 1,
      triedFloat: nextTriedFloat,
      triedSink: nextTriedSink,
    });
    api.awardStamp('saturn_b2', { delayMs: 800 });
    api.unlockFactCard('saturn_f2');
    if (nextTriedFloat) {
      api.awardStamp('saturn_core', { delayMs: 1100 });
    }
    const l = getOrbiLine(isFloat ? 'saturn_float' : 'saturn_sink');
    api.sayOrbi(l.text, l.mood, l.id);
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Сатурн" backLabel="В космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={SATURN_SPEC} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto cockpit-tile flex items-center gap-1 rounded-full p-1">
            <button
              type="button"
              onClick={() => {
                api.playSfx('ui_toggle');
                patchLabState({ mode: 'rings' });
              }}
              className={`flex min-h-[46px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[14px] font-bold ${
                state.mode === 'rings' ? 'bg-[#EBD6A8] text-[#1D160A]' : 'text-[#B8C6E0]'
              }`}
            >
              <Sparkles size={17} /> Кольца
            </button>
            <button
              type="button"
              onClick={() => {
                api.playSfx('ui_toggle');
                patchLabState({ mode: 'ocean' });
                const l = getOrbiLine('saturn_ocean_intro');
                api.sayOrbi(l.text, l.mood, l.id);
              }}
              className={`flex min-h-[46px] cursor-pointer items-center gap-1.5 rounded-full px-4 text-[14px] font-bold ${
                state.mode === 'ocean' ? 'bg-[#38D9F5] text-[#071826]' : 'text-[#B8C6E0]'
              }`}
            >
              <Waves size={17} /> Океан
            </button>
          </div>
          <WorldModeDock body={SATURN_SPEC} activeMode="lab" compact />
        </div>

        <MissionBanner
          done={state.mode === 'rings' ? state.shepherdOn : state.triedFloat}
          text={
            state.mode === 'rings'
              ? state.shepherdOn
                ? 'Щель в кольцах открыта!'
                : 'Запусти луну-пастуха'
              : state.triedFloat
                ? 'Сатурн всплыл — он легче воды!'
                : 'Утонет или всплывёт?'
          }
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[274px] flex-col gap-3">
          {state.mode === 'rings' ? (
            <>
              <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
                <TactileSlider
                  label="Скорость колец"
                  valueLabel={`${state.ringSpeed.toFixed(1)}×`}
                  value={state.ringSpeed}
                  min={0.2}
                  max={3}
                  step={0.2}
                  accentColor="#EBD6A8"
                  onChange={(ringSpeed) => patchLabState({ ringSpeed })}
                />
              </div>

              <CockpitButton
                variant={state.shepherdOn ? 'primary' : 'branch'}
                branchColor="#38D9F5"
                size="lg"
                icon={<Orbit size={20} />}
                onClick={() => {
                  const next = !state.shepherdOn;
                  patchLabState({ shepherdOn: next });
                  if (next) {
                    api.playSfx('layer_ping');
                    api.awardStamp('saturn_b1', { delayMs: 800 });
                    api.unlockFactCard('saturn_f3');
                    const l = getOrbiLine('saturn_shepherd');
                    api.sayOrbi(l.text, l.mood, l.id);
                  }
                }}
                className="min-h-[58px] w-full"
              >
                {state.shepherdOn ? 'Щель открыта!' : 'Луна-пастух'}
              </CockpitButton>
            </>
          ) : (
            <div className="flex flex-col gap-2.5">
              <CockpitButton
                variant={state.droppedBody === 'earth' ? 'branch' : 'secondary'}
                branchColor="#38D9F5"
                size="lg"
                onClick={() => handleDropPlanet('earth')}
                className="min-h-[56px] w-full"
              >
                🌍 Земля
              </CockpitButton>
              <CockpitButton
                variant={state.droppedBody === 'mars' ? 'branch' : 'secondary'}
                branchColor="#FF8266"
                size="lg"
                onClick={() => handleDropPlanet('mars')}
                className="min-h-[56px] w-full"
              >
                🔴 Марс
              </CockpitButton>
              <CockpitButton
                variant="primary"
                size="lg"
                onClick={() => handleDropPlanet('saturn')}
                className="min-h-[60px] w-full"
              >
                🪐 Сатурн
              </CockpitButton>
            </div>
          )}
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="saturn"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('saturn_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
