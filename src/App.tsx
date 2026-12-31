import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import { MotionConfig } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { getCelestialBody } from '@/data/celestial';
import { SpaceCanvas } from '@/engine/SpaceCanvas';
import { DeepSpaceMapScene } from '@/engine/DeepSpaceMapScene';
import { SolarMapScene } from '@/engine/SolarMapScene';
import { ObjectInspectScene, requestInspectZoom } from '@/engine/ObjectInspectScene';
import { resetMarsLiveTelemetry } from '@/labs/mars/MarsLabScene';
import { getMiniLabModule } from '@/labs/registry';
import { useAppStore } from '@/store/useAppStore';
import type { MiniLabHudProps, MiniLabRuntimeApi, MiniLabSceneProps } from '@/types';
import { MapHud, ObjectInspectHud } from '@/ui/hud';
import { LogbookView } from '@/ui/logbook';
import {
  FactCardOverlay,
  HyperjumpTeaser,
  OnboardingScreen,
  PortraitGuard,
  SolarRechargeModal,
  StampCelebration,
} from '@/ui/overlays';
import { DadCenterView, ParentalGateModal } from '@/ui/parent';
import { OrbiAvatar } from '@/ui/orbi';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Dobronavt render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 flex flex-col items-center justify-center gap-5 p-8 text-center"
          style={{ backgroundColor: '#0B1128' }}
        >
          <OrbiAvatar mood="thinking" variant="full" size={180} />
          <h1 className="font-display text-3xl font-bold text-[#F4F7FC]">
            Орби перезагружает борткомпьютер
          </h1>
          <p className="max-w-md text-lg text-[#B8C6E0]">
            Не переживай, Капитан — все штампы и открытия надёжно сохранены!
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[64px] rounded-2xl bg-[#F5A623] px-8 font-display text-lg font-bold text-[#131926] shadow-lg active:scale-95"
          >
            Вернуться в космос
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function useReducedMotionPreference(): boolean {
  const override = useAppStore((s) => s.settings.reducedMotionOverride);
  const [sysReduced, setSysReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setSysReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  if (override === 'on') return true;
  if (override === 'off') return false;
  return sysReduced;
}

// Module-level deduplicator so remounting OrbiWidget across view switches NEVER replays old speech!
let lastSpokenBubbleId: string | null = null;

function OrbiAudioCoordinator() {
  const orbiBubble = useAppStore((s) => s.orbiBubble);
  const activeView = useAppStore((s) => s.activeView);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
  const parentalGateOpen = useAppStore((s) => s.parentalGateOpen);
  const isPortrait = useAppStore((s) => s.isPortrait);
  const restRitualPhase = useAppStore((s) => s.restRitualPhase);

  const prevViewRef = useRef(activeView);

  useEffect(() => {
    const viewChanged = prevViewRef.current !== activeView;
    prevViewRef.current = activeView;

    const blocked =
      isPortrait ||
      parentalGateOpen ||
      activeView === 'parent' ||
      restRitualPhase === 'choose_discovery' ||
      restRitualPhase === 'sleeping';

    if (blocked) {
      audioEngine.stopVoice();
      return;
    }

    if (viewChanged && !orbiBubble && !isFactOverlayOpen) {
      audioEngine.stopVoice();
    }
  }, [activeView, isPortrait, parentalGateOpen, restRitualPhase, orbiBubble, isFactOverlayOpen]);

  useEffect(() => {
    if (!orbiBubble) return;
    if (lastSpokenBubbleId === orbiBubble.id) return;

    const blocked =
      isFactOverlayOpen ||
      isPortrait ||
      parentalGateOpen ||
      activeView === 'parent' ||
      restRitualPhase === 'choose_discovery' ||
      restRitualPhase === 'sleeping';
    if (blocked) return;

    if (orbiBubble.voiceId) {
      lastSpokenBubbleId = orbiBubble.id;
      const useChirp = orbiBubble.mood === 'happy' || orbiBubble.mood === 'amazed';
      void audioEngine.playOrbiVoice(orbiBubble.voiceId, orbiBubble.mood, undefined, {
        manual: false,
        skipChirp: !useChirp,
      });
      return;
    }

    if (orbiBubble.audioUrl) {
      lastSpokenBubbleId = orbiBubble.id;
      void audioEngine.playOrbiVoiceByUrl(orbiBubble.audioUrl, orbiBubble.id);
    }
  }, [orbiBubble, isFactOverlayOpen, isPortrait, parentalGateOpen, activeView, restRitualPhase]);

  return null;
}

export function App() {
  const activeView = useAppStore((s) => s.activeView);
  const selectedBodyId = useAppStore((s) => s.selectedBodyId);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
  const factOverlayTabIndex = useAppStore((s) => s.factOverlayTabIndex);
  const isCutawayOpen = useAppStore((s) => s.isCutawayOpen);
  const isPortrait = useAppStore((s) => s.isPortrait);
  const captainName = useAppStore((s) => s.profile.captainName) || 'Исследователь';
  const droidName = useAppStore((s) => s.profile.droidName) || 'Орби';
  const gentleBreakMinutes = useAppStore((s) => s.settings.gentleBreakMinutes);
  const restRitualPhase = useAppStore((s) => s.restRitualPhase);
  const restWarningShown = useAppStore((s) => s.restWarningShown);
  const sessionStartedAt = useAppStore((s) => s.sessionStartedAt);
  const sessionBonusMs = useAppStore((s) => s.sessionBonusMs);
  const activityBusy = useAppStore((s) => s.activityBusy);
  const swUpdateReady = useAppStore((s) => s.swUpdateReady);
  const rewardQueueLength = useAppStore((s) => s.rewardQueue.length);
  const parentalGateOpen = useAppStore((s) => s.parentalGateOpen);
  const labResetEpoch = useAppStore((s) => s.labResetEpoch);

  const goToMap = useAppStore((s) => s.goToMap);
  const openHyperjump = useAppStore((s) => s.openHyperjump);
  const openObject = useAppStore((s) => s.openObject);
  const openLogbook = useAppStore((s) => s.openLogbook);
  const setCutawayOpen = useAppStore((s) => s.setCutawayOpen);
  const setPortrait = useAppStore((s) => s.setPortrait);
  const closeParentCenter = useAppStore((s) => s.closeParentCenter);
  const setRestRitualPhase = useAppStore((s) => s.setRestRitualPhase);
  const markRestWarningShown = useAppStore((s) => s.markRestWarningShown);

  const [inspectSpinBoost, setInspectSpinBoost] = useState(false);
  const [inspectWonderNonce, setInspectWonderNonce] = useState(0);

  useEffect(() => {
    setInspectSpinBoost(false);
  }, [selectedBodyId, activeView]);

  const handleTriggerWonder = useCallback(() => {
    if (!selectedBodyId) return;
    audioEngine.unlock();
    audioEngine.playSfx('layer_ping');
    setInspectWonderNonce((n) => n + 1);
    const key = `inspect_wonder_${selectedBodyId}`;
    const msgMap: Record<string, string> = {
      sun: 'Вспышка на Солнце! Оно греет все планеты вокруг!',
      mercury: 'У Меркурия нет воздуха — днём пекло, а ночью мороз!',
      venus: 'Облака Венеры раскрылись! Там спрятаны тысячи вулканов!',
      'earth-iss': 'Смотри, полярное сияние! Атмосфера Земли защищает нас от космоса!',
      moon: 'Луна управляет приливами океанов на Земле! Нажми ещё раз!',
      mars: 'Пылевой вихрь на Марсе! Вся планета рыжая из-за ржавой пыли!',
      jupiter: 'Гигантская молния! Внутри Юпитера поместится больше тысячи наших Земель!',
      saturn: 'Блеск! Кольца Сатурна состоят из миллионов летающих льдинок!',
      uranus: 'Уран катится на боку! Его кольца стоят почти вертикально!',
      neptune: 'Ух, какой ураган! На Нептуне ветер быстрее самолёта!',
      'black-hole': 'Ого! Притяжение чёрной дыры настолько сильное, что она гнёт даже лучи света!',
      nebula: 'Облако засияло! Внутри туманностей прямо сейчас рождаются новые звёзды!',
      exoplanet: 'У других звёзд тысячи далёких планет — давай создадим свою!',
      galaxy: 'В одной галактике миллиарды звёзд! Наш Млечный Путь тоже такой огромный!',
    };
    useAppStore.getState().sayOrbi(msgMap[selectedBodyId] ?? 'Ух ты!', 'amazed', key);
  }, [selectedBodyId]);

  const reducedMotion = useReducedMotionPreference();
  const selectedBody = getCelestialBody(selectedBodyId);
  const activeLabModule =
    activeView === 'lab' && selectedBodyId ? getMiniLabModule(selectedBodyId) : undefined;

  // Per-lab shared state (between 3D lab scene & 2D lab HUD)
  const [labStates, setLabStates] = useState<Record<string, Record<string, unknown>>>({});
  const patchLabState = useCallback(
    (partial: Record<string, unknown>) => {
      if (!selectedBodyId) return;
      setLabStates((prev) => ({
        ...prev,
        [selectedBodyId]: {
          ...(activeLabModule?.initialState ?? {}),
          ...(prev[selectedBodyId] ?? {}),
          ...partial,
        },
      }));
    },
    [selectedBodyId, activeLabModule]
  );

  // Reset all labStates & live rover telemetry on full reset or backup import
  const lastResetEpochRef = useRef(labResetEpoch);
  useEffect(() => {
    if (lastResetEpochRef.current === labResetEpoch) return;
    lastResetEpochRef.current = labResetEpoch;
    setLabStates({});
    resetMarsLiveTelemetry();
  }, [labResetEpoch]);

  // Clear transient in-flight flags when leaving any lab (prevents Earth softlock & Moon ghost runs!)
  const prevViewRef = useRef(activeView);
  const prevBodyRef = useRef(selectedBodyId);
  useEffect(() => {
    const wasLab = prevViewRef.current === 'lab';
    const leftLab = wasLab && (activeView !== 'lab' || prevBodyRef.current !== selectedBodyId);
    if (leftLab && prevBodyRef.current) {
      const exitedBodyId = prevBodyRef.current;
      useAppStore.getState().setActivityBusy(false);
      setLabStates((prev) => {
        const cur = prev[exitedBodyId];
        if (!cur) return prev;
        if (exitedBodyId === 'earth-iss') {
          return {
            ...prev,
            [exitedBodyId]: {
              ...cur,
              phase: 'build',
              lastOutcome: null,
              lastWhatIfFlags: [],
            },
          };
        }
        if (exitedBodyId === 'moon') {
          return {
            ...prev,
            [exitedBodyId]: {
              ...cur,
              dropRunning: false,
              dropDone: false,
              jumpRunning: false,
              probeRunning: false,
            },
          };
        }
        if (exitedBodyId === 'mars') {
          return {
            ...prev,
            [exitedBodyId]: {
              ...cur,
              pendingAction: null,
            },
          };
        }
        return prev;
      });
    }
    prevViewRef.current = activeView;
    prevBodyRef.current = selectedBodyId;
  }, [activeView, selectedBodyId]);

  const currentLabState = useMemo(() => {
    if (!selectedBodyId) return {};
    return {
      ...(activeLabModule?.initialState ?? {}),
      ...(labStates[selectedBodyId] ?? {}),
    };
  }, [selectedBodyId, activeLabModule, labStates]);

  // Lazy lab component cache keyed by bodyId
  const lazyCacheRef = useRef<
    Record<
      string,
      {
        Scene: ComponentType<MiniLabSceneProps>;
        Hud: ComponentType<MiniLabHudProps>;
      }
    >
  >({});

  const activeLazyLab = useMemo(() => {
    if (!activeLabModule) return null;
    const key = activeLabModule.id;
    if (!lazyCacheRef.current[key]) {
      lazyCacheRef.current[key] = {
        Scene: lazy(activeLabModule.loadScene),
        Hud: lazy(activeLabModule.loadHud),
      };
    }
    return lazyCacheRef.current[key];
  }, [activeLabModule]);

  // Build stable MiniLabRuntimeApi for active body
  const labApi = useMemo<MiniLabRuntimeApi | null>(() => {
    if (!selectedBody) return null;
    const body = selectedBody;
    return {
      body,
      captainName,
      droidName,
      reducedMotion,
      sayOrbi: (text, mood, voiceId, audioUrl) =>
        useAppStore.getState().sayOrbi(text, mood, voiceId, audioUrl),
      trackRadar: (event) =>
        useAppStore.getState().trackRadar({
          ...event,
          bodyId: body.id,
          branch: body.primaryBranch,
          secondaryBranch: body.secondaryBranch,
        }),
      awardStamp: (stampId, opts) => useAppStore.getState().awardStamp(body.id, stampId, opts),
      unlockFactCard: (cardId) => useAppStore.getState().unlockFactCard(body.id, cardId),
      updateRecord: (recordKey, value, mode) =>
        useAppStore.getState().updateRecord(body.id, recordKey, value, mode),
      addDailyDiscovery: (label, iconKey) =>
        useAppStore.getState().addDailyDiscovery(body.id, label, iconKey),
      playSfx: (sfxId) => audioEngine.playSfx(sfxId),
      setActivityBusy: (busy) => useAppStore.getState().setActivityBusy(busy),
    };
  }, [selectedBody, captainName, droidName, reducedMotion]);

  // iPadOS Safari protections: unlock audio, block pinch page zoom, handle orientation & visibility
  useEffect(() => {
    const onFirstPointer = () => {
      audioEngine.unlock();
      audioEngine.startAmbient();
    };
    window.addEventListener('pointerdown', onFirstPointer, { once: true, passive: true });

    const preventGesture = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('gestureend', preventGesture, { passive: false });

    const preventBounceMove = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.scroll-region')) return;
      if (target?.closest('.canvas-layer') || target?.closest('.game-slider')) return;
      if (target?.closest('input, textarea, select')) return;
      e.preventDefault();
    };
    document.addEventListener('touchmove', preventBounceMove, { passive: false });

    const mq = window.matchMedia?.('(orientation: portrait)');
    const checkOrientation = () => {
      const portrait = mq ? mq.matches : window.innerHeight > window.innerWidth;
      setPortrait(portrait);
    };
    checkOrientation();
    mq?.addEventListener('change', checkOrientation);
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    // Auto-exit Dad Center when app moves to background
    const onVisibility = () => {
      if (document.hidden && useAppStore.getState().activeView === 'parent') {
        closeParentCenter();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Ask browser politely for persistent local storage (non-blocking)
    navigator.storage?.persist?.().catch(() => {});

    return () => {
      window.removeEventListener('pointerdown', onFirstPointer);
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      document.removeEventListener('touchmove', preventBounceMove);
      mq?.removeEventListener('change', checkOrientation);
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [setPortrait, closeParentCenter]);

  // Sync ambient audio tint with active view / body
  useEffect(() => {
    if (restRitualPhase === 'sleeping') {
      audioEngine.setAmbientMood('sleep');
      return;
    }
    if ((activeView === 'object' || activeView === 'lab') && selectedBodyId) {
      if (
        selectedBodyId === 'earth-iss' ||
        selectedBodyId === 'moon' ||
        selectedBodyId === 'sun' ||
        selectedBodyId === 'mars' ||
        selectedBodyId === 'mercury' ||
        selectedBodyId === 'venus' ||
        selectedBodyId === 'jupiter' ||
        selectedBodyId === 'saturn' ||
        selectedBodyId === 'uranus' ||
        selectedBodyId === 'neptune' ||
        selectedBodyId === 'black-hole' ||
        selectedBodyId === 'nebula' ||
        selectedBodyId === 'exoplanet' ||
        selectedBodyId === 'galaxy'
      ) {
        audioEngine.setAmbientMood(selectedBodyId);
        return;
      }
    }
    audioEngine.setAmbientMood('map');
  }, [activeView, selectedBodyId, restRitualPhase]);

  // Gentle wrap-up ritual timer («Солнечная подзарядка Орби») — never interrupts active flight!
  useEffect(() => {
    if (!gentleBreakMinutes || activeView === 'onboarding' || activeView === 'parent') return;
    if (restRitualPhase === 'choose_discovery' || restRitualPhase === 'sleeping') return;

    const timer = window.setInterval(() => {
      const state = useAppStore.getState();
      if (
        state.activityBusy ||
        state.isPortrait ||
        state.isFactOverlayOpen ||
        state.rewardQueue.length > 0 ||
        state.activeView === 'parent' ||
        state.activeView === 'onboarding'
      ) {
        return;
      }
      const elapsed = Date.now() - sessionStartedAt;
      const limitMs = gentleBreakMinutes * 60_000 + sessionBonusMs;
      const warnMs = Math.max(60_000, limitMs - 2 * 60_000);

      if (elapsed >= limitMs && state.restRitualPhase !== 'choose_discovery') {
        audioEngine.stopVoice();
        setRestRitualPhase('choose_discovery');
      } else if (elapsed >= warnMs && !restWarningShown && state.restRitualPhase === 'inactive') {
        markRestWarningShown();
        setRestRitualPhase('warning');
      }
    }, 10_000);

    return () => window.clearInterval(timer);
  }, [
    gentleBreakMinutes,
    activeView,
    restRitualPhase,
    restWarningShown,
    sessionStartedAt,
    sessionBonusMs,
    setRestRitualPhase,
    markRestWarningShown,
  ]);

  // Apply deferred Service Worker update calmly ONLY when idle on Map with zero modals/speech
  useEffect(() => {
    if (
      swUpdateReady &&
      activeView === 'map' &&
      !activityBusy &&
      !parentalGateOpen &&
      rewardQueueLength === 0 &&
      restRitualPhase === 'inactive' &&
      !audioEngine.isOrbiSpeaking()
    ) {
      window.location.reload();
    }
  }, [swUpdateReady, activeView, activityBusy, parentalGateOpen, rewardQueueLength, restRitualPhase]);

  const paused = isPortrait || activeView === 'parent';
  const showSolarMap =
    activeView === 'onboarding' ||
    activeView === 'map' ||
    activeView === 'logbook' ||
    activeView === 'parent';
  const showDeepSpaceMap = activeView === 'hyperjump';
  const handleExitLabToHub =
    selectedBody?.mapZone === 'deep_space' ? openHyperjump : goToMap;

  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'never'}>
        {/* Global non-repeating Orbi audio coordinator */}
        <OrbiAudioCoordinator />

        {/* Single shared WebGL Canvas for the entire app */}
        <SpaceCanvas className="canvas-layer fixed inset-0 h-full w-full select-none">
          <SolarMapScene paused={paused || !showSolarMap} visible={showSolarMap} />
          <DeepSpaceMapScene paused={paused || !showDeepSpaceMap} visible={showDeepSpaceMap} />

          {activeView === 'object' && selectedBodyId && (
            <ObjectInspectScene
              bodyId={selectedBodyId}
              paused={paused}
              spinBoost={inspectSpinBoost}
              wonderPulseNonce={inspectWonderNonce}
              onDirectPlanetTap={handleTriggerWonder}
            />
          )}

          {activeView === 'lab' && activeLazyLab && labApi && (
            <Suspense fallback={null}>
              <activeLazyLab.Scene
                api={labApi}
                labState={currentLabState}
                patchLabState={patchLabState}
              />
            </Suspense>
          )}
        </SpaceCanvas>

        {/* 2D HUD & overlays */}
        {activeView === 'onboarding' && <OnboardingScreen />}

        {activeView === 'map' && <MapHud />}

        {activeView === 'object' && selectedBody && (
          <ObjectInspectHud
            body={selectedBody}
            onZoomDelta={(delta) => requestInspectZoom(delta)}
            spinBoost={inspectSpinBoost}
            onToggleSpinBoost={() => {
              audioEngine.unlock();
              audioEngine.playSfx('ui_toggle');
              setInspectSpinBoost((v) => !v);
            }}
            onTriggerWonder={handleTriggerWonder}
          />
        )}

        {(activeView === 'object' || activeView === 'lab') &&
          selectedBody &&
          isFactOverlayOpen && (
            <FactCardOverlay body={selectedBody} initialTabIndex={factOverlayTabIndex} />
          )}

        {activeView === 'lab' && activeLazyLab && labApi && (
          <Suspense
            fallback={
              <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
                <div className="cockpit-tile rounded-full px-5 py-2.5 font-display text-[16px] font-bold text-[#DCE8FA]">
                  Готовим лабораторию...
                </div>
              </div>
            }
          >
            <activeLazyLab.Hud
              api={labApi}
              labState={currentLabState}
              patchLabState={patchLabState}
              onExitToMap={handleExitLabToHub}
              onExitToObject={() => {
                if (selectedBodyId) openObject(selectedBodyId);
                else goToMap();
              }}
              onOpenLogbook={() => openLogbook('stamps')}
              onToggleCutaway={() => setCutawayOpen(!isCutawayOpen)}
              isCutawayOpen={isCutawayOpen}
            />
          </Suspense>
        )}

        {activeView === 'logbook' && <LogbookView />}
        {activeView === 'hyperjump' && <HyperjumpTeaser />}
        {activeView === 'parent' && <DadCenterView />}

        {/* Global overlays */}
        <StampCelebration />
        <ParentalGateModal />
        <SolarRechargeModal />
        {isPortrait && <PortraitGuard />}
      </MotionConfig>
    </AppErrorBoundary>
  );
}

export default App;
