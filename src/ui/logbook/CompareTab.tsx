import { useEffect, useState } from 'react';
import {
  ArrowUp,
  Clock,
  Flame,
  Maximize2,
  Snowflake,
  Sun,
  Thermometer,
  Wind,
  ZoomIn,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { CELESTIAL_BY_ID, SOLAR_SYSTEM_BODY_IDS } from '@/data/celestial';
import { formatTimesRu } from '@/utils/textTemplate';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';
import { CockpitButton } from '@/ui/components';

type CompareMode = 'size' | 'jump' | 'weather';

function fmtRu(value: number, digits = 1): string {
  const fixed = Number.isInteger(value) ? String(value) : value.toFixed(digits).replace(/\.0+$/, '');
  return fixed.replace('.', ',');
}

function ClimateGlyph({ kind }: { kind: CelestialBodySpec['compareStats']['climateIcon'] }) {
  switch (kind) {
    case 'frozen':
    case 'ice_wind':
      return <Snowflake size={30} className="text-[#6EE2FF]" />;
    case 'comfort':
      return <Sun size={30} className="text-[#2EE6A6]" />;
    case 'cold_dust':
    case 'gas_storm':
      return <Wind size={30} className="text-[#FF8266]" />;
    case 'plasma':
    case 'hot_clouds':
      return <Flame size={30} className="text-[#FFB84D]" />;
  }
}

function climateTempPercent(id: string): number {
  switch (id) {
    case 'mercury':
      return 74;
    case 'venus':
      return 88;
    case 'moon':
      return 62;
    case 'mars':
      return 34;
    case 'earth-iss':
      return 52;
    case 'jupiter':
      return 26;
    case 'saturn':
      return 20;
    case 'uranus':
      return 12;
    case 'neptune':
      return 8;
    case 'sun':
      return 98;
    default:
      return 50;
  }
}

function climateColor(kind: CelestialBodySpec['compareStats']['climateIcon']): string {
  switch (kind) {
    case 'frozen':
    case 'ice_wind':
      return '#6EE2FF';
    case 'comfort':
      return '#2EE6A6';
    case 'cold_dust':
    case 'gas_storm':
      return '#FF8266';
    case 'plasma':
    case 'hot_clouds':
      return '#FF6B57';
  }
}

function AstronautSilhouette({ color }: { color: string }) {
  return (
    <svg width="34" height="44" viewBox="0 0 34 44" fill="none" aria-hidden="true">
      <circle cx="17" cy="9" r="6.5" fill={color} />
      <rect x="12.5" y="6.5" width="9" height="5" rx="2.5" fill="#0B1524" opacity="0.72" />
      <rect x="10" y="16.5" width="14" height="14" rx="4.5" fill={color} />
      <rect x="5.5" y="18" width="4" height="10" rx="2" fill={color} opacity="0.88" />
      <rect x="24.5" y="18" width="4" height="10" rx="2" fill={color} opacity="0.88" />
      <rect x="10.5" y="30" width="5" height="11" rx="2.2" fill={color} />
      <rect x="18.5" y="30" width="5" height="11" rx="2.2" fill={color} />
    </svg>
  );
}

export function CompareTab() {
  const trackRadar = useAppStore((s) => s.trackRadar);
  const reducedMotionOverride = useAppStore((s) => s.settings.reducedMotionOverride);
  const [prefersReducedMedia, setPrefersReducedMedia] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setPrefersReducedMedia(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const reducedMotion = reducedMotionOverride || prefersReducedMedia;

  const [leftId, setLeftId] = useState<string>('earth-iss');
  const [rightId, setRightId] = useState<string>('moon');
  const [mode, setMode] = useState<CompareMode>('size');
  const [jumpKey, setJumpKey] = useState(0);
  const [smallZoomed, setSmallZoomed] = useState(false);

  const left = CELESTIAL_BY_ID[leftId] ?? CELESTIAL_BY_ID['earth-iss'];
  const right = CELESTIAL_BY_ID[rightId] ?? CELESTIAL_BY_ID['moon'];

  function reportCompare(targetId: string) {
    const body = CELESTIAL_BY_ID[targetId];
    if (!body) return;
    trackRadar({
      type: 'journal_compare_use',
      bodyId: body.id,
      branch: body.primaryBranch,
    });
  }

  function switchLeft(id: string) {
    audioEngine.playSfx('ui_tap');
    setLeftId(id);
    setSmallZoomed(false);
    reportCompare(id);
  }

  function switchRight(id: string) {
    audioEngine.playSfx('ui_tap');
    setRightId(id);
    setSmallZoomed(false);
    reportCompare(id);
  }

  function switchMode(next: CompareMode) {
    audioEngine.playSfx('ui_tap');
    setMode(next);
    setJumpKey((k) => k + 1);
    reportCompare(right.id);
  }

  // Size ratios
  const minDia = Math.min(left.compareStats.diameterEarthRatio, right.compareStats.diameterEarthRatio);
  const maxDia = Math.max(left.compareStats.diameterEarthRatio, right.compareStats.diameterEarthRatio);
  const rawLeftPx = Math.max(4, (left.compareStats.diameterEarthRatio / maxDia) * 180);
  const rawRightPx = Math.max(4, (right.compareStats.diameterEarthRatio / maxDia) * 180);
  const sizeRatio = maxDia / minDia;
  const hasHugeGap = sizeRatio >= 50;
  const smallerBody =
    left.compareStats.diameterEarthRatio < right.compareStats.diameterEarthRatio ? left : right;

  // Jump heights (max 150px)
  const maxJump = Math.max(
    left.compareStats.jumpHeightEarthRatio ?? 1,
    right.compareStats.jumpHeightEarthRatio ?? 1,
    6
  );

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Mode selector + Planet pickers */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <CockpitButton
            variant="secondary"
            active={mode === 'size'}
            size="sm"
            icon={<Maximize2 size={17} />}
            onClick={() => switchMode('size')}
          >
            Размер
          </CockpitButton>
          <CockpitButton
            variant="secondary"
            active={mode === 'jump'}
            size="sm"
            icon={<ArrowUp size={17} />}
            onClick={() => switchMode('jump')}
          >
            Прыжок
          </CockpitButton>
          <CockpitButton
            variant="secondary"
            active={mode === 'weather'}
            size="sm"
            icon={<Thermometer size={17} />}
            onClick={() => switchMode('weather')}
          >
            Погода
          </CockpitButton>
        </div>

        {/* Planet A vs B compact scrollable pickers (all 10 Solar System worlds) */}
        <div className="flex w-full items-center gap-2">
          <div className="scroll-region flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-[16px] bg-[#0F172B]/80 p-1">
            {SOLAR_SYSTEM_BODY_IDS.map((id) => {
              const b = CELESTIAL_BY_ID[id];
              const active = leftId === id;
              return (
                <button
                  key={`L-${id}`}
                  type="button"
                  onClick={() => switchLeft(id)}
                  className={`font-display flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[12px] px-2.5 text-[12px] font-bold transition-colors ${
                    active ? 'bg-[#38D9F5] text-[#0B1524]' : 'text-[#B8C6E0] hover:text-[#F4F7FC]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: b.visual.primaryColorHex }}
                  />
                  {b.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
          <span className="font-display shrink-0 text-[13px] font-bold text-[#FFD166]">vs</span>
          <div className="scroll-region flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-[16px] bg-[#0F172B]/80 p-1">
            {SOLAR_SYSTEM_BODY_IDS.map((id) => {
              const b = CELESTIAL_BY_ID[id];
              const active = rightId === id;
              return (
                <button
                  key={`R-${id}`}
                  type="button"
                  onClick={() => switchRight(id)}
                  className={`font-display flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[12px] px-2.5 text-[12px] font-bold transition-colors ${
                    active ? 'bg-[#2EE6A6] text-[#0B1E1A]' : 'text-[#B8C6E0] hover:text-[#F4F7FC]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: b.visual.primaryColorHex }}
                  />
                  {b.name.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Comparison Stage */}
      <div className="cockpit-tile flex min-h-0 flex-1 flex-col justify-between rounded-[24px] p-5">
        {mode === 'size' && (
          <div className="flex flex-1 flex-col items-center justify-center gap-4">
            <div className="grid w-full grid-cols-2 items-center gap-6">
              {[
                {
                  body: left,
                  px:
                    hasHugeGap &&
                    left.compareStats.diameterEarthRatio === minDia &&
                    smallZoomed
                      ? 36
                      : rawLeftPx,
                },
                {
                  body: right,
                  px:
                    hasHugeGap &&
                    right.compareStats.diameterEarthRatio === minDia &&
                    smallZoomed
                      ? 36
                      : rawRightPx,
                },
              ].map(({ body, px }, idx) => (
                <div key={idx} className="flex flex-col items-center justify-center gap-3">
                  <div className="flex h-[196px] items-center justify-center">
                    <motion.div
                      animate={{ width: px, height: px }}
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 200, damping: 22 }
                      }
                      className="rounded-full border border-white/35 shadow-[0_0_28px_rgba(0,0,0,0.45)]"
                      style={{
                        background: `radial-gradient(circle at 32% 28%, ${body.visual.primaryColorHex}, #0B1128 88%)`,
                        boxShadow:
                          body.id === 'sun'
                            ? '0 0 42px rgba(255,184,77,0.55)'
                            : `0 0 18px ${body.visual.primaryColorHex}44`,
                      }}
                    />
                  </div>
                  <div className="text-center">
                    <div className="font-display text-[20px] font-bold text-[#F4F7FC]">
                      {body.name}
                    </div>
                    <div className="tabular-nums text-[14px] font-bold text-[#B8C6E0]">
                      Диаметр: {fmtRu(body.compareStats.diameterEarthRatio, 2)}× Земли
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <span className="tabular-nums rounded-full bg-[#0F172B]/85 px-4 py-2 text-[15px] font-bold text-[#F4F7FC]">
                {left.compareStats.diameterEarthRatio === right.compareStats.diameterEarthRatio
                  ? 'Одинаковый размер!'
                  : `${
                      (left.compareStats.diameterEarthRatio > right.compareStats.diameterEarthRatio
                        ? left
                        : right
                      ).id === 'earth-iss'
                        ? 'Земля'
                        : (left.compareStats.diameterEarthRatio > right.compareStats.diameterEarthRatio
                            ? left
                            : right
                          ).name
                    } больше примерно ${
                      sizeRatio >= 10
                        ? formatTimesRu(Math.round(sizeRatio), 0)
                        : formatTimesRu(sizeRatio, 1)
                    }`}
              </span>

              {hasHugeGap && (
                <CockpitButton
                  variant={smallZoomed ? 'primary' : 'branch'}
                  branchColor="#38D9F5"
                  size="sm"
                  icon={<ZoomIn size={17} />}
                  onClick={() => setSmallZoomed((v) => !v)}
                >
                  {smallZoomed
                    ? 'Реальный масштаб'
                    : `Найти точку (${smallerBody.name.split(' ')[0]})`}
                </CockpitButton>
              )}
            </div>
          </div>
        )}

        {mode === 'jump' && (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="grid flex-1 grid-cols-2 gap-6">
              {[
                { body: left, color: '#38D9F5' },
                { body: right, color: '#2EE6A6' },
              ].map(({ body, color }, idx) => {
                const ratio = body.compareStats.jumpHeightEarthRatio;
                const jumpPx = ratio !== null ? Math.round((ratio / maxJump) * 124) : 0;

                return (
                  <div
                    key={`${idx}-${body.id}`}
                    className="flex flex-col items-center justify-between rounded-[20px] bg-[#0F172B]/65 p-4"
                  >
                    <div className="text-center">
                      <div className="font-display text-[20px] font-bold text-[#F4F7FC]">
                        {body.name}
                      </div>
                      <div className="tabular-nums text-[15px] font-bold" style={{ color }}>
                        {ratio !== null
                          ? ratio === 1
                            ? 'Обычный прыжок (1×)'
                            : `≈ ${formatTimesRu(ratio, 1)} выше, чем на Земле`
                          : body.compareStats.gravityEarthRatio >= 1
                            ? `Притяжение сильнее ${formatTimesRu(body.compareStats.gravityEarthRatio, 1)}`
                            : 'Притяжение чуть слабее, чем на Земле'}
                      </div>
                    </div>

                    {ratio !== null ? (
                      <div className="relative flex h-[178px] w-full items-end justify-center border-b-2 border-[#B8C6E0]/35 pb-1">
                        {/* Subtle height ruler */}
                        <div className="absolute right-4 bottom-0 flex h-full flex-col justify-between py-2 text-[12px] font-bold text-[#8FA2C4]">
                          <span>6×</span>
                          <span>3×</span>
                          <span>0</span>
                        </div>
                        {/* Peak height marker line */}
                        <div
                          className="pointer-events-none absolute inset-x-10 border-t-2 border-dashed"
                          style={{
                            bottom: `${jumpPx + 44}px`,
                            borderColor: `${color}88`,
                          }}
                        >
                          <span
                            className="absolute -top-5 left-0 text-[12px] font-bold"
                            style={{ color }}
                          >
                            Пик {fmtRu(ratio, 1)}×
                          </span>
                        </div>
                        <motion.div
                          key={`${jumpKey}-${body.id}-${reducedMotion ? 'rm' : 'anim'}`}
                          initial={{ y: reducedMotion ? -jumpPx : 0 }}
                          animate={reducedMotion ? { y: -jumpPx } : { y: [0, -jumpPx, 0] }}
                          transition={
                            reducedMotion
                              ? { duration: 0.2 }
                              : {
                                  duration: 1.5 + ratio * 0.14,
                                  repeat: Infinity,
                                  repeatDelay: 0.45,
                                  ease: 'easeInOut',
                                }
                          }
                        >
                          <AstronautSilhouette color={color} />
                        </motion.div>
                      </div>
                    ) : (
                      <div className="flex h-[178px] flex-col items-center justify-center gap-2 px-4 text-center">
                        <Flame size={40} className="text-[#FFB84D]" />
                        <p className="text-[15px] font-semibold leading-snug text-[#FFD78A]">
                          {body.compareStats.noJumpNote}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-center">
              <CockpitButton
                variant="primary"
                size="md"
                icon={<ArrowUp size={19} />}
                onClick={() => setJumpKey((k) => k + 1)}
              >
                Прыгнуть снова!
              </CockpitButton>
            </div>
          </div>
        )}

        {mode === 'weather' && (
          <div className="grid flex-1 grid-cols-2 gap-6">
            {[left, right].map((body, idx) => {
              const isMoon = body.id === 'moon';
              const isSun = body.id === 'sun';
              const pct = climateTempPercent(body.id);
              const color = climateColor(body.compareStats.climateIcon);
              return (
                <div
                  key={`${idx}-${body.id}`}
                  className="flex flex-col items-center justify-between gap-4 rounded-[20px] bg-[#0F172B]/65 p-5"
                >
                  <div className="flex items-center gap-3">
                    <ClimateGlyph kind={body.compareStats.climateIcon} />
                    <div className="font-display text-[22px] font-bold text-[#F4F7FC]">
                      {body.name}
                    </div>
                  </div>

                  {/* Thermometer bar */}
                  <div className="flex w-full items-center gap-4 px-2">
                    <div className="relative h-[130px] w-[26px] shrink-0 overflow-hidden rounded-full border border-[#B8C6E0]/35 bg-[#141E36]">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${pct}%` }}
                        transition={{ duration: reducedMotion ? 0 : 0.55, ease: 'easeOut' }}
                        className="absolute inset-x-0 bottom-0 rounded-full"
                        style={
                          isMoon
                            ? {
                                background:
                                  'linear-gradient(to top, #6EE2FF 0%, #6EE2FF 45%, #FFB84D 100%)',
                              }
                            : { backgroundColor: color }
                        }
                      />
                    </div>
                    <div className="flex flex-col gap-3">
                      <div>
                        <div className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#B8C6E0]">
                          Температура
                        </div>
                        <div
                          className="tabular-nums font-display text-[21px] font-bold"
                          style={{ color: isMoon ? '#FFE8A3' : color }}
                        >
                          {isMoon
                            ? 'Днём +120 °C · ночью −170 °C'
                            : body.compareStats.temperatureLabel}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[#F4F7FC]">
                        <Clock size={18} className="text-[#38D9F5]" />
                        <div>
                          <div className="text-[12px] font-bold text-[#B8C6E0]">
                            {isSun ? 'Оборот вокруг себя' : 'Длина дня'}
                          </div>
                          <div className="font-display text-[16px] font-bold">
                            {body.compareStats.dayLengthLabel}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
