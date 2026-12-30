import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { CELESTIAL_BY_ID, HYPERJUMP_REQUIRED_CORES, SOLAR_SYSTEM_BODY_IDS } from '@/data/celestial';
import { formatCaptainText } from '@/utils/textTemplate';
import type {
  ActiveView,
  CaptainProfile,
  DadMessageSpec,
  DailyDiscoveryItem,
  DroidNameOption,
  InterestBranch,
  LogbookEntry,
  LogbookTab,
  OrbiMood,
  ParentSettings,
  RadarEventInput,
  RestRitualPhase,
} from '@/types';
import type { PersistedAppData } from './backup';
import { applyRadarEvent, createInitialRadarState } from './radarEngine';
import { safeLocalStorage } from './safeStorage';

export const CURRENT_STORE_VERSION = 1;
export const APP_VERSION = '0.5.0';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createInitialSettings(): ParentSettings {
  return {
    gentleBreakMinutes: 15,
    audio: {
      masterMuted: false,
      sfxVolume: 0.78,
      ambientVolume: 0.32,
      voiceVolume: 0.9,
      textOnlyMode: false,
    },
    pwaCacheMode: 'wifi_first',
    reducedMotionOverride: 'system',
    lowPowerGraphics: false,
    showHyperjumpProgress: true,
    parentalGateVersion: 1,
  };
}

export function createInitialProfile(): CaptainProfile {
  return {
    captainName: '',
    droidName: 'Орби',
    createdAt: new Date().toISOString(),
    onboardingSeen: false,
    rankTitle: 'Капитан',
  };
}

function createEmptyLogbookEntry(bodyId: string): LogbookEntry {
  const now = new Date().toISOString();
  return {
    bodyId,
    firstVisitedAt: now,
    lastVisitedAt: now,
    visitCount: 0,
    earnedStampIds: [],
    unlockedFactCardIds: [],
    deepCardOpened: false,
    inspectedLayerIds: [],
    discoveredWhatIfIds: [],
    records: {},
  };
}

export function createInitialPersistedState(): PersistedAppData {
  const sessionId = makeId('s');
  return {
    profile: createInitialProfile(),
    logbook: {},
    interestRadar: createInitialRadarState(sessionId),
    settings: createInitialSettings(),
    dadMessages: [],
    dailyDiscoveries: [],
    selectedDailyDiscoveryId: null,
  };
}

export interface OrbiBubbleState {
  id: string;
  text: string;
  mood: OrbiMood;
  voiceId?: string;
  audioUrl?: string;
  timestamp: number;
}

export interface RewardNotification {
  id: string;
  bodyId: string;
  stampId: string;
  title: string;
  description: string;
  kind: 'core' | 'bonus';
  branch: InterestBranch;
  extraBonusTitle?: string;
  queuedAt: number;
  showAfterAt: number;
}

export type StampCelebrationState = RewardNotification;

export interface AppStoreState extends PersistedAppData {
  // Ephemeral UI / session state (not persisted)
  sessionId: string;
  visitToken: string;
  visitedBodyIdsThisSession: string[];
  activeView: ActiveView;
  selectedBodyId: string | null;
  isCutawayOpen: boolean;
  selectedLayerId: string | null;
  isFactOverlayOpen: boolean;
  factOverlayTabIndex: number;
  factOverlayReturnToLogbook: boolean;
  activeLogbookTab: LogbookTab;
  orbiBubble: OrbiBubbleState | null;
  rewardQueue: RewardNotification[];
  hyperjumpCelebrationPending: boolean;
  labResetEpoch: number;
  restRitualPhase: RestRitualPhase;
  restWarningShown: boolean;
  sessionStartedAt: number;
  sessionBonusMs: number;
  activityBusy: boolean;
  isPortrait: boolean;
  hasRotatedMap: boolean;
  hasRotatedPlanet: Record<string, boolean>;
  parentalGateOpen: boolean;
  swUpdateReady: boolean;

  // Profile & navigation actions
  completeOnboarding: (captainName: string) => void;
  setCaptainName: (name: string) => void;
  setDroidName: (droid: DroidNameOption) => void;
  goToMap: () => void;
  openObject: (bodyId: string, opts?: { silent?: boolean }) => void;
  openLab: (bodyId?: string) => void;
  openLogbook: (tab?: LogbookTab) => void;
  openHyperjump: () => void;
  openFactCard: (bodyId: string, tabIndex: number, fromLogbook?: boolean) => void;
  openParentalGate: (open: boolean) => void;
  openParentCenter: () => void;
  closeParentCenter: () => void;
  setCutawayOpen: (open: boolean) => void;
  selectLayer: (layerId: string | null, bodyId?: string) => void;
  setFactOverlayOpen: (open: boolean, tabIndex?: number) => void;
  setLogbookTab: (tab: LogbookTab) => void;
  markMapRotated: () => void;
  markPlanetRotated: (bodyId: string) => void;
  setPortrait: (portrait: boolean) => void;
  setActivityBusy: (busy: boolean) => void;
  setSwUpdateReady: (ready: boolean) => void;

  // Orbi & audio/celebrations
  sayOrbi: (text: string, mood?: OrbiMood, voiceId?: string, audioUrl?: string) => void;
  clearOrbiBubble: () => void;
  dismissStampCelebration: (id?: string) => void;
  clearHyperjumpCelebration: () => void;

  // Progression, records & Radar
  trackRadar: (event: RadarEventInput) => void;
  awardStamp: (bodyId: string, stampId: string, opts?: { delayMs?: number }) => void;
  unlockFactCard: (bodyId: string, cardId: string) => void;
  markDeepCardOpened: (bodyId: string, dwellMs: number) => void;
  recordWhatIf: (bodyId: string, scenarioId: string) => void;
  updateRecord: (
    bodyId: string,
    recordKey: string,
    value: number | string,
    mode?: 'max' | 'min' | 'set'
  ) => void;
  addDailyDiscovery: (bodyId: string, label: string, iconKey: string) => void;
  selectDailyDiscovery: (id: string) => void;

  // Rest ritual (Solar Recharge)
  setRestRitualPhase: (phase: RestRitualPhase) => void;
  extendSessionMinutes: (minutes: number) => void;
  finishRestRitual: () => void;
  markRestWarningShown: () => void;

  // Dad center & settings
  updateSettings: (partial: Partial<ParentSettings>) => void;
  updateAudioSettings: (partial: Partial<ParentSettings['audio']>) => void;
  toggleMasterMute: () => void;
  addDadConfirmedSpark: (branch: InterestBranch, note?: string) => void;
  addDadMessage: (msg: DadMessageSpec) => void;
  markDadMessageListened: (id: string) => void;
  removeDadMessage: (id: string) => void;
  importBackupData: (data: PersistedAppData) => void;
  resetAllProgress: () => void;
}

function countCoreStamps(logbook: Record<string, LogbookEntry>): number {
  let count = 0;
  for (const bodyId of SOLAR_SYSTEM_BODY_IDS) {
    const coreId = `${bodyId}_core`;
    if (logbook[bodyId]?.earnedStampIds.includes(coreId)) {
      count += 1;
    }
  }
  return count;
}

const initialSessionId = makeId('s');
const initialPersisted = createInitialPersistedState();
initialPersisted.interestRadar = createInitialRadarState(initialSessionId);

export const useAppStore = create<AppStoreState>()(
  persist(
    (set, get) => ({
      ...initialPersisted,

      sessionId: initialSessionId,
      visitToken: makeId('v'),
      visitedBodyIdsThisSession: [],
      activeView: 'onboarding',
      selectedBodyId: null,
      isCutawayOpen: false,
      selectedLayerId: null,
      isFactOverlayOpen: false,
      factOverlayTabIndex: 0,
      factOverlayReturnToLogbook: false,
      activeLogbookTab: 'stamps',
      orbiBubble: null,
      rewardQueue: [],
      hyperjumpCelebrationPending: false,
      labResetEpoch: 0,
      restRitualPhase: 'inactive',
      restWarningShown: false,
      sessionStartedAt: Date.now(),
      sessionBonusMs: 0,
      activityBusy: false,
      isPortrait: false,
      hasRotatedMap: false,
      hasRotatedPlanet: {},
      parentalGateOpen: false,
      swUpdateReady: false,

      completeOnboarding: (rawName) => {
        const clean = rawName.trim().slice(0, 16) || 'Исследователь';
        set((s) => ({
          profile: {
            ...s.profile,
            captainName: clean,
            onboardingSeen: true,
          },
          activeView: 'map',
          orbiBubble: {
            id: makeId('orb'),
            text: formatCaptainText(
              'Погнали, {captainName}! Вся Солнечная система открыта — жми на любую планету!',
              clean,
              s.profile.droidName
            ),
            mood: 'happy',
            voiceId: 'map_welcome',
            timestamp: Date.now(),
          },
        }));
      },

      setCaptainName: (rawName) => {
        const clean = rawName.trim().slice(0, 16);
        if (!clean) return;
        set((s) => ({
          profile: { ...s.profile, captainName: clean },
        }));
      },

      setDroidName: (droidName) => {
        set((s) => ({
          profile: { ...s.profile, droidName },
        }));
      },

      goToMap: () => {
        set({
          activeView: 'map',
          isCutawayOpen: false,
          selectedLayerId: null,
          isFactOverlayOpen: false,
          factOverlayReturnToLogbook: false,
          orbiBubble: null,
          activityBusy: false,
          parentalGateOpen: false,
        });
      },

      openObject: (bodyId, opts) => {
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return;
        const s = get();
        const comingFromSameLab = s.activeView === 'lab' && s.selectedBodyId === bodyId;
        const nextBubble = opts?.silent
          ? null
          : {
              id: makeId('orb'),
              text: formatCaptainText(body.orbiHook, s.profile.captainName, s.profile.droidName),
              mood: 'curious' as const,
              voiceId: `${bodyId.replace('-iss', '')}_hook`,
              timestamp: Date.now(),
            };

        // Do not double-count visitCount or voluntary_revisit when toggling Lab -> Planet on same body
        if (comingFromSameLab) {
          set({
            activeView: 'object',
            selectedBodyId: bodyId,
            isCutawayOpen: false,
            selectedLayerId: null,
            isFactOverlayOpen: false,
            factOverlayReturnToLogbook: false,
            activityBusy: false,
            orbiBubble: nextBubble,
          });
          return;
        }

        const now = new Date().toISOString();
        const prevEntry = s.logbook[bodyId] ?? createEmptyLogbookEntry(bodyId);
        const alreadyCore = prevEntry.earnedStampIds.includes(`${bodyId}_core`);
        const visitedOther =
          s.visitedBodyIdsThisSession.length > 0 &&
          s.visitedBodyIdsThisSession[s.visitedBodyIdsThisSession.length - 1] !== bodyId;
        const isVoluntaryRevisit = alreadyCore && (prevEntry.visitCount >= 1 || visitedOther);

        const visitToken = makeId('v');
        let nextRadar = applyRadarEvent(
          s.interestRadar,
          {
            type: 'object_open',
            bodyId,
            branch: body.primaryBranch,
            secondaryBranch: body.secondaryBranch,
          },
          s.sessionId,
          visitToken
        );

        if (isVoluntaryRevisit) {
          nextRadar = applyRadarEvent(
            nextRadar,
            {
              type: 'voluntary_revisit',
              bodyId,
              branch: body.primaryBranch,
            },
            s.sessionId,
            visitToken
          );
        }

        const updatedEntry: LogbookEntry = {
          ...prevEntry,
          lastVisitedAt: now,
          visitCount: prevEntry.visitCount + 1,
        };

        set({
          activeView: 'object',
          selectedBodyId: bodyId,
          visitToken,
          visitedBodyIdsThisSession: [...s.visitedBodyIdsThisSession, bodyId],
          isCutawayOpen: false,
          selectedLayerId: null,
          isFactOverlayOpen: false,
          factOverlayReturnToLogbook: false,
          activityBusy: false,
          logbook: { ...s.logbook, [bodyId]: updatedEntry },
          interestRadar: nextRadar,
          orbiBubble: nextBubble,
        });
      },

      openFactCard: (bodyId, tabIndex, fromLogbook = false) => {
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return;
        const clampedTab = Math.min(Math.max(0, tabIndex), body.factCards.length);
        set({
          activeView: 'object',
          selectedBodyId: bodyId,
          isCutawayOpen: false,
          selectedLayerId: null,
          isFactOverlayOpen: true,
          factOverlayTabIndex: clampedTab,
          factOverlayReturnToLogbook: fromLogbook,
          orbiBubble: null,
          activityBusy: false,
        });
      },

      openLab: (bodyId) => {
        const targetId = bodyId ?? get().selectedBodyId;
        if (!targetId || !CELESTIAL_BY_ID[targetId]) return;
        set({
          activeView: 'lab',
          selectedBodyId: targetId,
          isCutawayOpen: false,
          selectedLayerId: null,
          isFactOverlayOpen: false,
          factOverlayReturnToLogbook: false,
          orbiBubble: null,
          activityBusy: false,
        });
      },

      openLogbook: (tab) => {
        set((s) => ({
          activeView: 'logbook',
          activeLogbookTab: tab ?? s.activeLogbookTab,
          isFactOverlayOpen: false,
          factOverlayReturnToLogbook: false,
          isCutawayOpen: false,
          orbiBubble: null,
          activityBusy: false,
        }));
      },

      openHyperjump: () => {
        set({
          activeView: 'hyperjump',
          isFactOverlayOpen: false,
          factOverlayReturnToLogbook: false,
          isCutawayOpen: false,
          orbiBubble: null,
          activityBusy: false,
        });
      },

      openParentalGate: (open) => {
        set({ parentalGateOpen: open });
      },

      openParentCenter: () => {
        set({
          parentalGateOpen: false,
          activeView: 'parent',
          isFactOverlayOpen: false,
          factOverlayReturnToLogbook: false,
          isCutawayOpen: false,
          orbiBubble: null,
          activityBusy: false,
        });
      },

      closeParentCenter: () => {
        set({
          activeView: 'map',
          orbiBubble: null,
          parentalGateOpen: false,
        });
      },

      setCutawayOpen: (open) => {
        set({
          isCutawayOpen: open,
          selectedLayerId: open ? get().selectedLayerId : null,
        });
      },

      selectLayer: (layerId, bodyIdArg) => {
        const s = get();
        const bodyId = bodyIdArg ?? s.selectedBodyId;
        set({ selectedLayerId: layerId });
        if (!layerId || !bodyId) return;
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return;

        const prevEntry = s.logbook[bodyId] ?? createEmptyLogbookEntry(bodyId);
        const inspectedLayerIds = prevEntry.inspectedLayerIds.includes(layerId)
          ? prevEntry.inspectedLayerIds
          : [...prevEntry.inspectedLayerIds, layerId];

        const nextRadar = applyRadarEvent(
          s.interestRadar,
          {
            type: 'cutaway_layer_tap',
            bodyId,
            branch: body.primaryBranch,
            dedupeKey: layerId,
          },
          s.sessionId,
          s.visitToken
        );

        set({
          logbook: {
            ...s.logbook,
            [bodyId]: { ...prevEntry, inspectedLayerIds },
          },
          interestRadar: nextRadar,
        });
      },

      setFactOverlayOpen: (open, tabIndex) => {
        const s = get();
        if (!open && s.factOverlayReturnToLogbook) {
          set({
            isFactOverlayOpen: false,
            factOverlayReturnToLogbook: false,
            activeView: 'logbook',
            activeLogbookTab: 'cards',
          });
          return;
        }
        set({
          isFactOverlayOpen: open,
          ...(tabIndex !== undefined ? { factOverlayTabIndex: tabIndex } : {}),
        });
      },
      setLogbookTab: (tab) => set({ activeLogbookTab: tab }),

      markMapRotated: () => {
        if (get().hasRotatedMap) return;
        set({ hasRotatedMap: true });
      },

      markPlanetRotated: (bodyId) => {
        if (get().hasRotatedPlanet[bodyId]) return;
        set((s) => ({
          hasRotatedPlanet: { ...s.hasRotatedPlanet, [bodyId]: true },
        }));
      },

      setPortrait: (isPortrait) => set({ isPortrait }),
      setActivityBusy: (activityBusy) => set({ activityBusy }),
      setSwUpdateReady: (swUpdateReady) => set({ swUpdateReady }),

      sayOrbi: (text, mood = 'idle', voiceId, audioUrl) => {
        const s = get();
        set({
          orbiBubble: {
            id: makeId('orb'),
            text: formatCaptainText(text, s.profile.captainName, s.profile.droidName),
            mood,
            voiceId,
            audioUrl,
            timestamp: Date.now(),
          },
        });
      },

      clearOrbiBubble: () => set({ orbiBubble: null }),
      dismissStampCelebration: (id) =>
        set((s) => ({
          rewardQueue: id
            ? s.rewardQueue.filter((item) => item.id !== id)
            : s.rewardQueue.slice(1),
        })),
      clearHyperjumpCelebration: () => set({ hyperjumpCelebrationPending: false }),

      trackRadar: (event) => {
        const s = get();
        const nextRadar = applyRadarEvent(s.interestRadar, event, s.sessionId, s.visitToken);
        if (nextRadar !== s.interestRadar) {
          set({ interestRadar: nextRadar });
        }
      },

      awardStamp: (bodyId, stampId, opts) => {
        const s = get();
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return;
        const stamp = body.stamps.find((st) => st.id === stampId);
        if (!stamp) return;

        const prevEntry = s.logbook[bodyId] ?? createEmptyLogbookEntry(bodyId);
        if (prevEntry.earnedStampIds.includes(stampId)) return;

        const earnedStampIds = [...prevEntry.earnedStampIds, stampId];
        const nextLogbook = {
          ...s.logbook,
          [bodyId]: { ...prevEntry, earnedStampIds },
        };

        let nextRadar = s.interestRadar;
        if (stamp.kind === 'core') {
          nextRadar = applyRadarEvent(
            nextRadar,
            {
              type: 'lab_core_stamp',
              bodyId,
              branch: body.primaryBranch,
              dedupeKey: stampId,
            },
            s.sessionId,
            s.visitToken
          );
        }

        const prevCore = countCoreStamps(s.logbook);
        const totalCore = countCoreStamps(nextLogbook);
        const rankTitle =
          totalCore >= SOLAR_SYSTEM_BODY_IDS.length
            ? 'Мастер Космоса'
            : totalCore >= HYPERJUMP_REQUIRED_CORES
              ? 'Старший Капитан'
              : 'Капитан';
        const justUnlockedHyperjump =
          prevCore < HYPERJUMP_REQUIRED_CORES && totalCore >= HYPERJUMP_REQUIRED_CORES;

        const now = Date.now();
        const showAfterAt = now + Math.max(0, opts?.delayMs ?? 0);

        // Coalesce core + bonus stamps from the same body arriving within 1500ms into 1 calm toast!
        const nextQueue = [...s.rewardQueue];
        const existingIdx = nextQueue.findIndex(
          (item) =>
            item.bodyId === bodyId &&
            Math.abs(now - item.queuedAt) <= 1500 &&
            item.kind !== stamp.kind
        );

        if (existingIdx !== -1) {
          const existing = nextQueue[existingIdx];
          if (stamp.kind === 'core') {
            nextQueue[existingIdx] = {
              ...existing,
              stampId,
              title: stamp.title,
              description: stamp.description,
              kind: 'core',
              branch: body.primaryBranch,
              extraBonusTitle: existing.title,
              showAfterAt: Math.max(existing.showAfterAt, showAfterAt),
            };
          } else {
            nextQueue[existingIdx] = {
              ...existing,
              extraBonusTitle: stamp.title,
            };
          }
        } else if (!nextQueue.some((item) => item.stampId === stampId)) {
          const item: RewardNotification = {
            id: makeId('rwd'),
            bodyId,
            stampId,
            title: stamp.title,
            description: stamp.description,
            kind: stamp.kind,
            branch: body.primaryBranch,
            queuedAt: now,
            showAfterAt,
          };
          if (stamp.kind === 'core') {
            // Priority core stamp goes ahead of waiting bonus stars
            const firstBonusIdx = nextQueue.findIndex((q) => q.kind === 'bonus');
            if (firstBonusIdx !== -1) {
              nextQueue.splice(firstBonusIdx, 0, item);
            } else {
              nextQueue.push(item);
            }
          } else {
            nextQueue.push(item);
          }
        }

        // Deduplicate dailyDiscoveries by bodyId + kind (prefer core stamps)
        const nextDiscoveries = [...s.dailyDiscoveries];
        if (stamp.kind === 'core') {
          const label = `${body.name}: ${stamp.title}`;
          const filtered = nextDiscoveries.filter((d) => d.bodyId !== bodyId && d.label !== label);
          filtered.unshift({
            id: makeId('disc'),
            bodyId,
            label,
            iconKey: stamp.iconKey,
            timestamp: new Date().toISOString(),
          });
          nextDiscoveries.length = 0;
          nextDiscoveries.push(...filtered.slice(0, 6));
        }

        set({
          logbook: nextLogbook,
          interestRadar: nextRadar,
          profile: { ...s.profile, rankTitle },
          hyperjumpCelebrationPending: s.hyperjumpCelebrationPending || justUnlockedHyperjump,
          dailyDiscoveries: nextDiscoveries,
          rewardQueue: nextQueue,
        });
      },

      unlockFactCard: (bodyId, cardId) => {
        const s = get();
        const prevEntry = s.logbook[bodyId] ?? createEmptyLogbookEntry(bodyId);
        if (prevEntry.unlockedFactCardIds.includes(cardId)) return;
        set({
          logbook: {
            ...s.logbook,
            [bodyId]: {
              ...prevEntry,
              unlockedFactCardIds: [...prevEntry.unlockedFactCardIds, cardId],
            },
          },
        });
      },

      markDeepCardOpened: (bodyId, dwellMs) => {
        const s = get();
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return;
        const prevEntry = s.logbook[bodyId] ?? createEmptyLogbookEntry(bodyId);
        const nextRadar = applyRadarEvent(
          s.interestRadar,
          {
            type: 'deep_card_read',
            bodyId,
            branch: body.primaryBranch,
            dedupeKey: body.deepCard.id,
            dwellMs,
          },
          s.sessionId,
          s.visitToken
        );
        set({
          logbook: {
            ...s.logbook,
            [bodyId]: { ...prevEntry, deepCardOpened: true },
          },
          interestRadar: nextRadar,
        });
      },

      recordWhatIf: (bodyId, scenarioId) => {
        const s = get();
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return;
        const prevEntry = s.logbook[bodyId] ?? createEmptyLogbookEntry(bodyId);
        const discoveredWhatIfIds = prevEntry.discoveredWhatIfIds.includes(scenarioId)
          ? prevEntry.discoveredWhatIfIds
          : [...prevEntry.discoveredWhatIfIds, scenarioId];
        const nextRadar = applyRadarEvent(
          s.interestRadar,
          {
            type: 'what_if_discovery',
            bodyId,
            branch: body.primaryBranch,
            dedupeKey: scenarioId,
          },
          s.sessionId,
          s.visitToken
        );
        set({
          logbook: {
            ...s.logbook,
            [bodyId]: { ...prevEntry, discoveredWhatIfIds },
          },
          interestRadar: nextRadar,
        });
      },

      updateRecord: (bodyId, recordKey, value, mode = 'max') => {
        const s = get();
        const prevEntry = s.logbook[bodyId] ?? createEmptyLogbookEntry(bodyId);
        const current = prevEntry.records[recordKey];
        let shouldUpdate = current === undefined || mode === 'set';
        if (!shouldUpdate && typeof value === 'number' && typeof current === 'number') {
          shouldUpdate = mode === 'max' ? value > current : value < current;
        }
        if (!shouldUpdate) return;
        set({
          logbook: {
            ...s.logbook,
            [bodyId]: {
              ...prevEntry,
              records: { ...prevEntry.records, [recordKey]: value },
            },
          },
        });
      },

      addDailyDiscovery: (bodyId, label, iconKey) => {
        set((s) => {
          // Keep max 1 discovery per body so Dad's end-of-day picker stays clean and duplicate-free
          if (s.dailyDiscoveries.some((d) => d.bodyId === bodyId || d.label === label)) return s;
          const item: DailyDiscoveryItem = {
            id: makeId('disc'),
            bodyId,
            label,
            iconKey,
            timestamp: new Date().toISOString(),
          };
          return {
            dailyDiscoveries: [item, ...s.dailyDiscoveries].slice(0, 6),
          };
        });
      },

      selectDailyDiscovery: (id) => set({ selectedDailyDiscoveryId: id }),

      setRestRitualPhase: (restRitualPhase) => set({ restRitualPhase }),
      markRestWarningShown: () => set({ restWarningShown: true }),
      extendSessionMinutes: (minutes) =>
        set((s) => {
          const baseMs = (s.settings.gentleBreakMinutes ?? 15) * 60_000;
          const elapsed = Date.now() - s.sessionStartedAt;
          const needed = Math.max(s.sessionBonusMs, elapsed - baseMs);
          return {
            sessionBonusMs: needed + minutes * 60_000,
            restRitualPhase: 'inactive',
            restWarningShown: false,
          };
        }),
      finishRestRitual: () =>
        set({
          restRitualPhase: 'inactive',
          restWarningShown: false,
          sessionStartedAt: Date.now(),
          sessionBonusMs: 0,
        }),

      updateSettings: (partial) =>
        set((s) => ({
          settings: { ...s.settings, ...partial },
        })),

      updateAudioSettings: (partial) =>
        set((s) => ({
          settings: {
            ...s.settings,
            audio: { ...s.settings.audio, ...partial },
          },
        })),

      toggleMasterMute: () =>
        set((s) => ({
          settings: {
            ...s.settings,
            audio: {
              ...s.settings.audio,
              masterMuted: !s.settings.audio.masterMuted,
            },
          },
        })),

      addDadConfirmedSpark: (branch, note) => {
        const s = get();
        const nextRadar = applyRadarEvent(
          s.interestRadar,
          {
            type: 'dad_prompt_like',
            bodyId: 'dad-center',
            branch,
          },
          s.sessionId,
          s.visitToken
        );
        set({
          interestRadar: {
            ...nextRadar,
            dadConfirmedSparks: [
              {
                id: makeId('spark'),
                branch,
                note,
                confirmedAt: new Date().toISOString(),
              },
              ...nextRadar.dadConfirmedSparks,
            ].slice(0, 30),
          },
        });
      },

      addDadMessage: (msg) =>
        set((s) => ({
          dadMessages: [
            msg,
            ...s.dadMessages.filter((m) => m.targetBodyId !== msg.targetBodyId),
          ],
        })),

      markDadMessageListened: (id) =>
        set((s) => ({
          dadMessages: s.dadMessages.map((m) =>
            m.id === id ? { ...m, listenedAt: new Date().toISOString() } : m
          ),
        })),

      removeDadMessage: (id) =>
        set((s) => ({
          dadMessages: s.dadMessages.filter((m) => m.id !== id),
        })),

      importBackupData: (data) => {
        const defaults = createInitialPersistedState();
        set((s) => ({
          profile: { ...defaults.profile, ...data.profile },
          logbook: data.logbook ?? {},
          interestRadar: { ...defaults.interestRadar, ...data.interestRadar },
          settings: {
            ...defaults.settings,
            ...data.settings,
            audio: { ...defaults.settings.audio, ...(data.settings?.audio ?? {}) },
          },
          dadMessages: Array.isArray(data.dadMessages) ? data.dadMessages : [],
          dailyDiscoveries: Array.isArray(data.dailyDiscoveries) ? data.dailyDiscoveries : [],
          selectedDailyDiscoveryId: data.selectedDailyDiscoveryId ?? null,
          labResetEpoch: s.labResetEpoch + 1,
          rewardQueue: [],
          orbiBubble: null,
          hyperjumpCelebrationPending: false,
        }));
      },

      resetAllProgress: () => {
        const newSessionId = makeId('s');
        const fresh = createInitialPersistedState();
        fresh.interestRadar = createInitialRadarState(newSessionId);
        set((s) => ({
          ...fresh,
          sessionId: newSessionId,
          visitToken: makeId('v'),
          visitedBodyIdsThisSession: [],
          activeView: 'onboarding',
          selectedBodyId: null,
          isCutawayOpen: false,
          selectedLayerId: null,
          isFactOverlayOpen: false,
          factOverlayTabIndex: 0,
          factOverlayReturnToLogbook: false,
          orbiBubble: null,
          rewardQueue: [],
          hyperjumpCelebrationPending: false,
          labResetEpoch: s.labResetEpoch + 1,
          restRitualPhase: 'inactive',
          restWarningShown: false,
          sessionStartedAt: Date.now(),
          sessionBonusMs: 0,
          hasRotatedMap: false,
          hasRotatedPlanet: {},
          parentalGateOpen: false,
        }));
      },
    }),
    {
      name: 'dobronavt:state:v1',
      version: CURRENT_STORE_VERSION,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (s): PersistedAppData => ({
        profile: s.profile,
        logbook: s.logbook,
        interestRadar: s.interestRadar,
        settings: s.settings,
        dadMessages: s.dadMessages,
        dailyDiscoveries: s.dailyDiscoveries,
        selectedDailyDiscoveryId: s.selectedDailyDiscoveryId,
      }),
      migrate: (persisted: unknown) => {
        const defaults = createInitialPersistedState();
        if (!persisted || typeof persisted !== 'object') return defaults;
        const p = persisted as Partial<PersistedAppData>;
        return {
          profile: { ...defaults.profile, ...(p.profile ?? {}) },
          logbook: p.logbook ?? {},
          interestRadar: { ...defaults.interestRadar, ...(p.interestRadar ?? {}) },
          settings: {
            ...defaults.settings,
            ...(p.settings ?? {}),
            audio: { ...defaults.settings.audio, ...(p.settings?.audio ?? {}) },
          },
          dadMessages: Array.isArray(p.dadMessages) ? p.dadMessages : [],
          dailyDiscoveries: Array.isArray(p.dailyDiscoveries) ? p.dailyDiscoveries : [],
          selectedDailyDiscoveryId: p.selectedDailyDiscoveryId ?? null,
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state && state.profile.onboardingSeen) {
          state.activeView = 'map';
        }
      },
    }
  )
);

export function getCoreStampCount(logbook: Record<string, LogbookEntry>): number {
  return countCoreStamps(logbook);
}
