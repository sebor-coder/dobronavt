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
import { SolarMapScene } from '@/engine/SolarMapScene';
import { ObjectInspectScene, requestInspectZoom } from '@/engine/ObjectInspectScene';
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

export function App() {
  const activeView = useAppStore((s) => s.activeView);
  const selectedBodyId = useAppStore((s) => s.selectedBodyId);
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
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

  const goToMap = useAppStore((s) => s.goToMap);
  const openObject = useAppStore((s) => s.openObject);
  const openLogbook = useAppStore((s) => s.openLogbook);
  const setCutawayOpen = useAppStore((s) => s.setCutawayOpen);
  const setPortrait = useAppStore((s) => s.setPortrait);
  const closeParentCenter = useAppStore((s) => s.closeParentCenter);
  const setRestRitualPhase = useAppStore((s) => s.setRestRitualPhase);
  const markRestWarningShown = useAppStore((s) => s.markRestWarningShown);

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
      awardStamp: (stampId) => useAppStore.getState().awardStamp(body.id, stampId),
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
      if (e.touches.length > 1) e.preventDefault();
    };
    document.addEventListener('touchmove', preventBounceMove, { passive: false });

    const checkOrientation = () => {
      const mq = window.matchMedia?.('(orientation: portrait)');
      const portrait = mq ? mq.matches : window.innerHeight > window.innerWidth;
      setPortrait(portrait);
    };
    checkOrientation();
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
        selectedBodyId === 'mars'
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
      if (state.activityBusy || state.activeView === 'parent' || state.activeView === 'onboarding') {
        return;
      }
      const elapsed = Date.now() - sessionStartedAt;
      const limitMs = gentleBreakMinutes * 60_000 + sessionBonusMs;
      const warnMs = Math.max(60_000, limitMs - 2 * 60_000);

      if (elapsed >= limitMs && state.restRitualPhase !== 'choose_discovery') {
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

  // Apply deferred Service Worker update calmly only when sitting on Map
  useEffect(() => {
    if (swUpdateReady && activeView === 'map' && !activityBusy) {
      window.location.reload();
    }
  }, [swUpdateReady, activeView, activityBusy]);

  const paused = isPortrait || activeView === 'parent';
  const showSolarMap =
    activeView === 'onboarding' ||
    activeView === 'map' ||
    activeView === 'logbook' ||
    activeView === 'hyperjump' ||
    activeView === 'parent';

  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'never'}>
        {/* Single shared WebGL Canvas for the entire app */}
        <SpaceCanvas className="canvas-layer fixed inset-0 h-full w-full select-none">
          <SolarMapScene paused={paused || !showSolarMap} visible={showSolarMap} />

          {activeView === 'object' && selectedBodyId && (
            <ObjectInspectScene bodyId={selectedBodyId} paused={paused} />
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
          />
        )}

        {(activeView === 'object' || activeView === 'lab') &&
          selectedBody &&
          isFactOverlayOpen && <FactCardOverlay body={selectedBody} />}

        {activeView === 'lab' && activeLazyLab && labApi && (
          <Suspense fallback={null}>
            <activeLazyLab.Hud
              api={labApi}
              labState={currentLabState}
              patchLabState={patchLabState}
              onExitToMap={goToMap}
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
