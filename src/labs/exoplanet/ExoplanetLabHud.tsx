import { useEffect, useRef } from 'react';
import { Orbit, Radar } from 'lucide-react';
import { EXOPLANET_SPEC } from '@/data/celestial/exoplanet';
import { getOrbiLine } from '@/data/orbiScripts';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, MissionBanner } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { readExoplanetState, type ExoSurface } from './types';

const SURFACE_OPTIONS: { id: ExoSurface; label: string; color: string }[] = [
  { id: 'ocean', label: 'Океан', color: '#2998FF' },
  { id: 'green', label: 'Зелень', color: '#38C988' },
  { id: 'ice', label: 'Лёд', color: '#9BE9FF' },
  { id: 'lava', label: 'Лава', color: '#FF7A38' },
];

const MOON_OPTIONS: (0 | 1 | 3)[] = [0, 1, 3];

export default function ExoplanetLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readExoplanetState(labState);
  const arrivedRef = useRef(false);

  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const l = getOrbiLine('exoplanet_arrive');
    api.sayOrbi(l.text, l.mood, l.id);
  }, [api]);

  const handleScan = () => {
    api.playSfx('radar_ping');
    patchLabState({ scanNonce: state.scanNonce + 1, scanned: true });
    api.awardStamp('exoplanet_core', { delayMs: 800 });
    api.unlockFactCard('exoplanet_f1');
    if (state.surface === 'ocean' || state.surface === 'green') {
      api.awardStamp('exoplanet_b2', { delayMs: 1200 });
      api.unlockFactCard('exoplanet_f3');
      const l = getOrbiLine('exoplanet_scan_life');
      api.sayOrbi(l.text, l.mood, l.id);
    } else if (state.surface === 'ice') {
      const l = getOrbiLine('exoplanet_scan_cold');
      api.sayOrbi(l.text, l.mood, l.id);
    } else {
      const l = getOrbiLine('exoplanet_scan_lava');
      api.sayOrbi(l.text, l.mood, l.id);
    }
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar mode="lab" title="Экзопланета" backLabel="Дальний космос" onBack={onExitToMap} showGear={false} />
          <LabProgressBadge body={EXOPLANET_SPEC} />
        </div>
        <div className="flex items-center justify-end">
          <WorldModeDock body={EXOPLANET_SPEC} activeMode="lab" compact />
        </div>
        <MissionBanner
          done={state.scanned}
          text={state.scanned ? 'Твой мир проверен сканером!' : 'Собери планету и включи сканер'}
        />
      </div>

      <div className="pointer-events-none flex flex-1 items-center justify-end">
        <GlassPanel variant="glass" rounded="lg" padding="sm" className="pointer-events-auto flex w-[280px] flex-col gap-3">
          {/* Surface selector */}
          <div className="cockpit-tile rounded-[18px] p-2">
            <div className="mb-1.5 px-1 text-[12px] font-bold text-[#A8BBE0]">Поверхность</div>
            <div className="grid grid-cols-2 gap-1.5">
              {SURFACE_OPTIONS.map((opt) => {
                const active = state.surface === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      api.playSfx('ui_toggle');
                      patchLabState({ surface: opt.id });
                    }}
                    className={`min-h-[46px] cursor-pointer rounded-[12px] border text-[13px] font-bold transition-all ${
                      active
                        ? 'text-[#0B1524] shadow'
                        : 'border-white/15 bg-[#141E36]/85 text-[#E6ECF5]'
                    }`}
                    style={active ? { backgroundColor: opt.color, borderColor: '#FFFFFFAA' } : undefined}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rings toggle */}
          <CockpitButton
            variant={state.ringsOn ? 'branch' : 'secondary'}
            branchColor="#5EF0DF"
            size="md"
            icon={<Orbit size={20} />}
            onClick={() => {
              const next = !state.ringsOn;
              api.playSfx('ui_toggle');
              patchLabState({ ringsOn: next });
              if (next && state.moonsCount > 0) {
                api.awardStamp('exoplanet_b1', { delayMs: 800 });
              }
            }}
            className="min-h-[52px] w-full"
          >
            {state.ringsOn ? 'Кольца: есть' : 'Кольца: нет'}
          </CockpitButton>

          {/* Moons selector */}
          <div className="cockpit-tile rounded-[18px] p-2">
            <div className="mb-1.5 px-1 text-[12px] font-bold text-[#A8BBE0]">Спутники (луны)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {MOON_OPTIONS.map((cnt) => {
                const active = state.moonsCount === cnt;
                return (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => {
                      api.playSfx('ui_tap');
                      patchLabState({ moonsCount: cnt });
                      if (cnt > 0) {
                        if (state.ringsOn) api.awardStamp('exoplanet_b1', { delayMs: 800 });
                        const l = getOrbiLine('exoplanet_moons');
                        api.sayOrbi(l.text, l.mood, l.id);
                      }
                    }}
                    className={`min-h-[46px] cursor-pointer rounded-[12px] border text-[15px] font-bold ${
                      active
                        ? 'border-[#FFE0A3]/80 bg-[#F5A623] text-[#131926]'
                        : 'border-white/15 bg-[#141E36]/85 text-[#E6ECF5]'
                    }`}
                  >
                    {cnt}
                  </button>
                );
              })}
            </div>
          </div>

          <CockpitButton
            variant="primary"
            size="lg"
            icon={<Radar size={21} />}
            onClick={handleScan}
            className="min-h-[58px] w-full"
          >
            Сканер жизни
          </CockpitButton>
        </GlassPanel>
      </div>

      <OrbiWidget
        bodyId="exoplanet"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const l = getOrbiLine('exoplanet_hint');
          api.sayOrbi(l.text, l.mood, l.id);
        }}
      />
    </div>
  );
}
