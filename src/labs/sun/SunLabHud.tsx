import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Flame,
  Maximize2,
  ShieldCheck,
  Snowflake,
  Sun as SunIcon,
  Waves,
} from 'lucide-react';
import { SUN_SPEC } from '@/data/celestial/sun';
import { getOrbiLine } from '@/data/orbiScripts';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, MissionBanner, TactileSlider } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import {
  getSunZoneState,
  readSunLabState,
  SUN_ZONE_MAX_AU,
  SUN_ZONE_MIN_AU,
  type SunLabMode,
  type SunScaleSubMode,
  type SunZoneState,
} from './types';

function formatRuInt(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const MODE_OPTIONS: { id: SunLabMode; label: string; icon: typeof SunIcon }[] = [
  { id: 'zone', label: 'Где жить Земле?', icon: SunIcon },
  { id: 'scale', label: 'Сколько Земель?', icon: Maximize2 },
];

const SLIDER_MARKERS = [
  { value: 0.42, label: '🔥 Близко', color: '#FF9B73' },
  { value: 1.0, label: '🌿 Тепло (Земля)', color: '#2EE6A6' },
  { value: 1.52, label: '❄️ Далеко', color: '#7EE4FF' },
];

const ZONE_META: Record<
  SunZoneState,
  {
    valueLabel: string;
    title: string;
    sub: string;
    accent: string;
    bg: string;
    border: string;
    sfx: string;
    orbiKey: string;
  }
> = {
  hot: {
    valueLabel: '🔥 Очень жарко',
    title: 'На модели вода стала паром!',
    sub: 'Подвинь ползунок правее →',
    accent: '#FF9B73',
    bg: 'rgba(62, 30, 26, 0.92)',
    border: 'rgba(255, 132, 92, 0.6)',
    sfx: 'zone_hot',
    orbiKey: 'sun_too_hot',
  },
  life: {
    valueLabel: '🌿 В самый раз!',
    title: 'Вода жидкая — можно жить!',
    sub: 'Вот уютная зелёная зона Земли!',
    accent: '#2EE6A6',
    bg: 'rgba(18, 48, 44, 0.92)',
    border: 'rgba(46, 230, 166, 0.7)',
    sfx: 'zone_life',
    orbiKey: 'sun_zone_found',
  },
  cold: {
    valueLabel: '❄️ Очень холодно',
    title: 'Вода замёрзла в лёд!',
    sub: 'Подвинь ползунок левее ←',
    accent: '#7EE4FF',
    bg: 'rgba(18, 36, 58, 0.92)',
    border: 'rgba(110, 226, 255, 0.6)',
    sfx: 'zone_cold',
    orbiKey: 'sun_too_cold',
  },
};

export function SunLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readSunLabState(labState);
  const { mode, scaleMode, scaleNonce, orbitAu } = state;
  const earnedStamps = useAppStore((s) => s.logbook['sun']?.earnedStampIds ?? []);
  const hasFoundLifeZone = earnedStamps.includes('sun_core');

  const zoneState = getSunZoneState(orbitAu);
  const zoneMeta = ZONE_META[zoneState];

  const lastZoneRef = useRef<SunZoneState>(zoneState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const arrivedRef = useRef(false);
  const [displayCount, setDisplayCount] = useState(scaleMode === 'line' ? 109 : 1300000);
  const popTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  // Ensure settle timer & busy flag are cleaned up on unmount
  useEffect(() => {
    return () => {
      clearSettleTimer();
      api.setActivityBusy(false);
    };
  }, [clearSettleTimer, api]);

  // Speak clear 7yo task immediately when opening Sun Lab
  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const key = mode === 'scale' ? 'sun_scale_intro' : 'sun_zone_intro';
    const line = getOrbiLine(key);
    api.sayOrbi(line.text, line.mood, line.id);
  }, [api, mode]);

  // Smooth animated counter in Scale mode (strictly outside R3F useFrame!)
  useEffect(() => {
    if (mode !== 'scale') return;
    const target = scaleMode === 'line' ? 109 : 1300000;
    const duration = scaleMode === 'line' ? 950 : 1300;
    const startAt = performance.now();
    let rafId = 0;

    setDisplayCount(0);

    let pops = 0;
    const maxPops = scaleMode === 'line' ? 5 : 6;
    if (popTimerRef.current !== null) window.clearInterval(popTimerRef.current);
    popTimerRef.current = window.setInterval(() => {
      if (pops >= maxPops) {
        if (popTimerRef.current !== null) {
          window.clearInterval(popTimerRef.current);
          popTimerRef.current = null;
        }
        return;
      }
      pops += 1;
      api.playSfx('scale_pop');
    }, 170);

    const tick = (now: number) => {
      const t = Math.min(1, (now - startAt) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayCount(target * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayCount(target);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (popTimerRef.current !== null) {
        window.clearInterval(popTimerRef.current);
        popTimerRef.current = null;
      }
    };
  }, [mode, scaleMode, scaleNonce, api]);

  const commitZoneEffects = useCallback(
    (nextAu: number) => {
      const nextZone = getSunZoneState(nextAu);
      if (nextZone === lastZoneRef.current) return;
      lastZoneRef.current = nextZone;

      const meta = ZONE_META[nextZone];
      api.playSfx(meta.sfx);
      const orbiLine = getOrbiLine(meta.orbiKey);
      api.sayOrbi(orbiLine.text, orbiLine.mood, orbiLine.id);

      const curVisited = stateRef.current.visitedZones;
      const visitedZones = curVisited.includes(nextZone)
        ? curVisited
        : [...curVisited, nextZone];
      patchLabState({ visitedZones });

      if (nextZone === 'hot') {
        useAppStore.getState().recordWhatIf('sun', 'too_hot');
        api.trackRadar({
          type: 'lab_experiment_run',
          secondaryBranch: 'physics',
          dedupeKey: 'sun_zone_hot',
        });
      } else if (nextZone === 'cold') {
        useAppStore.getState().recordWhatIf('sun', 'too_cold');
        api.trackRadar({
          type: 'lab_experiment_run',
          secondaryBranch: 'physics',
          dedupeKey: 'sun_zone_cold',
        });
      } else {
        api.awardStamp('sun_core', { delayMs: 550 });
        api.unlockFactCard('sun_f3');
        api.updateRecord('habitableZoneFound', 1, 'set');
        api.addDailyDiscovery('Найдена зелёная зона для Земли', 'sun');
        api.trackRadar({
          type: 'lab_experiment_run',
          secondaryBranch: 'physics',
          dedupeKey: 'sun_zone_life',
        });
      }
    },
    [api, patchLabState]
  );

  const handleZoneSliderChange = (val: number) => {
    patchLabState({ orbitAu: val });
    api.setActivityBusy(true);
    clearSettleTimer();
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      api.setActivityBusy(false);
      commitZoneEffects(val);
    }, 850);
  };

  const handleZoneSliderEnd = (val: number) => {
    clearSettleTimer();
    api.setActivityBusy(false);
    commitZoneEffects(val);
  };

  const handleSwitchMode = (nextMode: SunLabMode) => {
    if (nextMode === mode) return;
    clearSettleTimer();
    api.setActivityBusy(false);
    api.playSfx('ui_toggle');

    if (nextMode === 'scale') {
      const visited = state.visitedScaleModes.includes(scaleMode)
        ? state.visitedScaleModes
        : [...state.visitedScaleModes, scaleMode];
      patchLabState({ mode: nextMode, scaleNonce: scaleNonce + 1, visitedScaleModes: visited });
      const line = getOrbiLine('sun_scale_intro');
      api.sayOrbi(line.text, line.mood, line.id);
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'physics',
        dedupeKey: 'sun_scale_open',
      });
    } else {
      patchLabState({ mode: nextMode });
      lastZoneRef.current = getSunZoneState(orbitAu);
      const line = getOrbiLine('sun_zone_intro');
      api.sayOrbi(line.text, line.mood, line.id);
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'physics',
        dedupeKey: 'sun_zone_open',
      });
    }
  };

  const handleScaleSubMode = (sub: SunScaleSubMode) => {
    api.playSfx('ui_toggle');
    const visited = state.visitedScaleModes.includes(sub)
      ? state.visitedScaleModes
      : [...state.visitedScaleModes, sub];
    patchLabState({
      scaleMode: sub,
      scaleNonce: scaleNonce + 1,
      visitedScaleModes: visited,
    });
    if (visited.length >= 2) {
      api.awardStamp('sun_b2', { delayMs: 1300 });
    }
    api.unlockFactCard('sun_f2');
    api.trackRadar({
      type: 'lab_experiment_run',
      secondaryBranch: 'physics',
      dedupeKey: `sun_scale_${sub}`,
    });

    const line = getOrbiLine(sub === 'volume' ? 'sun_scale_wow' : 'sun_scale_line');
    api.sayOrbi(line.text, line.mood, line.id);
  };

  const handleOrbiTap = () => {
    const line = getOrbiLine('sun_hint');
    api.playSfx('ui_tap');
    api.sayOrbi(line.text, line.mood, line.id);
  };

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Clean 3-row header: TopBar + Progress | Mode Switcher + Dock | MissionBanner */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <TopBar
            mode="lab"
            title="Солнце"
            backLabel="В космос"
            onBack={onExitToMap}
            showGear={false}
          />
          <LabProgressBadge body={SUN_SPEC} />
        </div>

        <div className="pointer-events-none flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto inline-flex items-center gap-1 rounded-[18px] border border-[#B8C6E0]/25 bg-[#0E1830]/92 p-1">
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isActive = mode === opt.id;
              return (
                <CockpitButton
                  key={opt.id}
                  size="sm"
                  variant={isActive ? 'primary' : 'ghost'}
                  active={isActive}
                  sfxId={null}
                  icon={<Icon size={17} strokeWidth={2.4} />}
                  onClick={() => handleSwitchMode(opt.id)}
                  className="min-h-[48px] rounded-[14px] px-3.5 text-[14px]"
                >
                  {opt.label}
                </CockpitButton>
              );
            })}
          </div>

          <WorldModeDock body={SUN_SPEC} activeMode="lab" compact />
        </div>

        <MissionBanner
          done={mode === 'zone' && hasFoundLifeZone}
          text={
            mode === 'zone'
              ? hasFoundLifeZone
                ? 'Найдено! В зелёной зоне Земле тепло и уютно!'
                : 'Подвинь Землю ползунком в зелёную зону, где вода жидкая!'
              : 'Сравни размер Солнца и Земли — нажимай кнопки внизу!'
          }
        />
      </div>

      {/* MODE: Habitable Zone (NO 4th row blocking Sun! Water state embedded in slider panel) */}
      {mode === 'zone' && (
        <div className="pointer-events-none flex flex-1 flex-col justify-end">
          <div className="pointer-events-none mb-[94px] flex w-full justify-center sm:mb-[102px]">
            <div
              className="pointer-events-auto w-[min(740px,calc(100%-24px))] rounded-[24px] border bg-[#0E1830]/92 px-5 pt-3 pb-6 shadow-[0_12px_36px_rgba(4,9,24,0.5)]"
              style={{ borderColor: zoneMeta.border }}
            >
              {/* Compact embedded status row + calm safety note */}
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <motion.div
                  key={zoneState}
                  initial={{ opacity: 0.72, y: -2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  className="flex items-center gap-2.5"
                >
                  <span
                    className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: zoneMeta.accent }}
                  >
                    {zoneState === 'hot' ? (
                      <Flame size={19} />
                    ) : zoneState === 'cold' ? (
                      <Snowflake size={19} />
                    ) : (
                      <Waves size={19} />
                    )}
                  </span>
                  <span
                    className="font-display text-[15px] font-bold leading-tight"
                    style={{ color: zoneMeta.accent }}
                  >
                    {zoneMeta.title}
                  </span>
                </motion.div>

                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#38D9F5]/40 bg-[#0D1E36]/90 px-3 py-1 text-[13px] font-semibold text-[#D6F3FF]">
                  <ShieldCheck size={15} className="shrink-0 text-[#38D9F5]" />
                  <span>Учебная модель · настоящая Земля в порядке</span>
                </div>
              </div>

              <TactileSlider
                value={orbitAu}
                min={SUN_ZONE_MIN_AU}
                max={SUN_ZONE_MAX_AU}
                step={0.01}
                label={zoneMeta.sub}
                valueLabel={zoneMeta.valueLabel}
                accentColor={zoneMeta.accent}
                trackGradient="linear-gradient(90deg, #FF6B57 0%, #FFB534 30%, #2EE6A6 42%, #2EE6A6 69%, #6EE2FF 100%)"
                markers={SLIDER_MARKERS}
                onChange={handleZoneSliderChange}
                onChangeEnd={handleZoneSliderEnd}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODE: Scale Comparison (ONE merged counter+legend pill; bottom buttons right of OrbiWidget) */}
      {mode === 'scale' && (
        <div className="pointer-events-none mt-2 flex flex-1 flex-col items-center justify-between">
          <div className="pointer-events-auto inline-flex flex-wrap items-center justify-center gap-2.5 rounded-full border border-[#4AA8FF]/60 bg-[#0E1830]/92 px-5 py-2 shadow-md">
            <span
              className="inline-block h-3.5 w-3.5 shrink-0 rounded-full bg-[#3BB8FF] shadow-[0_0_8px_#3BB8FF]"
              aria-hidden="true"
            />
            <span className="tabular-nums font-display text-[17px] font-bold text-[#FFE082]">
              {scaleMode === 'line' ? 'Поперёк Солнца: ' : 'Внутри Солнца: '}
              ≈ {formatRuInt(displayCount)}{' '}
              <span className="text-[15px] text-[#F4F7FC]">Земель</span>
            </span>
            <span className="text-[#8FA2C4]" aria-hidden="true">
              ·
            </span>
            <span className="text-[13px] font-semibold text-[#DCEFFF]">
              голубой шарик = Земля
            </span>
          </div>

          <div className="pointer-events-auto mb-0 flex w-full flex-wrap items-center justify-end gap-2.5 pl-[104px]">
            <CockpitButton
              variant={scaleMode === 'line' ? 'primary' : 'secondary'}
              size="md"
              active={scaleMode === 'line'}
              sfxId={null}
              onClick={() => handleScaleSubMode('line')}
              className="min-h-[52px] px-4 text-[15px]"
            >
              В ряд (109 Земель)
            </CockpitButton>
            <CockpitButton
              variant={scaleMode === 'volume' ? 'primary' : 'secondary'}
              size="md"
              active={scaleMode === 'volume'}
              sfxId={null}
              onClick={() => handleScaleSubMode('volume')}
              className="min-h-[52px] px-4 text-[15px]"
            >
              Внутрь (1 300 000)
            </CockpitButton>
          </div>
        </div>
      )}

      {/* Orbi Companion Widget */}
      <OrbiWidget
        bodyId="sun"
        onTapHint={handleOrbiTap}
        reducedMotion={api.reducedMotion}
      />
    </div>
  );
}

export default SunLabHud;
