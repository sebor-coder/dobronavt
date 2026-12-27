import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Flame,
  Layers,
  Maximize2,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun as SunIcon,
  Thermometer,
  Waves,
} from 'lucide-react';
import { SUN_SPEC } from '@/data/celestial/sun';
import { getOrbiLine } from '@/data/orbiScripts';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel, TactileSlider } from '@/ui/components';
import { TopBar } from '@/ui/hud/TopBar';
import { WorldModeDock } from '@/ui/hud/WorldModeDock';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import {
  getSunZoneState,
  readSunLabState,
  SUN_LAYER_THERMOMETER,
  SUN_ZONE_MAX_AU,
  SUN_ZONE_MIN_AU,
  type SunLabMode,
  type SunScaleSubMode,
  type SunZoneState,
} from './types';

function formatRuInt(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

const MODE_OPTIONS: { id: SunLabMode; label: string; icon: typeof Layers }[] = [
  { id: 'cutaway', label: '3D-Срез', icon: Layers },
  { id: 'scale', label: 'Масштаб', icon: Maximize2 },
  { id: 'zone', label: 'Зона Жизни', icon: SunIcon },
];

const SLIDER_MARKERS = [
  { value: 0.39, label: 'Меркурий', color: '#E0C0A8' },
  { value: 0.72, label: 'Венера', color: '#FFD294' },
  { value: 1.0, label: 'Земля 1 а.е.', color: '#2EE6A6' },
  { value: 1.52, label: 'Марс', color: '#FF9270' },
];

const ZONE_META: Record<
  SunZoneState,
  {
    title: string;
    sub: string;
    accent: string;
    bg: string;
    border: string;
    sfx: string;
    orbiKey: string;
    whatIfId?: string;
  }
> = {
  hot: {
    title: 'Слишком жарко — вода в паре',
    sub: 'На копии много тепла — вода превращается в облака пара.',
    accent: '#FF9B73',
    bg: 'rgba(62, 30, 26, 0.82)',
    border: 'rgba(255, 132, 92, 0.55)',
    sfx: 'zone_hot',
    orbiKey: 'sun_too_hot',
    whatIfId: 'too_hot',
  },
  life: {
    title: 'Уютная Зона Жизни',
    sub: 'Вода остаётся жидкой — как на нашей настоящей Земле!',
    accent: '#2EE6A6',
    bg: 'rgba(18, 48, 44, 0.82)',
    border: 'rgba(46, 230, 166, 0.6)',
    sfx: 'zone_life',
    orbiKey: 'sun_zone_found',
  },
  cold: {
    title: 'Слишком холодно — вода во льду',
    sub: 'Теплу далеко лететь — на копии вода спокойно застыла.',
    accent: '#7EE4FF',
    bg: 'rgba(18, 36, 58, 0.82)',
    border: 'rgba(110, 226, 255, 0.55)',
    sfx: 'zone_cold',
    orbiKey: 'sun_too_cold',
    whatIfId: 'too_cold',
  },
};

export function SunLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readSunLabState(labState);
  const { mode, selectedLayerId, photonPulseNonce, scaleMode, scaleNonce, orbitAu } = state;

  const zoneState = getSunZoneState(orbitAu);
  const zoneMeta = ZONE_META[zoneState];

  // Track last entered zone to avoid spamming SFX/Orbi during slider drags
  const lastZoneRef = useRef<SunZoneState>(zoneState);
  const [displayCount, setDisplayCount] = useState(scaleMode === 'line' ? 109 : 1300000);
  const popTimerRef = useRef<number | null>(null);

  // Smooth animated counter in Mode 2 (strictly outside R3F useFrame!)
  useEffect(() => {
    if (mode !== 'scale') return;
    const target = scaleMode === 'line' ? 109 : 1300000;
    const duration = scaleMode === 'line' ? 950 : 1300;
    const startAt = performance.now();
    let rafId = 0;

    setDisplayCount(0);

    // Gentle staggered pop SFX while Earth beads appear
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

  // Announce zone state transitions calmly (no alarm sounds, no screen shake!)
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
      api.addDailyDiscovery('Найдена уютная Зона Жизни Земли', 'sun');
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
    patchLabState({ mode: nextMode });

    if (nextMode === 'scale') {
      const visited = state.visitedScaleModes.includes(scaleMode)
        ? state.visitedScaleModes
        : [...state.visitedScaleModes, scaleMode];
      patchLabState({ mode: nextMode, scaleNonce: scaleNonce + 1, visitedScaleModes: visited });
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'physics',
        dedupeKey: 'sun_scale_open',
      });
    } else if (nextMode === 'zone') {
      lastZoneRef.current = getSunZoneState(orbitAu);
      api.sayOrbi(
        'Это безопасная голограмма-копия! Настоящая Земля в порядке — подвинь ползунок и найди зелёную зону.',
        'curious'
      );
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'physics',
        dedupeKey: 'sun_zone_open',
      });
    }
  };

  const handleSelectLayer = (layerId: string) => {
    api.playSfx('layer_ping');
    const inspectedLayers = state.inspectedLayers.includes(layerId)
      ? state.inspectedLayers
      : [...state.inspectedLayers, layerId];
    patchLabState({ selectedLayerId: layerId, inspectedLayers });
    useAppStore.getState().selectLayer(layerId, 'sun');

    if (layerId === 'solar_core') {
      api.awardStamp('sun_b1');
      api.unlockFactCard('sun_f1');
      useAppStore.getState().recordWhatIf('sun', 'core_temp');
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'physics',
        dedupeKey: 'sun_core_layer',
      });
      api.sayOrbi(
        'Самое сердце звезды — ≈ 15 000 000 °C! Попробуй нажать «ПУСК ФОТОНА».',
        'amazed'
      );
    }
  };

  const handleLaunchPhoton = () => {
    api.playSfx('photon_rise');
    patchLabState({
      photonPulseNonce: photonPulseNonce + 1,
      selectedLayerId: 'solar_core',
    });
    api.awardStamp('sun_b1');
    api.unlockFactCard('sun_f1');
    useAppStore.getState().recordWhatIf('sun', 'core_temp');
    api.trackRadar({
      type: 'lab_experiment_run',
      secondaryBranch: 'physics',
      dedupeKey: 'sun_photon_launch',
    });
    api.sayOrbi(
      'Фотон полетел из ядра! В настоящем Солнце он пробирается сквозь плотные слои тысячи лет.',
      'amazed'
    );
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

    if (sub === 'volume') {
      const line = getOrbiLine('sun_scale_wow');
      api.sayOrbi(line.text, line.mood, line.id);
    } else {
      api.sayOrbi(
        'Поперёк Солнца можно выстроить примерно 109 наших планет в один ровный ряд!',
        'curious'
      );
    }
  };

  const handleOrbiTap = () => {
    const line = getOrbiLine('sun_hint');
    api.playSfx('ui_tap');
    api.sayOrbi(line.text, line.mood, line.id);
  };

  const activeLayer =
    SUN_SPEC.cutawayLayers.find((l) => l.id === selectedLayerId) ??
    SUN_SPEC.cutawayLayers[SUN_SPEC.cutawayLayers.length - 1];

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
      {/* Top Bar + Row 2: Sun Mode Tabs + Unified compact WorldModeDock */}
      <div className="flex flex-col gap-2.5">
        <TopBar
          mode="lab"
          title="Солнце"
          subtitle="Сердце звезды и зона жизни"
          backLabel="В космос"
          onBack={onExitToMap}
          showGear={false}
        />

        {/* Mode Switcher Tabs + unified compact WorldModeDock on one crisp row */}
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
      </div>

      {/* MODE 1: Right Interactive Layer List + Visual Thermometer + Launch Photon */}
      {mode === 'cutaway' && (
        <div className="pointer-events-none flex flex-1 items-center justify-end py-2">
          <GlassPanel
            variant="glass"
            padding="sm"
            className="pointer-events-auto flex max-h-[calc(100vh-190px)] w-[308px] flex-col gap-2.5 overflow-y-auto sm:w-[332px]"
          >
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 font-display text-[15px] font-bold text-[#FFD166]">
                <Thermometer size={18} />
                <span>Термометр слоёв</span>
              </div>
              <span className="tabular-nums text-[12px] font-bold text-[#B8C6E0]">
                {state.inspectedLayers.length}/5
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {SUN_SPEC.cutawayLayers.map((layer) => {
                const info = SUN_LAYER_THERMOMETER[layer.id];
                const isSelected = activeLayer.id === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => handleSelectLayer(layer.id)}
                    className={`flex min-h-[50px] w-full cursor-pointer flex-col gap-1 rounded-[15px] border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#FFD166] ${
                      isSelected
                        ? 'border-[#FFD166]/80 bg-[#263861]/92'
                        : 'border-[#B8C6E0]/20 bg-[#141E36]/70 hover:bg-[#1E2C4D]/80'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-display text-[14px] font-bold text-[#F4F7FC]">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                          style={{ backgroundColor: layer.colorHex }}
                        />
                        {layer.name}
                      </span>
                      <span className="tabular-nums shrink-0 text-[12px] font-bold text-[#FFE082]">
                        {info?.tempValueLabel ?? layer.metricLabel}
                      </span>
                    </div>
                    <div className="h-[6px] w-full overflow-hidden rounded-full bg-[#0B1128]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.round((info?.heatRatio ?? 0.5) * 100)}%`,
                          background: info?.barGradient ?? layer.colorHex,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Layer Fact */}
            <div className="cockpit-tile rounded-[14px] px-3 py-2 text-[13px] leading-snug text-[#DCE6F7]">
              {activeLayer.summary}
            </div>

            {/* Launch Photon Button */}
            <CockpitButton
              variant="primary"
              size="md"
              sfxId={null}
              icon={<Sparkles size={20} strokeWidth={2.4} />}
              onClick={handleLaunchPhoton}
              className="w-full"
            >
              ПУСК ФОТОНА
            </CockpitButton>
          </GlassPanel>
        </div>
      )}

      {/* MODE 2: Scale Comparison HUD */}
      {mode === 'scale' && (
        <div className="pointer-events-none flex flex-1 flex-col items-center justify-between py-2">
          {/* Smoothly ticking tabular counter */}
          <GlassPanel
            variant="elevated"
            padding="sm"
            className="pointer-events-auto flex items-center gap-3 px-5 py-2.5"
          >
            <SunIcon size={22} className="text-[#FFB534]" />
            <div className="leading-tight">
              <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#B8C6E0]">
                {scaleMode === 'line' ? 'По диаметру Солнца' : 'Внутри объёма Солнца'}
              </div>
              <div className="tabular-nums font-display text-[26px] font-bold text-[#FFE082]">
                ≈ {formatRuInt(displayCount)}{' '}
                <span className="text-[17px] text-[#F4F7FC]">
                  {scaleMode === 'line' ? 'Земель в ряд' : 'Земель'}
                </span>
              </div>
            </div>
          </GlassPanel>

          {/* Bottom sub-mode toggle comfortably above palm-rest */}
          <div className="pointer-events-auto mb-10 flex items-center gap-3 sm:mb-12">
            <CockpitButton
              variant={scaleMode === 'line' ? 'primary' : 'secondary'}
              size="md"
              active={scaleMode === 'line'}
              sfxId={null}
              onClick={() => handleScaleSubMode('line')}
            >
              В ряд (≈ 109)
            </CockpitButton>
            <CockpitButton
              variant={scaleMode === 'volume' ? 'primary' : 'secondary'}
              size="md"
              active={scaleMode === 'volume'}
              sfxId={null}
              onClick={() => handleScaleSubMode('volume')}
            >
              Внутрь (≈ 1 300 000)
            </CockpitButton>
          </div>
        </div>
      )}

      {/* MODE 3: Habitable Zone Hologram Simulator HUD */}
      {mode === 'zone' && (
        <div className="pointer-events-none flex flex-1 flex-col justify-between py-2">
          {/* Top calm psychologist-approved Hologram Badge + State Card */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div
              className="pointer-events-auto flex items-center gap-2.5 rounded-[18px] border border-[#38D9F5]/55 px-4 py-2 backdrop-blur-md"
              style={{ backgroundColor: 'rgba(13, 30, 54, 0.84)' }}
            >
              <ShieldCheck size={22} className="shrink-0 text-[#38D9F5]" />
              <div className="leading-tight">
                <div className="font-display text-[13px] font-bold tracking-[0.06em] text-[#6CEBFF]">
                  ГОЛОГРАММА-СИМУЛЯТОР
                </div>
                <div className="text-[12px] font-semibold text-[#E6F7FF]">
                  Настоящая Земля в полном порядке!
                </div>
              </div>
            </div>

            <motion.div
              key={zoneState}
              initial={{ opacity: 0.65, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28 }}
              className="pointer-events-auto flex max-w-[360px] items-center gap-3 rounded-[20px] border px-4 py-2.5 backdrop-blur-md"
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
                <div className="mt-0.5 text-[12px] font-medium text-[#E8F1FC]">
                  {zoneMeta.sub}
                </div>
              </div>
            </motion.div>
          </div>

          {/* Bottom Wide TactileSlider raised >= 56px above bottom edge & clear of Orbi */}
          <div className="pointer-events-none mb-[44px] flex w-full justify-end sm:mb-[52px]">
            <div className="pointer-events-auto w-[min(780px,calc(100%-108px))] rounded-[24px] border border-[#B8C6E0]/28 bg-[#0E1830]/82 px-5 pt-2.5 pb-5 backdrop-blur-md">
              <TactileSlider
                value={orbitAu}
                min={SUN_ZONE_MIN_AU}
                max={SUN_ZONE_MAX_AU}
                step={0.01}
                label="Расстояние голограммы от Солнца"
                valueLabel={`${orbitAu.toFixed(2)} а.е.`}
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
