import { useEffect, useRef } from 'react';
import { FastForward, Rocket, RotateCcw, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { EARTH_ISS_SPEC } from '@/data/celestial/earth-iss';
import { getOrbiLine } from '@/data/orbiScripts';
import type { RocketEngineId, RocketPayloadId, RocketTankId } from '@/engine/sim/orbitSim';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabHudProps } from '@/types/lab';
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { buildRocketConfigKey, readEarthIssState } from './types';

interface RocketPreset {
  id: 'light' | 'iss' | 'super';
  label: string;
  desc: string;
  payload: RocketPayloadId;
  tank: RocketTankId;
  engine: RocketEngineId;
}

const ROCKET_PRESETS: readonly RocketPreset[] = [
  { id: 'light', label: 'Лёгкая', desc: 'Для пробы', payload: 'probe', tank: 'small', engine: 'light' },
  { id: 'iss', label: 'К МКС', desc: 'В самый раз', payload: 'probe', tank: 'medium', engine: 'orbital' },
  { id: 'super', label: 'Супер', desc: 'Очень мощная', payload: 'satellite', tank: 'large', engine: 'booster' },
];

export default function EarthIssLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readEarthIssState(labState);
  const earnedStampIds = useAppStore((s) => s.logbook['earth-iss']?.earnedStampIds ?? []);
  const hasReachedOrbit = earnedStampIds.includes('earth-iss_core');
  const handledNonceRef = useRef<number>(state.launchNonce);
  const arrivedRef = useRef(false);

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

    if (updatedConfigs.length >= 3 && state.lastOutcome !== 'heavy_pad') {
      api.awardStamp('earth-iss_b1', { delayMs: 1200 });
    }

    const flags = state.lastWhatIfFlags;
    if (state.lastOutcome === 'orbit') {
      api.playSfx('orbit_dock');
      api.awardStamp('earth-iss_core', { delayMs: 1200 });
      api.unlockFactCard('earth-iss_f1');
      api.unlockFactCard('earth-iss_f2');
      api.updateRecord('maxAltitudeKm', state.lastMaxAltKm, 'max');
      api.addDailyDiscovery('Земля и МКС: выход на орбиту!', 'orbit');
      const line = getOrbiLine('earth_wow_orbit');
      api.sayOrbi(line.text, line.mood, line.id);
    } else if (state.lastOutcome === 'escape' || flags.includes('escape_velocity')) {
      api.playSfx('rocket_escape');
      useAppStore.getState().recordWhatIf('earth-iss', 'escape_velocity');
      api.awardStamp('earth-iss_b2', { delayMs: 1000 });
      api.unlockFactCard('earth-iss_f3');
      api.updateRecord('maxSpeedKms', state.lastSpeedKms, 'max');
      api.addDailyDiscovery('Земля и МКС: курс к другим планетам!', 'zap');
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

  const activePresetId =
    state.engine === 'booster'
      ? 'super'
      : state.engine === 'light'
        ? 'light'
        : 'iss';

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

  const handleSelectPreset = (preset: RocketPreset) => {
    api.playSfx('rocket_snap');
    patchLabState({
      payload: preset.payload,
      tank: preset.tank,
      engine: preset.engine,
      ...(state.phase === 'finished' ? { phase: 'build', lastOutcome: null } : {}),
    });
  };

  const outcomeInfo =
    state.lastOutcome === 'orbit'
      ? {
          title: 'Ура! Ракета рядом с МКС!',
          hint: 'Попробуй выбрать «Супер» и умчаться дальше!',
          color: '#2EE6A6',
        }
      : state.lastOutcome === 'escape'
        ? {
            title: 'Ракета умчалась к другим планетам!',
            hint: 'Чтобы остаться у МКС — убавь «Мощность»!',
            color: '#38D9F5',
          }
        : state.lastOutcome === 'heavy_pad'
          ? {
              title: 'Ракета тяжеловата для старта',
              hint: 'Выбери «К МКС» или добавь «Мощность»!',
              color: '#FFD166',
            }
          : state.lastWhatIfFlags.includes('vertical_90')
            ? {
                title: 'Взлетела высоко, но упала обратно',
                hint: 'Наклони ползунок «Наклон вбок» влево ←',
                color: '#FFD166',
              }
            : {
                title: 'Мягкий спуск на парашюте',
                hint: 'Подвинь «Наклон» левее или добавь «Мощность»!',
                color: '#FFD166',
              };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar + Discovery Stars + clear 1-line MissionBanner */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar
            mode="lab"
            title="Запуск ракеты"
            backLabel="В космос"
            onBack={onExitToMap}
            showGear={false}
          />
          <LabProgressBadge body={EARTH_ISS_SPEC} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#38D9F5]/45 bg-[#0F1E3A]/85 px-3.5 py-1.5 text-[12px] font-bold text-[#B8F0FF]">
            <ShieldCheck size={15} className="text-[#2EE6A6]" />
            <span>Беспилотная ракета</span>
          </div>

          <WorldModeDock body={EARTH_ISS_SPEC} activeMode="lab" compact />
        </div>

        {state.phase === 'build' && (
          <MissionBanner
            done={hasReachedOrbit}
            text={
              hasReachedOrbit
                ? 'Ура! Ракета на орбите МКС! Попробуй разогнаться к другим планетам!'
                : 'Задание: Выведи ракету на зелёное кольцо к станции МКС!'
            }
          />
        )}
      </div>

      {/* Main flex body below header — zero fixed overlaps on 1024×768 */}
      <div className="pointer-events-none mt-2 flex min-h-0 flex-1 items-stretch justify-between gap-3">
        {/* Left play area: countdown / outcome chips stay strictly below MissionBanner */}
        <div className="flex min-w-0 flex-1 flex-col items-center justify-start pt-1">
          {state.phase === 'countdown' && (
            <motion.div
              key={`cd-${state.countdownVal}`}
              initial={{ scale: 0.85, opacity: 0.6 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.22 }}
              className="pointer-events-none rounded-[24px] border border-[#FFD166]/70 bg-[#141E36]/92 px-7 py-3 text-center shadow-[0_8px_28px_rgba(245,166,35,0.3)]"
            >
              <div className="text-[12px] font-bold uppercase tracking-[0.09em] text-[#B8C6E0]">
                СТАРТ ЧЕРЕЗ
              </div>
              <div className="tabular-nums font-display text-[44px] font-bold leading-none text-[#FFD166]">
                {state.countdownVal > 0 ? state.countdownVal : 'ПУСК!'}
              </div>
            </motion.div>
          )}
        </div>

        {/* Right simple 3-step launch dock (scroll-region keeps «ПУСК!» always reachable on 1024×768) */}
        <GlassPanel
          variant="glass"
          rounded="lg"
          padding="sm"
          className="pointer-events-auto flex min-h-0 w-[290px] shrink-0 flex-col justify-between gap-2.5"
        >
          <div className="scroll-region flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
            {/* Step 1: 3 big visual rocket presets */}
            <div className="cockpit-tile shrink-0 rounded-[18px] p-2.5">
              <div className="mb-2 px-1 text-[13px] font-extrabold uppercase tracking-[0.04em] text-[#9FB2D4]">
                Шаг 1 · Выбери ракету
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {ROCKET_PRESETS.map((preset) => {
                  const active = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={controlsLocked}
                      onClick={() => handleSelectPreset(preset)}
                      className={`flex min-h-[64px] cursor-pointer flex-col items-center justify-center rounded-[14px] border px-1 py-2 text-center transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${
                        active
                          ? 'border-[#FFE0A3]/80 bg-[#F5A623] text-[#131926] shadow-[0_3px_14px_rgba(245,166,35,0.4)]'
                          : 'border-[#B8C6E0]/20 bg-[#141E36]/80 text-[#F4F7FC] hover:bg-[#223359]'
                      }`}
                    >
                      <span className="font-display text-[13px] leading-tight font-bold">
                        {preset.label}
                      </span>
                      <span
                        className={`mt-0.5 text-[12px] leading-tight font-semibold ${
                          active ? 'text-[#2B1F08]' : 'text-[#9FB2D4]'
                        }`}
                      >
                        {preset.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Мощность */}
            <div className="cockpit-tile shrink-0 rounded-[18px] px-3 pt-2 pb-4">
              <TactileSlider
                label="Шаг 2 · Мощность"
                valueLabel={`${state.thrustPct}%`}
                value={state.thrustPct}
                min={40}
                max={120}
                step={5}
                accentColor="#F5A623"
                disabled={controlsLocked}
                markers={[
                  { value: 45, label: 'Слабо', color: '#B8C6E0' },
                  { value: 115, label: 'Сильно', color: '#FFD166' },
                ]}
                onChange={(thrustPct) =>
                  patchLabState({
                    thrustPct,
                    ...(state.phase === 'finished' ? { phase: 'build', lastOutcome: null } : {}),
                  })
                }
              />
            </div>

            {/* Step 3: Наклон вбок */}
            <div className="cockpit-tile shrink-0 rounded-[18px] px-3 pt-2 pb-4">
              <TactileSlider
                label="Шаг 3 · Наклон вбок"
                valueLabel={`${state.angleDeg}°`}
                value={state.angleDeg}
                min={35}
                max={90}
                step={1}
                accentColor="#38D9F5"
                disabled={controlsLocked}
                markers={[
                  { value: 40, label: '← Вбок', color: '#38D9F5' },
                  { value: 86, label: 'Вверх ↑', color: '#B8C6E0' },
                ]}
                onChange={(angleDeg) =>
                  patchLabState({
                    angleDeg,
                    ...(state.phase === 'finished' ? { phase: 'build', lastOutcome: null } : {}),
                  })
                }
              />
            </div>
          </div>

          {/* Outcome card tucked cleanly above the CTA (ZERO overlap with 3D orbit or RewardToast!) */}
          <div className="flex shrink-0 flex-col gap-2">
            {state.phase === 'finished' && state.lastOutcome && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="cockpit-tile rounded-[16px] border px-3 py-2 text-center"
                style={{ borderColor: `${outcomeInfo.color}99` }}
              >
                <div
                  className="font-display text-[15px] font-bold leading-tight"
                  style={{ color: outcomeInfo.color }}
                >
                  {outcomeInfo.title}
                </div>
                <div className="mt-0.5 text-[12px] font-semibold leading-snug text-[#F4F7FC]">
                  {outcomeInfo.hint}
                </div>
              </motion.div>
            )}

            {state.phase === 'flying' && (
              <CockpitButton
                variant={state.speedMultiplier === 2 ? 'primary' : 'secondary'}
                size="sm"
                active={state.speedMultiplier === 2}
                icon={<FastForward size={18} strokeWidth={2.4} />}
                onClick={() =>
                  patchLabState({ speedMultiplier: state.speedMultiplier === 2 ? 1 : 2 })
                }
                className="min-h-[48px] w-full text-[15px]"
              >
                {state.speedMultiplier === 2 ? 'Скорость: 2× (быстро)' : 'Скорость: 1× (обычно)'}
              </CockpitButton>
            )}

            <CockpitButton
              variant={state.phase === 'finished' ? 'secondary' : 'primary'}
              size="lg"
              disabled={controlsLocked}
              onClick={handleLaunch}
              sfxId={null}
              icon={
                state.phase === 'finished' ? (
                  <RotateCcw size={22} strokeWidth={2.4} />
                ) : (
                  <Rocket size={24} strokeWidth={2.4} />
                )
              }
              className="min-h-[60px] w-full text-[20px]"
            >
              {state.phase === 'countdown'
                ? `${state.countdownVal}...`
                : state.phase === 'flying'
                  ? 'Ракета летит!'
                  : state.phase === 'finished'
                    ? 'Ещё раз'
                    : 'ПУСК!'}
            </CockpitButton>
          </div>
        </GlassPanel>
      </div>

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
