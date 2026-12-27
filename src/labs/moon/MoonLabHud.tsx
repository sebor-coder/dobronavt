import { useEffect, useMemo, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CircleDot,
  Feather,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { MOON_SPEC } from '@/data/celestial/moon';
import { getOrbiLine } from '@/data/orbiScripts';
import {
  computeDropTimes,
  computeJumpHeights,
  type CraterAngleDeg,
  type CraterSizeTier,
  type CraterSpeedTier,
} from '@/engine/sim/craterSim';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabHudProps } from '@/types/lab';
import { CockpitButton, GlassPanel } from '@/ui/components';
import { TopBar } from '@/ui/hud/TopBar';
import { WorldModeDock } from '@/ui/hud/WorldModeDock';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import {
  CRATER_SIZE_LABELS,
  CRATER_SPEED_LABELS,
  readMoonState,
} from './types';

function TierPills<T extends string | number>({
  label,
  options,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  disabled: boolean;
  onSelect: (next: T) => void;
}) {
  return (
    <div className="cockpit-tile rounded-[14px] p-2">
      <div className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.05em] text-[#8FA2C4]">
        {label}
      </div>
      <div className="flex gap-1.5">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(opt.value)}
              className={`flex min-h-[42px] flex-1 cursor-pointer items-center justify-center rounded-[11px] px-1.5 text-[12px] font-bold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${
                active
                  ? 'border border-[#A8FFE2]/70 bg-[#2EE6A6] text-[#0B1E1A] shadow-[0_3px_12px_rgba(46,230,166,0.35)]'
                  : 'bg-[#141E36]/80 text-[#B8C6E0] hover:bg-[#223359] hover:text-[#F4F7FC]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function MoonLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readMoonState(labState);
  const earnedStampIds = useAppStore((s) => s.logbook['moon']?.earnedStampIds ?? []);
  const arrivedRef = useRef(false);
  const handledDropNonceRef = useRef<number>(0);
  const handledCraterNonceRef = useRef<number>(0);

  const dropTimes = useMemo(() => computeDropTimes(1.8), []);
  const jumpHeights = useMemo(() => computeJumpHeights(40), []);

  // Welcome line on initial mount
  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const line = getOrbiLine('moon_arrive');
    api.sayOrbi(line.text, line.mood, line.id);
  }, [api]);

  // Keep Solar Recharge paused during animated drop/jump/probe
  useEffect(() => {
    api.setActivityBusy(state.dropRunning || state.jumpRunning || state.probeRunning);
    return () => api.setActivityBusy(false);
  }, [state.dropRunning, state.jumpRunning, state.probeRunning, api]);

  // Award core stamp once BOTH modes have been experienced
  useEffect(() => {
    if (state.triedDropMode && state.triedCraterMode) {
      api.awardStamp('moon_core');
      api.addDailyDiscovery('Луна: вакуум и кратеры!', 'moon');
    }
  }, [state.triedDropMode, state.triedCraterMode, api]);

  // Process Drop completion strictly ONCE per dropNonce
  useEffect(() => {
    if (!state.dropDone || state.dropNonce === 0) return;
    if (handledDropNonceRef.current === state.dropNonce) return;
    handledDropNonceRef.current = state.dropNonce;

    if (state.dropGravity === 'earth') {
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'planets',
        dedupeKey: 'drop_earth',
      });
      const line = getOrbiLine('moon_feather_earth');
      api.sayOrbi(line.text, line.mood, line.id);
    } else {
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'planets',
        dedupeKey: 'drop_moon',
      });
      useAppStore.getState().recordWhatIf('moon', 'vacuum_equal');
      api.awardStamp('moon_b1');
      api.unlockFactCard('moon_f1');
      api.addDailyDiscovery('Луна: молоток и перо упали вместе!', 'feather');
      const line = getOrbiLine('moon_feather_moon');
      api.sayOrbi(line.text, line.mood, line.id);
    }
  }, [state.dropDone, state.dropNonce, state.dropGravity, api]);

  // Process Crater impact strictly ONCE per pendingOutcomeNonce
  useEffect(() => {
    if (state.pendingOutcomeNonce === 0) return;
    if (handledCraterNonceRef.current === state.pendingOutcomeNonce) return;
    handledCraterNonceRef.current = state.pendingOutcomeNonce;

    const key = `crater_s${state.craterSize}_v${state.craterSpeed}_a${state.craterAngle}`;
    api.trackRadar({
      type: 'lab_experiment_run',
      secondaryBranch: 'planets',
      dedupeKey: key,
    });

    if (state.lastDiameterKm !== null) {
      api.updateRecord('maxCraterKm', state.lastDiameterKm, 'max');
    }

    api.unlockFactCard('moon_f2');
    api.unlockFactCard('moon_f3');

    if (state.craterSize === 1 && state.craterSpeed === 3) {
      useAppStore.getState().recordWhatIf('moon', 'small_fast');
    }

    if (state.craterAngle === 35) {
      useAppStore.getState().recordWhatIf('moon', 'oblique_round');
      const line = getOrbiLine('moon_oblique_round');
      api.sayOrbi(line.text, line.mood, line.id);
    } else {
      const line = getOrbiLine('moon_crater_done');
      api.sayOrbi(line.text, line.mood, line.id);
    }

    if (state.craterCount >= 2) {
      api.awardStamp('moon_b2');
      api.addDailyDiscovery('Луна: симулятор древних кратеров!', 'circle-dot');
    }

    patchLabState({ handledOutcomeNonce: state.pendingOutcomeNonce });
  }, [
    state.pendingOutcomeNonce,
    state.craterSize,
    state.craterSpeed,
    state.craterAngle,
    state.lastDiameterKm,
    state.craterCount,
    api,
    patchLabState,
  ]);

  const busyDrop = state.dropRunning || state.jumpRunning;
  const busyCrater = state.probeRunning;

  const handleStartDrop = () => {
    if (busyDrop) return;
    api.playSfx('ui_tap');
    patchLabState({
      dropNonce: state.dropNonce + 1,
      dropRunning: true,
      dropDone: false,
    });
  };

  const handleJump = () => {
    if (busyDrop) return;
    api.trackRadar({
      type: 'lab_experiment_run',
      secondaryBranch: 'planets',
      dedupeKey: 'jump_compare',
    });
    api.unlockFactCard('moon_f1');
    patchLabState({
      jumpNonce: state.jumpNonce + 1,
      jumpRunning: true,
    });
  };

  const handleLaunchProbe = () => {
    if (busyCrater) return;
    api.playSfx('ui_tap');
    patchLabState({
      probeNonce: state.probeNonce + 1,
      probeRunning: true,
    });
  };

  const handleResetSurface = () => {
    if (busyCrater) return;
    api.playSfx('ui_tap');
    patchLabState({
      resetNonce: state.resetNonce + 1,
      craterCount: 0,
      lastCrater: null,
      lastDiameterKm: null,
      lastRoundnessPct: null,
    });
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top header + Discovery stars + Safety badge & mode switcher */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar
            mode="lab"
            title="Гравитация и кратеры"
            backLabel="В космос"
            onBack={onExitToMap}
            showGear={false}
          />
          <div
            className="pointer-events-auto cockpit-tile flex h-[56px] shrink-0 items-center gap-1.5 rounded-[20px] px-3.5"
            aria-label="Звёзды открытий Луны"
          >
            {MOON_SPEC.stamps.map((stamp) => {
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

        {/* Row 2: Safety Badge + Mode Switcher Pills + unified compact WorldModeDock */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#2EE6A6]/55 bg-[#0C2420]/90 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#9CFFE0] shadow-md">
              <ShieldCheck size={15} className="text-[#2EE6A6]" />
              <span>УЧЕБНАЯ МОДЕЛЬ ЛУНЫ</span>
            </div>

            <div className="pointer-events-auto cockpit-tile flex items-center gap-1 rounded-full p-1">
              <button
                type="button"
                onClick={() => {
                  api.playSfx('ui_toggle');
                  patchLabState({ mode: 'drop' });
                }}
                className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition-all ${
                  state.mode === 'drop'
                    ? 'bg-[#2EE6A6] text-[#0B1E1A] shadow-sm'
                    : 'text-[#B8C6E0] hover:text-[#F4F7FC]'
                }`}
              >
                <Feather size={15} />
                <span>Молоток и перо</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  api.playSfx('ui_toggle');
                  patchLabState({ mode: 'crater' });
                }}
                className={`flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition-all ${
                  state.mode === 'crater'
                    ? 'bg-[#2EE6A6] text-[#0B1E1A] shadow-sm'
                    : 'text-[#B8C6E0] hover:text-[#F4F7FC]'
                }`}
              >
                <CircleDot size={15} />
                <span>Кратеры</span>
              </button>
            </div>
          </div>

          <WorldModeDock body={MOON_SPEC} activeMode="lab" compact />
        </div>
      </div>

      {/* Right compact glass dock */}
      <GlassPanel
        variant="glass"
        rounded="lg"
        padding="sm"
        className="pointer-events-auto fixed top-[142px] right-6 bottom-[28px] flex w-[274px] flex-col justify-between gap-2 overflow-hidden"
      >
        {state.mode === 'drop' ? (
          <>
            <div className="scroll-region flex min-h-0 flex-1 flex-col gap-2">
              <TierPills
                label="Где роняем"
                value={state.dropGravity}
                disabled={busyDrop}
                options={[
                  { value: 'earth', label: 'Земля (воздух)' },
                  { value: 'moon', label: 'Луна (вакуум)' },
                ]}
                onSelect={(dropGravity) => {
                  api.playSfx('ui_toggle');
                  patchLabState({ dropGravity, dropDone: false });
                }}
              />

              {/* Linked physics numbers tile */}
              <div className="cockpit-tile rounded-[14px] px-3 py-2.5 text-[13px]">
                <div className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.05em] text-[#8FA2C4]">
                  Время падения (1.8 м)
                </div>
                {state.dropGravity === 'earth' ? (
                  <div className="flex flex-col gap-1 tabular-nums text-[#F4F7FC]">
                    <div className="flex justify-between">
                      <span className="text-[#B8C6E0]">Молоток:</span>
                      <span className="font-bold text-[#FF8266]">{dropTimes.earthHammerSec} с</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#B8C6E0]">Перо (воздух):</span>
                      <span className="font-bold text-[#38D9F5]">{dropTimes.earthFeatherSec} с</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1 tabular-nums text-[#F4F7FC]">
                    <div className="flex justify-between">
                      <span className="text-[#B8C6E0]">Молоток:</span>
                      <span className="font-bold text-[#2EE6A6]">{dropTimes.moonVacuumSec} с</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#B8C6E0]">Перо (вакуум):</span>
                      <span className="font-bold text-[#2EE6A6]">{dropTimes.moonVacuumSec} с</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="cockpit-tile rounded-[14px] px-3 py-2.5 text-[13px]">
                <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.05em] text-[#8FA2C4]">
                  Сравнение прыжка
                </div>
                <div className="tabular-nums flex items-center justify-between text-[#F4F7FC]">
                  <span className="text-[#38D9F5]">Земля: {jumpHeights.earthMeters.toFixed(1)} м</span>
                  <span className="font-bold text-[#FFD166]">
                    Луна: ≈ {jumpHeights.moonMeters.toFixed(1)} м
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#B8C6E0]">
                  Сила тяжести на Луне примерно в 6 раз слабее!
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <CockpitButton
                variant="primary"
                size="md"
                disabled={busyDrop}
                onClick={handleStartDrop}
                sfxId={null}
                icon={<ArrowDown size={19} />}
                className="w-full"
              >
                {state.dropRunning ? 'Падает...' : 'СБРОСИТЬ'}
              </CockpitButton>
              <CockpitButton
                variant="branch"
                branchColor="#2EE6A6"
                size="md"
                disabled={busyDrop}
                onClick={handleJump}
                sfxId={null}
                icon={<ArrowUp size={19} />}
                className="w-full"
              >
                {state.jumpRunning ? 'В полёте!' : 'ПРЫГНУТЬ!'}
              </CockpitButton>
            </div>
          </>
        ) : (
          <>
            <div className="scroll-region flex min-h-0 flex-1 flex-col gap-2">
              <div className="rounded-[12px] border border-[#38D9F5]/30 bg-[#0F1E3A]/75 px-3 py-1.5 text-center text-[11px] font-bold text-[#A8F0FF]">
                Тапни по поверхности, чтобы навести метку ◉
              </div>

              <TierPills<CraterSizeTier>
                label="Размер пробы"
                value={state.craterSize}
                disabled={busyCrater}
                options={[
                  { value: 1, label: CRATER_SIZE_LABELS[1] },
                  { value: 2, label: CRATER_SIZE_LABELS[2] },
                  { value: 3, label: CRATER_SIZE_LABELS[3] },
                ]}
                onSelect={(craterSize) => {
                  api.playSfx('ui_tap');
                  patchLabState({ craterSize });
                }}
              />

              <TierPills<CraterSpeedTier>
                label="Скорость пробы"
                value={state.craterSpeed}
                disabled={busyCrater}
                options={[
                  { value: 1, label: CRATER_SPEED_LABELS[1] },
                  { value: 2, label: CRATER_SPEED_LABELS[2] },
                  { value: 3, label: CRATER_SPEED_LABELS[3] },
                ]}
                onSelect={(craterSpeed) => {
                  api.playSfx('ui_tap');
                  patchLabState({ craterSpeed });
                }}
              />

              <TierPills<CraterAngleDeg>
                label="Угол входа"
                value={state.craterAngle}
                disabled={busyCrater}
                options={[
                  { value: 90, label: '90° сверху' },
                  { value: 35, label: '35° наискосок' },
                ]}
                onSelect={(craterAngle) => {
                  api.playSfx('ui_tap');
                  patchLabState({ craterAngle });
                }}
              />

              {/* Last crater scientific result */}
              <div className="cockpit-tile rounded-[14px] px-3 py-2 text-[12px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase tracking-[0.04em] text-[#8FA2C4]">
                    Кратеров: {state.craterCount} / 6
                  </span>
                  {state.lastCrater?.hasCentralPeak && (
                    <span className="rounded-full bg-[#FFD166]/20 px-2 py-0.5 text-[10px] font-bold text-[#FFD166]">
                      Пик в центре
                    </span>
                  )}
                </div>
                {state.lastDiameterKm !== null ? (
                  <div className="mt-1.5 flex items-baseline justify-between tabular-nums">
                    <span className="font-display text-[17px] font-bold text-[#2EE6A6]">
                      ≈ {state.lastDiameterKm} км
                    </span>
                    <span className="text-[11px] font-bold text-[#F4F7FC]">
                      Круглый: {state.lastRoundnessPct}%
                    </span>
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-[#B8C6E0]">
                    Проверь косой угол 35° — форма удивит!
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <CockpitButton
                variant="primary"
                size="md"
                disabled={busyCrater}
                onClick={handleLaunchProbe}
                sfxId={null}
                icon={<Sparkles size={19} />}
                className="w-full"
              >
                {state.probeRunning ? 'Проба летит...' : 'ЗАПУСТИТЬ ПРОБУ'}
              </CockpitButton>
              <CockpitButton
                variant="ghost"
                size="sm"
                disabled={busyCrater || state.craterCount === 0}
                onClick={handleResetSurface}
                sfxId={null}
                icon={<RotateCcw size={16} />}
                className="w-full border border-[#B8C6E0]/25"
              >
                Разровнять
              </CockpitButton>
            </div>
          </>
        )}
      </GlassPanel>

      {/* Left-bottom Orbi companion */}
      <OrbiWidget
        bodyId="moon"
        reducedMotion={api.reducedMotion}
        onTapHint={() => {
          const line = getOrbiLine('moon_hint');
          api.sayOrbi(line.text, line.mood, line.id);
          api.playSfx('ui_tap');
        }}
      />
    </div>
  );
}
