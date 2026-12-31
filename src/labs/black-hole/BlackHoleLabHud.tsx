import { useEffect, useRef } from 'react';
import { Sparkles, Zap } from 'lucide-react';
import { BLACK_HOLE_SPEC } from '@/data/celestial/black-hole';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readBlackHoleState } from './types';

export default function BlackHoleLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readBlackHoleState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('black_hole_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const massFactor = state.massive ? 1.38 : 1.0;
  const startY = 0.2 + state.beamHeight * 1.48;
  const willCapture = startY < 0.88 * massFactor;
  const missionDone = state.triedBend && state.triedCapture;

  const handleFire = () => {
    api.playSfx(willCapture ? 'zone_hot' : 'layer_ping');
    const nextBend = state.triedBend || !willCapture;
    const nextCap = state.triedCapture || willCapture;
    patchLabState({
      fireNonce: state.fireNonce + 1,
      triedBend: nextBend,
      triedCapture: nextCap,
    });
    if (willCapture) {
      api.awardStamp('black-hole_b1', { delayMs: 800 });
      api.unlockFactCard('black-hole_f3');
      const l = getOrbiLine('black_hole_capture');
      api.sayOrbi(l.text, l.mood, l.id);
    } else {
      api.awardStamp('black-hole_core', { delayMs: 800 });
      api.unlockFactCard('black-hole_f1');
      const l = getOrbiLine('black_hole_bend');
      api.sayOrbi(l.text, l.mood, l.id);
    }
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Чёрная дыра" backLabel="Дальний космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={BLACK_HOLE_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={BLACK_HOLE_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={missionDone}
          text={missionDone ? 'Свет и граница проверены!' : 'Пусти луч света мимо чёрной дыры'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[280px] flex-col gap-3">
          <div className="cockpit-tile rounded-[18px] px-3 py-2.5 text-center font-display text-[15px] font-bold">
            <span style={{ color: willCapture ? '#FF9B73' : '#5CF2FF' }}>
              {willCapture ? 'Луч исчезнет внутри' : 'Луч обогнёт край'}
            </span>
          </div>

          <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
            <TactileSlider
              label="Высота луча"
              valueLabel={`${Math.round(state.beamHeight * 100)}%`}
              value={state.beamHeight}
              min={0.05}
              max={1}
              step={0.05}
              accentColor={willCapture ? '#FF8266' : '#38D9F5'}
              markers={[
                { value: 0.12, label: 'Близко', color: '#FF9B73' },
                { value: 0.92, label: 'Далеко', color: '#7CEBFF' },
              ]}
              onChange={(beamHeight) => patchLabState({ beamHeight })}
            />
          </div>

          <CockpitButton
            variant={state.massive ? 'branch' : 'secondary'}
            branchColor="#A78BFA"
            size="md"
            icon={<Zap size={20} />}
            onClick={() => {
              const next = !state.massive;
              patchLabState({ massive: next });
              api.playSfx('ui_toggle');
              if (next) {
                api.awardStamp('black-hole_b2', { delayMs: 800 });
                api.unlockFactCard('black-hole_f2');
                const l = getOrbiLine('black_hole_massive');
                api.sayOrbi(l.text, l.mood, l.id);
              }
            }}
            className="min-h-[54px] w-full"
          >
            {state.massive ? 'Масса: гигантская' : 'Масса: обычная'}
          </CockpitButton>

          <CockpitButton
            variant="primary"
            size="lg"
            icon={<Sparkles size={21} />}
            onClick={handleFire}
            className="min-h-[60px] w-full"
          >
            Пустить луч
          </CockpitButton>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="black-hole"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('black_hole_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
