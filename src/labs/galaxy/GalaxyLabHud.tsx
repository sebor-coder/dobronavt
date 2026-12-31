import { useEffect, useRef } from 'react';
import { MapPin } from 'lucide-react';
import { GALAXY_SPEC } from '@/data/celestial/galaxy';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readGalaxyState, type GalaxyShape } from './types';

const SHAPE_OPTIONS: { id: GalaxyShape; label: string }[] = [
  { id: 'spiral', label: 'Спираль' },
  { id: 'sphere', label: 'Шар' },
  { id: 'ring', label: 'Кольцо' },
];

export default function GalaxyLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readGalaxyState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('galaxy_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const handlePickShape = (shape: GalaxyShape) => {
    api.playSfx('ui_toggle');
    const triedShapes = state.triedShapes.includes(shape)
      ? state.triedShapes
      : [...state.triedShapes, shape];
    patchLabState({ shape, triedShapes });
    if (triedShapes.length >= 3) {
      api.awardStamp('galaxy_b1', { delayMs: 800 });
      api.unlockFactCard('galaxy_f3');
    }
    const l = getOrbiLine('galaxy_shape');
    api.sayOrbi(l.text, l.mood, l.id);
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Галактика" backLabel="Дальний космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={GALAXY_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={GALAXY_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={state.showHome}
          text={state.showHome ? 'Мы живём в одном из рукавов галактики!' : 'Найди наш дом в галактике'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[280px] flex-col gap-3">
          <div className="cockpit-tile rounded-[18px] p-2">
            <div className="mb-1.5 px-1 text-[12px] font-bold text-[#A8BBE0]">Форма галактики</div>
            <div className="grid grid-cols-3 gap-1.5">
              {SHAPE_OPTIONS.map((opt) => {
                const active = state.shape === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handlePickShape(opt.id)}
                    className={`min-h-[48px] cursor-pointer rounded-[12px] border text-[12px] font-bold transition-all ${
                      active
                        ? 'border-[#8FB8FF]/80 bg-[#5CB8FF] text-[#071826]'
                        : 'border-white/15 bg-[#141E36]/85 text-[#E6ECF5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
            <TactileSlider
              label="Вращение"
              valueLabel={`${state.spinSpeed.toFixed(1).replace('.', ',')}×`}
              value={state.spinSpeed}
              min={0.5}
              max={4}
              step={0.5}
              accentColor="#8FB8FF"
              onChange={(val) => {
                patchLabState({ spinSpeed: val });
                if (val >= 3) {
                  api.awardStamp('galaxy_b2', { delayMs: 800 });
                  api.unlockFactCard('galaxy_f2');
                  const l = getOrbiLine('galaxy_fast');
                  api.sayOrbi(l.text, l.mood, l.id);
                }
              }}
            />
          </div>

          <CockpitButton
            variant={state.showHome ? 'branch' : 'primary'}
            branchColor="#2EE6A6"
            size="lg"
            icon={<MapPin size={21} />}
            onClick={() => {
              api.playSfx('layer_ping');
              patchLabState({ showHome: true });
              api.awardStamp('galaxy_core', { delayMs: 800 });
              api.unlockFactCard('galaxy_f1');
              const l = getOrbiLine('galaxy_home');
              api.sayOrbi(l.text, l.mood, l.id);
            }}
            className="min-h-[58px] w-full"
          >
            {state.showHome ? 'Мы здесь!' : 'Где мы?'}
          </CockpitButton>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="galaxy"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('galaxy_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
