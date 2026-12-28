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
import { CockpitButton, GlassPanel, MissionBanner } from '@/ui/components';
import { LabProgressBadge, TopBar, WorldModeDock } from '@/ui/hud';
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
  const arrivedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Speak clear 7yo mission line immediately on entering Mars rover lab
  useEffect(() => {
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    const line = getOrbiLine('mars_arrive');
    api.sayOrbi(line.text, line.mood, line.id);
  }, [api]);

  // Poll non-reactive telemetry gently so <Canvas> stays 100% isolated from HUD renders
  useEffect(() => {
    const id = window.setInterval(() => {
      setRoverDot((prev) => {
        if (
          Math.abs(prev.x - marsLiveTelemetry.x) < 0.02 &&
          Math.abs(prev.z - marsLiveTelemetry.z) < 0.02 &&
          prev.nearbySpotId === marsLiveTelemetry.nearbySpotId
        ) {
          return prev;
        }
        return {
          x: marsLiveTelemetry.x,
          z: marsLiveTelemetry.z,
          nearbySpotId: marsLiveTelemetry.nearbySpotId,
        };
      });
    }, 180);
    return () => window.clearInterval(id);
  }, []);

  // Gentle solar battery simulation (calm floor 22%, peaceful "сберегающий сон")
  useEffect(() => {
    const id = window.setInterval(() => {
      const appState = useAppStore.getState();
      if (
        document.hidden ||
        appState.isPortrait ||
        appState.isFactOverlayOpen ||
        appState.activeView !== 'lab' ||
        appState.restRitualPhase !== 'inactive'
      ) {
        return;
      }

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
            api.awardStamp('mars_b2', { delayMs: 700 });
            const wakeLine = getOrbiLine('mars_wake');
            api.sayOrbi(wakeLine.text, wakeLine.mood, wakeLine.id);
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
      // If rover is sleeping, wait silently so mars_wake plays cleanly without interruption
      if (!state.isSleeping) {
        const line = getOrbiLine('mars_clear');
        api.sayOrbi(line.text, line.mood, line.id);
      }
    }
  };

  const pickTargetSpot = (preferredTool: MarsToolKind): MarsSpotId => {
    const unscanned = MARS_DISCOVERY_SPOTS.filter((s) => !state.scannedSpotIds.includes(s.id));

    if (preferredTool === 'drill') {
      // Water Radar ("РАДАР ВОДЫ") always guides Captain straight to ancient water / clay clues first!
      const waterSpots = unscanned.filter(
        (s) => s.id === 'ancient_ice' || s.id === 'clay_pebble'
      );
      const pool =
        waterSpots.length > 0
          ? waterSpots
          : unscanned.filter((s) => s.bestTool === 'drill').length > 0
            ? unscanned.filter((s) => s.bestTool === 'drill')
            : unscanned;
      if (pool.length > 0) {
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
      return 'ancient_ice';
    }

    // Laser prefers an unscanned nearby laser-spot first, then nearest matching unscanned spot
    if (roverDot.nearbySpotId) {
      const nearby = MARS_DISCOVERY_SPOTS.find((s) => s.id === roverDot.nearbySpotId);
      if (
        nearby &&
        !state.scannedSpotIds.includes(nearby.id) &&
        nearby.bestTool === 'laser'
      ) {
        return nearby.id;
      }
    }
    if (unscanned.length > 0) {
      const matchingTool = unscanned.filter((s) => s.bestTool === 'laser');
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
    return roverDot.nearbySpotId ?? state.lastScannedSpotId ?? 'ancient_ice';
  };

  const dispatchToolAction = (tool: MarsToolKind) => {
    if (state.isSleeping) {
      const line = getOrbiLine('mars_sleep_tap');
      api.sayOrbi(line.text, line.mood, line.id);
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

  const hasCoreStamp = earnedStamps.includes('mars_core');

  const lastSpot = state.lastScannedSpotId
    ? MARS_DISCOVERY_SPOTS.find((s) => s.id === state.lastScannedSpotId) ?? null
    : null;

  const isStorm = state.weather === 'storm';
  const batteryRounded = Math.round(state.batteryPct);
  const batteryColor = state.isSleeping ? '#FFD166' : isStorm ? '#FFB36B' : '#2EE6A6';

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Unified Header: Row 1 TopBar + LabProgressBadge, Row 2 WorldModeDock, Row 3 MissionBanner */}
      <div className="flex flex-col gap-2">
        {/* Row 1 */}
        <div className="flex items-center justify-between gap-2">
          <TopBar
            mode="lab"
            title="Кратер Езеро"
            backLabel="В космос"
            onBack={onExitToMap}
            showGear={false}
          />
          <LabProgressBadge body={MARS_SPEC} />
        </div>

        {/* Row 2: Always-visible unified compact WorldModeDock */}
        <div className="flex items-center justify-end gap-2">
          <WorldModeDock body={MARS_SPEC} activeMode="lab" compact />
        </div>

        {/* Row 3: MissionBanner strictly below WorldModeDock */}
        <MissionBanner
          done={hasCoreStamp}
          text={
            hasCoreStamp
              ? 'Отлично! Следы древней воды найдены! Попробуй ещё «Бурю»!'
              : 'Найди следы древней воды в светлом русле: нажми на камень или жми «РАДАР ВОДЫ»!'
          }
        />

        {/* Open-center left & right floating instrument clusters */}
        <div className="pointer-events-none flex items-start justify-between gap-3">
          {/* LEFT: Compact SVG Radar Locator */}
          <div className="pointer-events-auto flex flex-col gap-2">
            <GlassPanel variant="glass" padding="sm" className="flex items-center gap-3 rounded-[20px]">
              <div className="relative h-[78px] w-[78px] shrink-0 overflow-hidden rounded-[14px] border border-[#38D9F5]/35 bg-[#0F182D]">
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
                <div className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.04em] text-[#6CEBFF]">
                  <Radar size={14} />
                  <span>Радар</span>
                </div>
                <div className="tabular-nums font-display text-[22px] font-bold text-[#F4F7FC]">
                  {state.scannedSpotIds.length}/5
                </div>
                <div className="text-[12px] font-semibold text-[#B8C6E0]">
                  Нажми на камень
                </div>
              </div>
            </GlassPanel>
          </div>

          {/* RIGHT: Weather Toggle + Gentle Solar Battery Meter */}
          <GlassPanel variant="glass" padding="sm" className="pointer-events-auto flex flex-col gap-2 rounded-[20px]">
            <div className="flex items-center gap-1.5">
              <CockpitButton
                size="sm"
                variant={!isStorm ? 'primary' : 'ghost'}
                active={!isStorm}
                sfxId={null}
                icon={<CloudSun size={18} />}
                onClick={() => handleWeatherChange('clear')}
                className="min-h-[48px] px-3.5 text-[14px]"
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
                className="min-h-[48px] px-3.5 text-[14px]"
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
              <div className="min-w-[128px] flex-1">
                <div className="flex items-center justify-between gap-2 text-[12px] font-bold">
                  <span style={{ color: batteryColor }}>
                    {state.isSleeping ? 'Тихий сон' : isStorm ? 'Пыль на крыльях' : 'Зарядка'}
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
                <div className="mt-0.5 text-[13px] font-medium text-[#DCE6F7]">
                  {lastSpot.discoverySummary}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2.5">
          <CockpitButton
            variant={hasCoreStamp ? 'primary' : 'branch'}
            branchColor={hasCoreStamp ? undefined : '#5BE8FF'}
            size="md"
            sfxId={null}
            icon={<Crosshair size={20} strokeWidth={2.4} />}
            onClick={() => dispatchToolAction('laser')}
            className="min-h-[60px]"
          >
            ЛАЗЕР
          </CockpitButton>
          <CockpitButton
            variant={!hasCoreStamp ? 'primary' : 'branch'}
            branchColor={!hasCoreStamp ? undefined : '#2EE6A6'}
            size="md"
            sfxId={null}
            icon={<Radar size={20} strokeWidth={2.4} />}
            onClick={() => dispatchToolAction('drill')}
            className="min-h-[60px]"
          >
            РАДАР ВОДЫ
          </CockpitButton>
          <CockpitButton
            variant="secondary"
            active={state.showCompositionPanel}
            size="md"
            sfxId="ui_tap"
            icon={<FlaskConical size={20} strokeWidth={2.3} />}
            onClick={() => {
              if (!lastSpot) {
                const line = getOrbiLine('mars_need_scan');
                api.sayOrbi(line.text, line.mood, line.id);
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
