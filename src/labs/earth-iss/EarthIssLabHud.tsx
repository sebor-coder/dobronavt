import { useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Rocket, ShieldCheck, Star } from 'lucide-react';
import { motion } from 'framer-motion';
import { EARTH_ISS_SPEC } from '@/data/celestial/earth-iss';
import { getOrbiLine } from '@/data/orbiScripts';
import { simulateOrbitLaunch } from '@/engine/sim/orbitSim';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabHudProps } from '@/types/lab';
import { CockpitButton, GlassPanel, TactileSlider } from '@/ui/components';
import { TopBar } from '@/ui/hud/TopBar';
import { WorldModeDock } from '@/ui/hud/WorldModeDock';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import {
  buildRocketConfigKey,
  ENGINE_OPTIONS,
  PAYLOAD_OPTIONS,
  readEarthIssState,
  TANK_OPTIONS,
  type SelectorOption,
} from './types';

function cycleOption<T extends string>(
  options: readonly SelectorOption<T>[],
  current: T,
  dir: -1 | 1
): T {
  const idx = options.findIndex((o) => o.id === current);
  const safeIdx = idx === -1 ? 0 : idx;
  const nextIdx = (safeIdx + dir + options.length) % options.length;
  return options[nextIdx].id;
}

function SelectorRow<T extends string>({
  label,
  options,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  options: readonly SelectorOption<T>[];
  value: T;
  disabled: boolean;
  onSelect: (next: T) => void;
}) {
  const activeOption = options.find((o) => o.id === value) ?? options[0];
  return (
    <div className="cockpit-tile flex items-center justify-between gap-1.5 rounded-[14px] px-2 py-1.5">
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label}: предыдущий`}
        onClick={() => onSelect(cycleOption(options, value, -1))}
        className="flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-[11px] bg-[#141E36]/80 text-[#38D9F5] transition-colors hover:bg-[#223359] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ChevronLeft size={20} strokeWidth={2.6} />
      </button>
      <div className="min-w-0 flex-1 text-center leading-tight">
        <div className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#8FA2C4]">
          {label}
        </div>
        <div className="font-display truncate text-[14px] font-bold text-[#F4F7FC]">
          {activeOption.label}
        </div>
      </div>
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label}: следующий`}
        onClick={() => onSelect(cycleOption(options, value, 1))}
        className="flex h-[42px] w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-[11px] bg-[#141E36]/80 text-[#38D9F5] transition-colors hover:bg-[#223359] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ChevronRight size={20} strokeWidth={2.6} />
      </button>
    </div>
  );
}

export default function EarthIssLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readEarthIssState(labState);
  const earnedStampIds = useAppStore((s) => s.logbook['earth-iss']?.earnedStampIds ?? []);
  const handledNonceRef = useRef<number>(-1);
  const arrivedRef = useRef(false);

  const previewSim = useMemo(
    () =>
      simulateOrbitLaunch({
        payload: state.payload,
        tank: state.tank,
        engine: state.engine,
        thrustPct: state.thrustPct,
        angleDeg: state.angleDeg,
      }),
    [state.payload, state.tank, state.engine, state.thrustPct, state.angleDeg]
  );

  // Welcome line on initial lab mount
  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const line = getOrbiLine('earth_arrive');
    api.sayOrbi(line.text, line.mood, line.id);
  }, [api]);

  // Keep Solar Recharge paused during countdown/flight
  useEffect(() => {
    api.setActivityBusy(state.phase === 'countdown' || state.phase === 'flying');
    return () => api.setActivityBusy(false);
  }, [state.phase, api]);

  // Process launch outcome, Radar tracking, and Rewards strictly ONCE per launch
  useEffect(() => {
    if (state.phase !== 'finished' || !state.lastOutcome) return;
    if (handledNonceRef.current === state.launchNonce) return;
    handledNonceRef.current = state.launchNonce;

    const configKey = buildRocketConfigKey(state);
    const updatedConfigs = state.launchedConfigKeys.includes(configKey)
      ? state.launchedConfigKeys
      : [...state.launchedConfigKeys, configKey];

    if (updatedConfigs.length !== state.launchedConfigKeys.length) {
      patchLabState({ launchedConfigKeys: updatedConfigs });
    }

    api.trackRadar({
      type: 'lab_experiment_run',
      secondaryBranch: 'physics',
      dedupeKey: configKey,
    });

    if (updatedConfigs.length >= 2) {
      api.awardStamp('earth-iss_b1');
    }

    const flags = state.lastWhatIfFlags;
    if (state.lastOutcome === 'orbit') {
      api.playSfx('orbit_dock');
      api.awardStamp('earth-iss_core');
      api.unlockFactCard('earth-iss_f1');
      api.unlockFactCard('earth-iss_f2');
      api.updateRecord('maxAltitudeKm', state.lastMaxAltKm, 'max');
      api.addDailyDiscovery('Земля и МКС: выход на орбиту!', 'orbit');
      const line = getOrbiLine('earth_wow_orbit');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (state.lastOutcome === 'escape' || flags.includes('escape_velocity')) {
      api.playSfx('rocket_escape');
      useAppStore.getState().recordWhatIf('earth-iss', 'escape_velocity');
      api.awardStamp('earth-iss_b2');
      api.unlockFactCard('earth-iss_f3');
      api.updateRecord('maxSpeedKms', state.lastSpeedKms, 'max');
      api.addDailyDiscovery('Земля и МКС: вторая космическая!', 'zap');
      const line = getOrbiLine('earth_wow_escape');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (state.lastOutcome === 'heavy_pad' || flags.includes('heavy_weak')) {
      api.playSfx('ocean_splash');
      useAppStore.getState().recordWhatIf('earth-iss', 'heavy_weak');
      const line = getOrbiLine('earth_fail_heavy');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (flags.includes('vertical_90')) {
      api.playSfx('ocean_splash');
      useAppStore.getState().recordWhatIf('earth-iss', 'vertical_90');
      const line = getOrbiLine('earth_fail_vertical');
      api.sayOrbi(line.text, line.mood, line.id);
    } else {
      api.playSfx('ocean_splash');
      const line = getOrbiLine('earth_fail_arc');
      api.sayOrbi(line.text, line.mood, line.id);
    }
  }, [state, api, patchLabState]);

  const controlsLocked = state.phase === 'countdown' || state.phase === 'flying';

  const massBarPct = Math.min(100, Math.round((previewSim.massRatio / 4.2) * 100));
  const fuelBarPct = Math.min(100, Math.round(previewSim.fuelRatio * 100));
  const massColor =
    previewSim.outcome === 'heavy_pad'
      ? '#FF8266'
      : previewSim.outcome === 'orbit'
        ? '#2EE6A6'
        : '#38D9F5';

  const handleLaunch = () => {
    if (controlsLocked) return;
    if (state.phase === 'finished') {
      api.playSfx('ui_tap');
      patchLabState({
        phase: 'build',
        lastOutcome: null,
        lastWhatIfFlags: [],
      });
      return;
    }
    patchLabState({
      phase: 'countdown',
      countdownVal: 3,
      launchNonce: state.launchNonce + 1,
      lastOutcome: null,
      lastWhatIfFlags: [],
    });
  };

  const handlePartChange = (partial: Record<string, unknown>) => {
    api.playSfx('rocket_snap');
    patchLabState({
      ...partial,
      ...(state.phase === 'finished' ? { phase: 'build', lastOutcome: null } : {}),
    });
  };

  const outcomeTitle =
    state.lastOutcome === 'orbit'
      ? 'Орбита МКС достигнута!'
      : state.lastOutcome === 'escape'
        ? 'Курс к другим планетам!'
        : state.lastOutcome === 'heavy_pad'
          ? 'Ракета тяжеловата для старта'
          : 'Мягкое приводнение на парашюте';

  const outcomeColor =
    state.lastOutcome === 'orbit'
      ? '#2EE6A6'
      : state.lastOutcome === 'escape'
        ? '#38D9F5'
        : '#FFD166';

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar + Discovery Stars */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar
            mode="lab"
            title="Запуск на орбиту"
            backLabel="В космос"
            onBack={onExitToMap}
            showGear={false}
          />
          <div
            className="pointer-events-auto cockpit-tile flex h-[56px] shrink-0 items-center gap-1.5 rounded-[20px] px-3.5"
            aria-label="Звёзды открытий Земли и МКС"
          >
            {EARTH_ISS_SPEC.stamps.map((stamp) => {
              const earned = earnedStampIds.includes(stamp.id);
              return (
                <Star
                  key={stamp.id}
                  size={20}
                  className={earned ? 'text-[#FFD166]' : 'text-[#8FA2C4]/45'}
                  fill={earned ? '#FFD166' : 'none'}
                />
              );
            })}
          </div>
        </div>

        {/* Row 2: Safety frame badge + unified compact WorldModeDock */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#38D9F5]/55 bg-[#0F1E3A]/88 px-3.5 py-1.5 text-[12px] font-extrabold uppercase tracking-[0.07em] text-[#A8F0FF] shadow-md">
              <ShieldCheck size={16} className="text-[#2EE6A6]" />
              <span>БЕСПИЛОТНЫЙ ТЕСТ</span>
            </div>

            <div className="hidden items-center gap-1.5 rounded-full border border-[#2EE6A6]/35 bg-[#0F1E3A]/75 px-3 py-1 text-[11px] font-bold text-[#B8C6E0] sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-[#2EE6A6]" />
              <span>Притяжение Земли</span>
            </div>
          </div>

          <WorldModeDock body={EARTH_ISS_SPEC} activeMode="lab" compact />
        </div>
      </div>

      {/* Gentle non-flashing countdown indicator */}
      {state.phase === 'countdown' && (
        <motion.div
          key={`cd-${state.countdownVal}`}
          initial={{ scale: 0.85, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.22 }}
          className="pointer-events-none fixed top-24 left-[36%] z-30 -translate-x-1/2 rounded-[24px] border border-[#FFD166]/70 bg-[#141E36]/92 px-7 py-3 text-center shadow-[0_8px_28px_rgba(245,166,35,0.3)]"
        >
          <div className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#B8C6E0]">
            СТАРТ ЧЕРЕЗ
          </div>
          <div className="tabular-nums font-display text-[44px] font-bold leading-none text-[#FFD166]">
            {state.countdownVal > 0 ? state.countdownVal : 'ПУСК!'}
          </div>
        </motion.div>
      )}

      {/* Post-launch compact outcome chip */}
      {state.phase === 'finished' && state.lastOutcome && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="pointer-events-auto cockpit-tile fixed top-24 left-[34%] z-30 -translate-x-1/2 rounded-[20px] border px-4 py-2.5 text-center shadow-lg"
          style={{ borderColor: `${outcomeColor}88` }}
        >
          <div className="font-display text-[16px] font-bold" style={{ color: outcomeColor }}>
            {outcomeTitle}
          </div>
          <div className="tabular-nums mt-0.5 flex items-center justify-center gap-3 text-[12px] font-bold text-[#F4F7FC]">
            <span>Высота: ≈ {state.lastMaxAltKm} км</span>
            <span>·</span>
            <span>Скорость: {state.lastSpeedKms.toFixed(1)} км/с</span>
          </div>
        </motion.div>
      )}

      {/* Right compact glass engineering dock (272px, palm-rest safe) */}
      <GlassPanel
        variant="glass"
        rounded="lg"
        padding="sm"
        className="pointer-events-auto fixed top-[142px] right-6 bottom-[28px] flex w-[272px] flex-col justify-between gap-2 overflow-hidden"
      >
        <div className="scroll-region flex min-h-0 flex-1 flex-col gap-1.5 pr-0.5">
          {/* 3 unmanned rocket part selectors */}
          <SelectorRow
            label="Верх"
            options={PAYLOAD_OPTIONS}
            value={state.payload}
            disabled={controlsLocked}
            onSelect={(payload) => handlePartChange({ payload })}
          />
          <SelectorRow
            label="Бак"
            options={TANK_OPTIONS}
            value={state.tank}
            disabled={controlsLocked}
            onSelect={(tank) => handlePartChange({ tank })}
          />
          <SelectorRow
            label="Двигатель"
            options={ENGINE_OPTIONS}
            value={state.engine}
            disabled={controlsLocked}
            onSelect={(engine) => handlePartChange({ engine })}
          />

          {/* Linked PhET Mass & Fuel bars */}
          <div className="cockpit-tile mt-0.5 flex flex-col gap-2 rounded-[14px] px-3 py-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px] font-bold">
                <span className="text-[#B8C6E0]">Масса и тяга</span>
                <span className="tabular-nums" style={{ color: massColor }}>
                  {previewSim.massRatio.toFixed(1)}×
                </span>
              </div>
              <div className="h-[8px] w-full overflow-hidden rounded-full bg-[#0F172B]">
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{ width: `${massBarPct}%`, backgroundColor: massColor }}
                />
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px] font-bold">
                <span className="text-[#B8C6E0]">Топливо</span>
                <span className="tabular-nums text-[#38D9F5]">{fuelBarPct}%</span>
              </div>
              <div className="h-[8px] w-full overflow-hidden rounded-full bg-[#0F172B]">
                <div
                  className="h-full rounded-full bg-[#38D9F5] transition-all duration-200"
                  style={{ width: `${fuelBarPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Sliders: Thrust & Angle */}
          <div className="px-1 pt-0.5">
            <TactileSlider
              label="Тяга"
              valueLabel={`${state.thrustPct}%`}
              value={state.thrustPct}
              min={40}
              max={120}
              step={5}
              accentColor="#F5A623"
              disabled={controlsLocked}
              onChange={(thrustPct) =>
                patchLabState({
                  thrustPct,
                  ...(state.phase === 'finished' ? { phase: 'build', lastOutcome: null } : {}),
                })
              }
            />
            <TactileSlider
              label="Угол старта"
              valueLabel={`${state.angleDeg}°`}
              value={state.angleDeg}
              min={35}
              max={90}
              step={1}
              accentColor="#38D9F5"
              disabled={controlsLocked}
              onChange={(angleDeg) =>
                patchLabState({
                  angleDeg,
                  ...(state.phase === 'finished' ? { phase: 'build', lastOutcome: null } : {}),
                })
              }
            />
          </div>
        </div>

        {/* Bottom CTA row: 1x/2x toggle + big amber ПУСК! */}
        <div className="flex items-center gap-2 pt-1">
          <CockpitButton
            variant="secondary"
            size="md"
            active={state.speedMultiplier === 2}
            onClick={() =>
              patchLabState({ speedMultiplier: state.speedMultiplier === 1 ? 2 : 1 })
            }
            className="w-[68px] shrink-0 px-2 tabular-nums"
            aria-label="Скорость анимации"
          >
            {state.speedMultiplier}×
          </CockpitButton>
          <CockpitButton
            variant={state.phase === 'finished' ? 'secondary' : 'primary'}
            size="md"
            disabled={controlsLocked}
            onClick={handleLaunch}
            sfxId={null}
            icon={<Rocket size={20} />}
            className="flex-1"
          >
            {state.phase === 'countdown'
              ? `${state.countdownVal}...`
              : state.phase === 'flying'
                ? 'Полёт...'
                : state.phase === 'finished'
                  ? 'Пересобрать'
                  : 'ПУСК!'}
          </CockpitButton>
        </div>
      </GlassPanel>

      {/* Left-bottom Orbi companion */}
      <OrbiWidget
        bodyId="earth-iss"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const line = getOrbiLine('earth_hint');
          api.sayOrbi(line.text, line.mood, line.id);
          api.playSfx('ui_tap');
        }}
      />
    </div>
  );
}
