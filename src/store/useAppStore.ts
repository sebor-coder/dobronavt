import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { CELESTIAL_BY_ID, STAGE_1_BODY_IDS } from '@/data/celestial';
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
export const APP_VERSION = '0.3.0';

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

export interface StampCelebrationState {
  bodyId: string;
  stampId: string;
  title: string;
  description: string;
  kind: 'core' | 'bonus';
  branch: InterestBranch;
}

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
  activeLogbookTab: LogbookTab;
  orbiBubble: OrbiBubbleState | null;
  stampCelebration: StampCelebrationState | null;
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
  openObject: (bodyId: string) => void;
  openLab: (bodyId?: string) => void;
  openLogbook: (tab?: LogbookTab) => void;
  openHyperjump: () => void;
  openParentalGate: (open: boolean) => void;
  openParentCenter: () => void;
  closeParentCenter: () => void;
  setCutawayOpen: (open: boolean) => void;
  selectLayer: (layerId: string | null, bodyId?: string) => void;
  setFactOverlayOpen: (open: boolean) => void;
  setLogbookTab: (tab: LogbookTab) => void;
  markMapRotated: () => void;
  markPlanetRotated: (bodyId: string) => void;
  setPortrait: (portrait: boolean) => void;
  setActivityBusy: (busy: boolean) => void;
  setSwUpdateReady: (ready: boolean) => void;

  // Orbi & audio/celebrations
  sayOrbi: (text: string, mood?: OrbiMood, voiceId?: string, audioUrl?: string) => void;
  clearOrbiBubble: () => void;
  dismissStampCelebration: () => void;

  // Progression, records & Radar
  trackRadar: (event: RadarEventInput) => void;
  awardStamp: (bodyId: string, stampId: string) => void;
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
  for (const bodyId of STAGE_1_BODY_IDS) {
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
      activeLogbookTab: 'stamps',
      orbiBubble: null,
      stampCelebration: null,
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
              'Погнали, Капитан {captainName}! Нажми на любую из 4 планет, чтобы выполнить задание.',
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
          activityBusy: false,
          parentalGateOpen: false,
        });
      },

      openObject: (bodyId) => {
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return;
        const s = get();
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
          activityBusy: false,
          logbook: { ...s.logbook, [bodyId]: updatedEntry },
          interestRadar: nextRadar,
          orbiBubble: {
            id: makeId('orb'),
            text: formatCaptainText(body.orbiHook, s.profile.captainName, s.profile.droidName),
            mood: 'curious',
            voiceId: `${bodyId.replace('-iss', '')}_hook`,
            timestamp: Date.now(),
          },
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
          activityBusy: false,
        });
      },

      openLogbook: (tab) => {
        set((s) => ({
          activeView: 'logbook',
          activeLogbookTab: tab ?? s.activeLogbookTab,
          isFactOverlayOpen: false,
          isCutawayOpen: false,
          activityBusy: false,
        }));
      },

      openHyperjump: () => {
        set({
          activeView: 'hyperjump',
          isFactOverlayOpen: false,
          isCutawayOpen: false,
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
          isCutawayOpen: false,
          activityBusy: false,
        });
      },

      closeParentCenter: () => {
        set({
          activeView: 'map',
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

      setFactOverlayOpen: (open) => set({ isFactOverlayOpen: open }),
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
      dismissStampCelebration: () => set({ stampCelebration: null }),

      trackRadar: (event) => {
        const s = get();
        const nextRadar = applyRadarEvent(s.interestRadar, event, s.sessionId, s.visitToken);
        if (nextRadar !== s.interestRadar) {
          set({ interestRadar: nextRadar });
        }
      },

      awardStamp: (bodyId, stampId) => {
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

        const totalCore = countCoreStamps(nextLogbook);
        const rankTitle = totalCore >= STAGE_1_BODY_IDS.length ? 'Старший Капитан' : 'Капитан';

        const discovery: DailyDiscoveryItem = {
          id: makeId('disc'),
          bodyId,
          label: `${body.name}: ${stamp.title}`,
          iconKey: stamp.iconKey,
          timestamp: new Date().toISOString(),
        };

        set({
          logbook: nextLogbook,
          interestRadar: nextRadar,
          profile: { ...s.profile, rankTitle },
          dailyDiscoveries: [
            discovery,
            ...s.dailyDiscoveries.filter((d) => d.label !== discovery.label),
          ].slice(0, 6),
          stampCelebration: {
            bodyId,
            stampId,
            title: stamp.title,
            description: stamp.description,
            kind: stamp.kind,
            branch: body.primaryBranch,
          },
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
          if (s.dailyDiscoveries.some((d) => d.label === label)) return s;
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
        set((s) => ({
          sessionBonusMs: s.sessionBonusMs + minutes * 60_000,
          restRitualPhase: 'inactive',
          restWarningShown: false,
        })),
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
        set({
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
        });
      },

      resetAllProgress: () => {
        const newSessionId = makeId('s');
        const fresh = createInitialPersistedState();
        fresh.interestRadar = createInitialRadarState(newSessionId);
        set({
          ...fresh,
          sessionId: newSessionId,
          visitToken: makeId('v'),
          visitedBodyIdsThisSession: [],
          activeView: 'onboarding',
          selectedBodyId: null,
          isCutawayOpen: false,
          selectedLayerId: null,
          isFactOverlayOpen: false,
          orbiBubble: null,
          stampCelebration: null,
          restRitualPhase: 'inactive',
          restWarningShown: false,
          sessionStartedAt: Date.now(),
          sessionBonusMs: 0,
          hasRotatedMap: false,
          hasRotatedPlanet: {},
          parentalGateOpen: false,
        });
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
