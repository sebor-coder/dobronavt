import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BatteryCharging,
  CloudSun,
  Crosshair,
  FlaskConical,
  Moon,
  Radar,
  Wind,
} from 'lucide-react';
import { MARS_SPEC } from '@/data/celestial/mars';
import { getOrbiLine } from '@/data/orbiScripts';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabHudProps } from '@/types';
import { CockpitButton, GlassPanel } from '@/ui/components';
import { TopBar } from '@/ui/hud/TopBar';
import { WorldModeDock } from '@/ui/hud/WorldModeDock';
import { OrbiWidget } from '@/ui/orbi/OrbiWidget';
import { marsLiveTelemetry } from './MarsLabScene';
import {
  MARS_BATTERY_FLOOR,
  MARS_BATTERY_SLEEP_THRESHOLD,
  MARS_BATTERY_WAKE_THRESHOLD,
  MARS_DISCOVERY_SPOTS,
  readMarsLabState,
  type MarsSpotId,
  type MarsToolKind,
  type MarsWeather,
} from './types';

function toRadarX(worldX: number): number {
  return 50 + (worldX / 13.5) * 86;
}

function toRadarY(worldZ: number): number {
  return 50 + (worldZ / 13.5) * 86;
}

export function MarsLabHud({
  api,
  labState,
  patchLabState,
  onExitToMap,
}: MiniLabHudProps) {
  const state = readMarsLabState(labState);
  const earnedStamps = useAppStore((s) => s.logbook['mars']?.earnedStampIds ?? []);

  const [roverDot, setRoverDot] = useState({
    x: marsLiveTelemetry.x,
    z: marsLiveTelemetry.z,
    nearbySpotId: marsLiveTelemetry.nearbySpotId,
  });

  const actionNonceRef = useRef(state.pendingAction?.nonce ?? 0);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Poll non-reactive telemetry gently so <Canvas> stays 100% isolated from HUD renders
  useEffect(() => {
    const id = window.setInterval(() => {
      setRoverDot({
        x: marsLiveTelemetry.x,
        z: marsLiveTelemetry.z,
        nearbySpotId: marsLiveTelemetry.nearbySpotId,
      });
    }, 180);
    return () => window.clearInterval(id);
  }, []);

  // Gentle solar battery simulation (calm floor 22%, peaceful "сберегающий сон")
  useEffect(() => {
    const id = window.setInterval(() => {
      const cur = stateRef.current;
      if (cur.weather === 'storm') {
        const nextPct = Math.max(MARS_BATTERY_FLOOR, cur.batteryPct - 2.6);
        const enterSleep = nextPct <= MARS_BATTERY_SLEEP_THRESHOLD;
        if (nextPct !== cur.batteryPct || (enterSleep && !cur.isSleeping)) {
          const patch: Record<string, unknown> = {
            batteryPct: nextPct,
            isSleeping: enterSleep || cur.isSleeping,
          };
          if (enterSleep && !cur.sleepAnnouncedOnce) {
            patch.sleepAnnouncedOnce = true;
            api.awardStamp('mars_b2');
            const line = getOrbiLine('mars_rover_sleep');
            api.sayOrbi(line.text, line.mood, line.id);
          }
          patchLabState(patch);
        }
      } else {
        const nextPct = Math.min(100, cur.batteryPct + 4.5);
        const wakeUp = cur.isSleeping && nextPct >= MARS_BATTERY_WAKE_THRESHOLD;
        if (nextPct !== cur.batteryPct || wakeUp) {
          const patch: Record<string, unknown> = {
            batteryPct: nextPct,
            isSleeping: wakeUp ? false : cur.isSleeping,
          };
          if (wakeUp) {
            patch.sleepAnnouncedOnce = false;
            api.sayOrbi(
              'Солнце снова освещает панели! Марсоход проснулся и готов ехать дальше.',
              'happy'
            );
          }
          patchLabState(patch);
        }
      }
    }, 320);
    return () => window.clearInterval(id);
  }, [api, patchLabState]);

  const handleWeatherChange = (next: MarsWeather) => {
    if (next === state.weather) return;
    api.playSfx('ui_toggle');

    if (next === 'storm') {
      patchLabState({ weather: 'storm', stormActivatedOnce: true });
      useAppStore.getState().recordWhatIf('mars', 'storm_thin_air');
      api.trackRadar({
        type: 'lab_experiment_run',
        secondaryBranch: 'rocketry',
        dedupeKey: 'mars_storm_toggle',
      });
      const line = getOrbiLine('mars_storm_on');
      api.sayOrbi(line.text, line.mood, line.id);
    } else {
      patchLabState({ weather: 'clear' });
      api.sayOrbi(
        'Пыль оседает — солнечная панель снова мягко заряжает батарею!',
        'happy'
      );
    }
  };

  const pickTargetSpot = (preferredTool: MarsToolKind): MarsSpotId => {
    // 1. Prefer nearby unscanned spot
    if (roverDot.nearbySpotId && !state.scannedSpotIds.includes(roverDot.nearbySpotId)) {
      return roverDot.nearbySpotId;
    }
    // 2. Otherwise nearest unscanned spot matching the tool
    const unscanned = MARS_DISCOVERY_SPOTS.filter((s) => !state.scannedSpotIds.includes(s.id));
    if (unscanned.length > 0) {
      const matchingTool = unscanned.filter((s) => s.bestTool === preferredTool);
      const pool = matchingTool.length > 0 ? matchingTool : unscanned;
      let best = pool[0];
      let bestD = Infinity;
      for (const s of pool) {
        const d = Math.hypot(s.x - roverDot.x, s.z - roverDot.z);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
      return best.id;
    }
    // 3. All scanned: re-scan nearby or last scanned
    return roverDot.nearbySpotId ?? state.lastScannedSpotId ?? 'ancient_ice';
  };

  const dispatchToolAction = (tool: MarsToolKind) => {
    if (state.isSleeping) {
      api.sayOrbi(
        'Марсоход в спокойном сберегающем сне. Нажми «Ясно», чтобы зарядить панель!',
        'thinking'
      );
      return;
    }
    const spotId = pickTargetSpot(tool);
    actionNonceRef.current += 1;
    patchLabState({
      pendingAction: {
        tool,
        spotId,
        nonce: actionNonceRef.current,
      },
    });
  };

  const handleOrbiTap = () => {
    const line = getOrbiLine('mars_hint');
    api.playSfx('ui_tap');
    api.sayOrbi(line.text, line.mood, line.id);
  };

  const marsStars = ['mars_core', 'mars_b1', 'mars_b2'].filter((id) =>
    earnedStamps.includes(id)
  ).length;
  const starSubtitle = `${'★'.repeat(marsStars)}${'☆'.repeat(3 - marsStars)} · Открытий: ${state.scannedSpotIds.length}/5`;

  const lastSpot = state.lastScannedSpotId
    ? MARS_DISCOVERY_SPOTS.find((s) => s.id === state.lastScannedSpotId) ?? null
    : null;

  const isStorm = state.weather === 'storm';
  const batteryRounded = Math.round(state.batteryPct);
  const batteryColor = state.isSleeping ? '#FFD166' : isStorm ? '#FFB36B' : '#2EE6A6';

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
      {/* Top Row: TopBar */}
      <div className="flex flex-col gap-2.5">
        <TopBar
          mode="lab"
          title="Кратер Езеро"
          subtitle={starSubtitle}
          backLabel="В космос"
          onBack={onExitToMap}
          showGear={false}
        />

        {/* Compact Left, Center WorldModeDock & Right Floating Clusters (~82% center crater stays open!) */}
        <div className="pointer-events-none flex items-start justify-between gap-3">
          {/* LEFT-TOP: Compact SVG Radar Locator + PhET Atmosphere 1:100 Bar */}
          <div className="pointer-events-auto flex flex-col gap-2">
            <GlassPanel variant="glass" padding="sm" className="flex items-center gap-3 rounded-[20px]">
              <div className="relative h-[80px] w-[80px] shrink-0 overflow-hidden rounded-[14px] border border-[#38D9F5]/35 bg-[#0F182D]">
                <svg viewBox="0 0 100 100" className="h-full w-full" aria-label="Радар кратера Езеро">
                  {/* Subtle ancient river channel curve */}
                  <path
                    d="M 46 2 C 58 26, 40 54, 58 98"
                    fill="none"
                    stroke="rgba(216, 184, 152, 0.35)"
                    strokeWidth="9"
                    strokeLinecap="round"
                  />
                  {/* Radar crosshair */}
                  <circle
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke="rgba(56, 217, 245, 0.2)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  {/* 5 discovery spots */}
                  {MARS_DISCOVERY_SPOTS.map((spot) => {
                    const scanned = state.scannedSpotIds.includes(spot.id);
                    const isNear = roverDot.nearbySpotId === spot.id;
                    const cx = toRadarX(spot.x);
                    const cy = toRadarY(spot.z);
                    return (
                      <g key={spot.id}>
                        {isNear && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r="7"
                            fill="none"
                            stroke="#FFFFFF"
                            strokeOpacity="0.6"
                            strokeWidth="1.2"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={scanned ? 3.8 : 4.2}
                          fill={scanned ? '#2EE6A6' : spot.glowHex}
                        />
                      </g>
                    );
                  })}
                  {/* Rover marker */}
                  <circle
                    cx={toRadarX(roverDot.x)}
                    cy={toRadarY(roverDot.z)}
                    r="4.6"
                    fill="#FFFFFF"
                    stroke="#38D9F5"
                    strokeWidth="2"
                  />
                </svg>
              </div>
              <div className="pr-1 leading-tight">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#6CEBFF]">
                  <Radar size={14} />
                  <span>Радар</span>
                </div>
                <div className="tabular-nums font-display text-[22px] font-bold text-[#F4F7FC]">
                  {state.scannedSpotIds.length}/5
                </div>
                <div className="text-[11px] font-semibold text-[#B8C6E0]">
                  Нажми на грунт
                </div>
              </div>
            </GlassPanel>

            {/* PhET Atmosphere Comparison Bar */}
            <div className="cockpit-tile flex flex-col gap-1.5 rounded-[16px] px-3 py-2">
              <div className="flex items-center justify-between gap-3 text-[11px] font-bold text-[#DCE6F7]">
                <span>Воздух: Марс ≈ 1:100 Земля</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-[38px] text-[10px] font-bold text-[#7EE4FF]">Земля</span>
                <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-[#0B1128]">
                  <div className="h-full w-full rounded-full bg-[#38D9F5]" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-[38px] text-[10px] font-bold text-[#FFB899]">Марс</span>
                <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-[#0B1128]">
                  <div className="h-full w-[6%] min-w-[4px] rounded-full bg-[#FF8266]" />
                </div>
              </div>
            </div>
          </div>

          {/* CENTER-TOP: Unified compact WorldModeDock right in the open gap */}
          <div className="pointer-events-none hidden flex-1 justify-center md:flex">
            <WorldModeDock body={MARS_SPEC} activeMode="lab" compact />
          </div>

          {/* RIGHT-TOP: Weather Toggle + Gentle Solar Battery Meter */}
          <GlassPanel variant="glass" padding="sm" className="pointer-events-auto flex flex-col gap-2 rounded-[20px]">
            <div className="flex items-center gap-1.5">
              <CockpitButton
                size="sm"
                variant={!isStorm ? 'primary' : 'ghost'}
                active={!isStorm}
                sfxId={null}
                icon={<CloudSun size={18} />}
                onClick={() => handleWeatherChange('clear')}
                className="min-h-[46px] px-3.5 text-[14px]"
              >
                Ясно
              </CockpitButton>
              <CockpitButton
                size="sm"
                variant={isStorm ? 'primary' : 'ghost'}
                active={isStorm}
                sfxId={null}
                icon={<Wind size={18} />}
                onClick={() => handleWeatherChange('storm')}
                className="min-h-[46px] px-3.5 text-[14px]"
              >
                Буря
              </CockpitButton>
            </div>

            {/* Gentle Solar Battery (warm amber during "Сберегающий сон", never alarming red!) */}
            <div className="cockpit-tile flex items-center gap-2.5 rounded-[14px] px-3 py-1.5">
              {state.isSleeping ? (
                <Moon size={18} className="shrink-0 text-[#FFD166]" />
              ) : (
                <BatteryCharging size={18} className="shrink-0" style={{ color: batteryColor }} />
              )}
              <div className="min-w-[116px] flex-1">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span style={{ color: batteryColor }}>
                    {state.isSleeping ? 'Сберегающий сон' : isStorm ? 'Пыль на панели' : 'Зарядка'}
                  </span>
                  <span className="tabular-nums text-[#F4F7FC]">{batteryRounded}%</span>
                </div>
                <div className="mt-1 h-[6px] w-full overflow-hidden rounded-full bg-[#0B1128]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${batteryRounded}%`, backgroundColor: batteryColor }}
                  />
                </div>
              </div>
            </div>
          </GlassPanel>
        </div>
      </div>

      {/* Bottom Right: Composition pill + 3 Large Tactile Action Buttons */}
      <div className="pointer-events-none flex flex-col items-end gap-2.5 pb-1">
        <AnimatePresence>
          {state.showCompositionPanel && lastSpot && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto cockpit-elevated flex max-w-[330px] items-center gap-3 rounded-[20px] px-4 py-3"
              style={{ borderColor: `${lastSpot.glowHex}77` }}
            >
              <span
                className="h-[34px] w-[34px] shrink-0 rounded-full border border-white/40"
                style={{ backgroundColor: lastSpot.colorHex }}
              />
              <div className="leading-tight">
                <div className="font-display text-[15px] font-bold text-[#F4F7FC]">
                  {lastSpot.shortMineral}
                </div>
                <div className="mt-0.5 text-[12px] font-medium text-[#DCE6F7]">
                  {lastSpot.discoverySummary}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2.5">
          <CockpitButton
            variant="branch"
            branchColor="#5BE8FF"
            size="md"
            sfxId={null}
            icon={<Crosshair size={20} strokeWidth={2.4} />}
            onClick={() => dispatchToolAction('laser')}
            className="min-h-[60px]"
          >
            ЛАЗЕР
          </CockpitButton>
          <CockpitButton
            variant="branch"
            branchColor="#2EE6A6"
            size="md"
            sfxId={null}
            icon={<Radar size={20} strokeWidth={2.4} />}
            onClick={() => dispatchToolAction('drill')}
            className="min-h-[60px]"
          >
            БУР / РАДАР
          </CockpitButton>
          <CockpitButton
            variant="secondary"
            active={state.showCompositionPanel}
            size="md"
            sfxId="ui_tap"
            icon={<FlaskConical size={20} strokeWidth={2.3} />}
            onClick={() => {
              if (!lastSpot) {
                api.sayOrbi(
                  'Сначала проверь любой камень лазером или радаром — и здесь появится его состав!',
                  'curious'
                );
                return;
              }
              patchLabState({ showCompositionPanel: !state.showCompositionPanel });
            }}
            className="min-h-[60px]"
          >
            {lastSpot ? lastSpot.shortMineral : 'СОСТАВ'}
          </CockpitButton>
        </div>
      </div>

      {/* Orbi Companion Widget */}
      <OrbiWidget
        bodyId="mars"
        onTapHint={handleOrbiTap}
        reducedMotion={api.reducedMotion}
      />
    </div>
  );
}

export default MarsLabHud;
