import { useEffect, useRef } from 'react';
import { Sun } from 'lucide-react';
import { NEBULA_SPEC } from '@/data/celestial/nebula';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readNebulaState, type StarKind } from './types';

const STAR_BTNS: { id: StarKind; label: string; color: string }[] = [
  { id: 'red', label: 'Красная', color: '#FF7B57' },
  { id: 'yellow', label: 'Жёлтая', color: '#FFD166' },
  { id: 'blue', label: 'Голубая', color: '#64C8FF' },
];

export default function NebulaLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readNebulaState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('nebula_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const handleSqueeze = (val: number) => {
    const patch: Record<string, unknown> = { squeeze: val };
    if (val >= 0.85 && !state.starBorn) {
      patch.starBorn = true;
      api.playSfx('zone_life');
      api.awardStamp('nebula_core', { delayMs: 800 });
      api.awardStamp('nebula_b2', { delayMs: 1200 });
      api.unlockFactCard('nebula_f2');
      const l = getOrbiLine('nebula_born');
      api.sayOrbi(l.text, l.mood, l.id);
    }
    patchLabState(patch);
  };

  const handlePickKind = (kind: StarKind) => {
    api.playSfx('ui_toggle');
    const triedKinds = state.triedKinds.includes(kind)
      ? state.triedKinds
      : [...state.triedKinds, kind];
    patchLabState({ starKind: kind, triedKinds });
    if (triedKinds.length >= 3) {
      api.awardStamp('nebula_b1', { delayMs: 800 });
      api.unlockFactCard('nebula_f3');
    }
    const lineKey = kind === 'red' ? 'nebula_red' : kind === 'blue' ? 'nebula_blue' : 'nebula_yellow';
    const l = getOrbiLine(lineKey);
    api.sayOrbi(l.text, l.mood, l.id);
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Туманность" backLabel="Дальний космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={NEBULA_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={NEBULA_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={state.starBorn}
          text={state.starBorn ? 'Новая звезда зажглась!' : 'Сожми облако, чтобы зажечь звезду'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[280px] flex-col gap-3">
          <div className="cockpit-tile flex flex-col items-center rounded-[18px] py-3">
            <Sun
              size={30}
              style={{
                color:
                  state.starKind === 'red'
                    ? '#FF7B57'
                    : state.starKind === 'blue'
                      ? '#64C8FF'
                      : '#FFD166',
              }}
            />
            <span className="mt-1 font-display text-[17px] font-bold text-[#F4F7FC]">
              {state.squeeze >= 0.85 ? 'Звезда горит!' : 'Облако газа'}
            </span>
          </div>

          <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
            <TactileSlider
              label="Сжатие облака"
              valueLabel={`${Math.round(state.squeeze * 100)}%`}
              value={state.squeeze}
              min={0}
              max={1}
              step={0.05}
              accentColor="#E85EA8"
              trackGradient="linear-gradient(90deg, #4C2E99 0%, #E85EA8 50%, #FFE082 100%)"
              markers={[
                { value: 0.08, label: 'Пыль', color: '#B8C6E0' },
                { value: 0.92, label: 'Звезда', color: '#FFD166' },
              ]}
              onChange={handleSqueeze}
            />
          </div>

          <div className="cockpit-tile rounded-[18px] p-2">
            <div className="mb-1.5 px-1 text-[12px] font-bold text-[#A8BBE0]">Тип звезды</div>
            <div className="grid grid-cols-3 gap-1.5">
              {STAR_BTNS.map((b) => {
                const active = state.starKind === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handlePickKind(b.id)}
                    className={`min-h-[48px] cursor-pointer rounded-[12px] border text-[12px] font-bold transition-all ${
                      active
                        ? 'text-[#0B1524] shadow'
                        : 'border-white/15 bg-[#141E36]/85 text-[#E6ECF5]'
                    }`}
                    style={
                      active ? { backgroundColor: b.color, borderColor: '#FFFFFFAA' } : undefined
                    }
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>
          </div>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="nebula"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('nebula_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
