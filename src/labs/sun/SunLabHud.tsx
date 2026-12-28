import { useEffect, useRef, useState } from 'react';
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
import { CockpitButton, GlassPanel, MissionBanner, TactileSlider } from '@/ui/components';
import { TopBar } from '@/ui/hud/TopBar';
import { WorldModeDock } from '@/ui/hud/WorldModeDock';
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
    title: 'Вода закипела в пар!',
    sub: 'Слишком близко к Солнцу — подвинь ползунок правее →',
    accent: '#FF9B73',
    bg: 'rgba(62, 30, 26, 0.86)',
    border: 'rgba(255, 132, 92, 0.6)',
    sfx: 'zone_hot',
    orbiKey: 'sun_too_hot',
  },
  life: {
    valueLabel: '🌿 В самый раз!',
    title: 'Вода жидкая — можно жить!',
    sub: 'Вот она — уютная зелёная зона Земли!',
    accent: '#2EE6A6',
    bg: 'rgba(18, 48, 44, 0.86)',
    border: 'rgba(46, 230, 166, 0.7)',
    sfx: 'zone_life',
    orbiKey: 'sun_zone_found',
  },
  cold: {
    valueLabel: '❄️ Очень холодно',
    title: 'Вода замёрзла в лёд!',
    sub: 'Слишком далеко от Солнца — подвинь ползунок левее ←',
    accent: '#7EE4FF',
    bg: 'rgba(18, 36, 58, 0.86)',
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
  const arrivedRef = useRef(false);
  const [displayCount, setDisplayCount] = useState(scaleMode === 'line' ? 109 : 1300000);
  const popTimerRef = useRef<number | null>(null);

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

  const applyZoneEffects = (nextAu: number) => {
    const nextZone = getSunZoneState(nextAu);
    if (nextZone === lastZoneRef.current) return;
    lastZoneRef.current = nextZone;

    const meta = ZONE_META[nextZone];
    api.playSfx(meta.sfx);
    const orbiLine = getOrbiLine(meta.orbiKey);
    api.sayOrbi(orbiLine.text, orbiLine.mood, orbiLine.id);

    const visitedZones = state.visitedZones.includes(nextZone)
      ? state.visitedZones
      : [...state.visitedZones, nextZone];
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
      api.awardStamp('sun_core');
      api.unlockFactCard('sun_f3');
      api.updateRecord('habitableZoneFound', 1, 'set');
      api.addDailyDiscovery('Найдена зелёная зона для Земли', 'sun');
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'physics',
        dedupeKey: 'sun_zone_life',
      });
    }
  };

  const handleSwitchMode = (nextMode: SunLabMode) => {
    if (nextMode === mode) return;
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
    api.awardStamp('sun_b2');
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
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, env(safe-area-inset-right))',
      }}
    >
      {/* Top Bar + 2 clear mode tabs + crisp 1-line MissionBanner */}
      <div className="flex flex-col gap-2">
        <TopBar
          mode="lab"
          title="Солнце"
          subtitle="Тёплая зона и размер звезды"
          backLabel="В космос"
          onBack={onExitToMap}
          showGear={false}
        />

        <div className="pointer-events-none flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto cockpit-glass inline-flex items-center gap-1 rounded-[18px] p-1">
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
                  className="min-h-[44px] rounded-[14px] px-3.5 text-[14px]"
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
                : 'Подвинь Землю ползунком в зелёную зону, где вода не кипит и не замерзает!'
              : 'Голубые шарики — это наша Земля! Жми кнопки внизу и сравни размеры!'
          }
        />
      </div>

      {/* MODE: Habitable Zone */}
      {mode === 'zone' && (
        <div className="pointer-events-none flex flex-1 flex-col justify-between py-2">
          {/* Top calm safety pill + explicit water state card */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div
              className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#38D9F5]/45 px-3.5 py-1.5 backdrop-blur-md"
              style={{ backgroundColor: 'rgba(13, 30, 54, 0.8)' }}
            >
              <ShieldCheck size={16} className="shrink-0 text-[#38D9F5]" />
              <span className="text-[12px] font-semibold text-[#D6F3FF]">
                Учебная модель · настоящая Земля в порядке
              </span>
            </div>

            <motion.div
              key={zoneState}
              initial={{ opacity: 0.7, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24 }}
              className="pointer-events-auto flex max-w-[390px] items-center gap-3 rounded-[20px] border px-4 py-2.5 backdrop-blur-md"
              style={{ backgroundColor: zoneMeta.bg, borderColor: zoneMeta.border }}
            >
              <span
                className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full"
                style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: zoneMeta.accent }}
              >
                {zoneState === 'hot' ? (
                  <Flame size={22} />
                ) : zoneState === 'cold' ? (
                  <Snowflake size={22} />
                ) : (
                  <Waves size={22} />
                )}
              </span>
              <div className="leading-tight">
                <div
                  className="font-display text-[16px] font-bold"
                  style={{ color: zoneMeta.accent }}
                >
                  {zoneMeta.title}
                </div>
                <div className="mt-0.5 text-[13px] font-semibold text-[#EEF5FF]">
                  {zoneMeta.sub}
                </div>
              </div>
            </motion.div>
          </div>

          {/* Wide bottom slider — raised cleanly above Orbi bubble, ZERO clipped labels */}
          <div className="pointer-events-none mb-[118px] flex w-full justify-center sm:mb-[124px]">
            <div className="pointer-events-auto w-[min(720px,calc(100%-36px))] rounded-[24px] border border-[#B8C6E0]/32 bg-[#0E1830]/88 px-6 pt-3 pb-7 backdrop-blur-md">
              <TactileSlider
                value={orbitAu}
                min={SUN_ZONE_MIN_AU}
                max={SUN_ZONE_MAX_AU}
                step={0.01}
                label="Подвинь Землю ближе или дальше от Солнца"
                valueLabel={zoneMeta.valueLabel}
                accentColor={zoneMeta.accent}
                trackGradient="linear-gradient(90deg, #FF6B57 0%, #FFB534 30%, #2EE6A6 42%, #2EE6A6 69%, #6EE2FF 100%)"
                markers={SLIDER_MARKERS}
                onChange={(val) => {
                  patchLabState({ orbitAu: val });
                  applyZoneEffects(val);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODE: Scale Comparison */}
      {mode === 'scale' && (
        <div className="pointer-events-none flex flex-1 flex-col items-center justify-between py-2">
          <div className="pointer-events-auto flex flex-col items-center gap-2">
            {/* Crystal-clear legend pill explaining what the blue spheres are */}
            <div className="inline-flex items-center gap-2 rounded-full border border-[#4AA8FF]/65 bg-[#0F2447]/90 px-4 py-1.5 text-[13px] font-bold text-[#DCEFFF] shadow-md backdrop-blur-md">
              <span
                className="inline-block h-3.5 w-3.5 rounded-full bg-[#3BB8FF] shadow-[0_0_8px_#3BB8FF]"
                aria-hidden="true"
              />
              <span>Голубой шарик = наша планета Земля</span>
            </div>

            <GlassPanel
              variant="elevated"
              padding="sm"
              className="flex items-center gap-3 px-5 py-2.5"
            >
              <SunIcon size={22} className="text-[#FFB534]" />
              <div className="leading-tight">
                <div className="tabular-nums font-display text-[24px] font-bold text-[#FFE082]">
                  {scaleMode === 'line' ? 'Поперёк Солнца: ' : 'Внутри Солнца: '}
                  ≈ {formatRuInt(displayCount)}{' '}
                  <span className="text-[18px] text-[#F4F7FC]">Земель</span>
                </div>
              </div>
            </GlassPanel>
          </div>

          <div className="pointer-events-auto mb-[106px] flex flex-wrap items-center justify-center gap-3 sm:mb-[112px]">
            <CockpitButton
              variant={scaleMode === 'line' ? 'primary' : 'secondary'}
              size="md"
              active={scaleMode === 'line'}
              sfxId={null}
              onClick={() => handleScaleSubMode('line')}
            >
              Выстроить в ряд (109 Земель)
            </CockpitButton>
            <CockpitButton
              variant={scaleMode === 'volume' ? 'primary' : 'secondary'}
              size="md"
              active={scaleMode === 'volume'}
              sfxId={null}
              onClick={() => handleScaleSubMode('volume')}
            >
              Засыпать внутрь (1 300 000)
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
