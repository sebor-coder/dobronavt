import { useEffect, useRef } from 'react';
import { ArrowUp, Snowflake, Sun } from 'lucide-react';
import { MERCURY_SPEC } from '@/data/celestial/mercury';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readMercuryState } from './types';

export default function MercuryLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readMercuryState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const line = getOrbiLine('mercury_arrive');
    api.sayOrbi(line.text, line.mood, line.id);
  }, [api]);

  const tempC = Math.round(430 - state.dayNight * 610);
  const isHot = tempC > 180;
  const isCold = tempC < -40;
  const tempColor = isHot ? '#FF8247' : isCold ? '#7CEBFF' : '#FFD166';
  const missionDone = state.visitedDay && state.visitedNight;

  const handleSliderChange = (val: number) => {
    const patch: Record<string, unknown> = { dayNight: val };
    if (val <= 0.22 && !state.visitedDay) {
      patch.visitedDay = true;
      api.playSfx('zone_hot');
      const l = getOrbiLine('mercury_day');
      api.sayOrbi(l.text, l.mood, l.id);
      if (state.visitedNight) api.awardStamp('mercury_core', { delayMs: 800 });
    } else if (val >= 0.78 && !state.visitedNight) {
      patch.visitedNight = true;
      api.playSfx('zone_cold');
      const l = getOrbiLine('mercury_night');
      api.sayOrbi(l.text, l.mood, l.id);
      if (state.visitedDay) api.awardStamp('mercury_core', { delayMs: 800 });
    }
    patchLabState(patch);
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Меркурий" backLabel="В космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={MERCURY_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={MERCURY_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={missionDone}
          text={missionDone ? 'День и ночь проверены!' : 'Сравни день и ночь'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[274px] flex-col gap-3">
          {/* Live big thermometer badge */}
          <div className="cockpit-tile flex flex-col items-center rounded-[18px] py-3">
            <span className="text-[28px]">{isHot ? '🔥' : isCold ? '❄️' : '🌤️'}</span>
            <span className="tabular-nums font-display text-[32px] font-bold leading-tight" style={{ color: tempColor }}>
              {tempC > 0 ? `+${tempC}` : tempC} °C
            </span>
          </div>

          <div className="cockpit-tile rounded-[18px] px-3 pt-2 pb-4">
            <TactileSlider
              label="☀️ День · 🌑 Ночь"
              valueLabel=""
              value={state.dayNight}
              min={0}
              max={1}
              step={0.02}
              accentColor={tempColor}
              trackGradient="linear-gradient(90deg, #FF7A2F 0%, #FFD166 45%, #3B7BE8 100%)"
              markers={[
                { value: 0.08, label: '☀️', color: '#FFD166' },
                { value: 0.92, label: '🌑', color: '#7CEBFF' },
              ]}
              onChange={handleSliderChange}
            />
          </div>

          <CockpitButton
            variant={state.iceRevealed ? 'branch' : 'primary'}
            branchColor="#38D9F5"
            size="md"
            icon={<Snowflake size={20} />}
            onClick={() => {
              const next = !state.iceRevealed;
              patchLabState({ iceRevealed: next });
              if (next) {
                api.playSfx('layer_ping');
                api.awardStamp('mercury_b1', { delayMs: 800 });
                api.unlockFactCard('mercury_f2');
                const l = getOrbiLine('mercury_ice');
                api.sayOrbi(l.text, l.mood, l.id);
              }
            }}
            className="min-h-[56px] w-full"
          >
            {state.iceRevealed ? 'Лёд найден!' : 'Полюс со льдом'}
          </CockpitButton>

          <CockpitButton
            variant="secondary"
            size="md"
            icon={<ArrowUp size={20} />}
            onClick={() => {
              api.playSfx('ui_tap');
              api.awardStamp('mercury_b2', { delayMs: 800 });
              api.unlockFactCard('mercury_f1');
              patchLabState({ jumpNonce: state.jumpNonce + 1 });
              const l = getOrbiLine('mercury_jump');
              api.sayOrbi(l.text, l.mood, l.id);
            }}
            className="min-h-[56px] w-full"
          >
            <Sun size={0} className="hidden" />
            Прыжок
          </CockpitButton>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="mercury"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const line = getOrbiLine('mercury_hint');
          api.sayOrbi(line.text, line.mood, line.id);
        }}
      />
    </div>
  );
}
