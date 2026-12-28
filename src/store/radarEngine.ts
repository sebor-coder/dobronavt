import { BRANCH_META, INTEREST_BRANCH_IDS } from '@/data/branches';
import type {
  BranchScores,
  InterestBranch,
  InterestRadarSnapshot,
  InterestRadarState,
  RadarEventInput,
} from '@/types';

export const MIN_RADAR_TOTAL = 15;
export const FULL_LAB_TARGET = 40;
export const MAX_RECENT_SESSIONS = 7;

const EXPERIMENT_COOLDOWN_MS = 4_000;
const COMPARE_COOLDOWN_MS = 15_000;
const FACT_MIN_DWELL_MS = 4_000;
const DEEP_MIN_DWELL_MS = 5_000;

export function createEmptyBranchScores(): BranchScores {
  return {
    rocketry: 0,
    physics: 0,
    planets: 0,
    deep_space: 0,
  };
}

export function createInitialRadarState(sessionId: string): InterestRadarState {
  return {
    allTime: createEmptyBranchScores(),
    recentSessions: [
      {
        sessionId,
        startedAt: new Date().toISOString(),
        scores: createEmptyBranchScores(),
      },
    ],
    recent: createEmptyBranchScores(),
    depthScore: createEmptyBranchScores(),
    seenEvents: {},
    visitExperimentCounts: {},
    lastEventAtByKey: {},
    dadConfirmedSparks: [],
    totalSessionsCount: 1,
  };
}

function recomputeDerived(state: InterestRadarState): InterestRadarState {
  const trimmed = state.recentSessions.slice(-MAX_RECENT_SESSIONS);
  const recent = createEmptyBranchScores();
  for (const session of trimmed) {
    for (const branch of INTEREST_BRANCH_IDS) {
      recent[branch] += session.scores[branch] ?? 0;
    }
  }
  const depthScore = createEmptyBranchScores();
  for (const branch of INTEREST_BRANCH_IDS) {
    depthScore[branch] = Math.min(
      100,
      Math.round(((state.allTime[branch] ?? 0) / FULL_LAB_TARGET) * 100)
    );
  }
  return {
    ...state,
    recentSessions: trimmed,
    recent,
    depthScore,
  };
}

function addPoints(
  state: InterestRadarState,
  branch: InterestBranch,
  points: number,
  sessionId: string
): InterestRadarState {
  if (points <= 0) return state;
  const allTime: BranchScores = {
    ...state.allTime,
    [branch]: (state.allTime[branch] ?? 0) + points,
  };

  const sessions = [...state.recentSessions];
  let idx = sessions.findIndex((s) => s.sessionId === sessionId);
  let totalSessionsCount = state.totalSessionsCount ?? sessions.length;
  if (idx === -1) {
    sessions.push({
      sessionId,
      startedAt: new Date().toISOString(),
      scores: createEmptyBranchScores(),
    });
    idx = sessions.length - 1;
    totalSessionsCount += 1;
  }
  const current = sessions[idx];
  sessions[idx] = {
    ...current,
    scores: {
      ...current.scores,
      [branch]: (current.scores[branch] ?? 0) + points,
    },
  };

  return recomputeDerived({
    ...state,
    allTime,
    recentSessions: sessions,
    totalSessionsCount,
  });
}

export function applyRadarEvent(
  state: InterestRadarState,
  input: RadarEventInput,
  sessionId: string,
  visitToken: string,
  nowMs = Date.now()
): InterestRadarState {
  let next: InterestRadarState = {
    ...state,
    seenEvents: { ...state.seenEvents },
    visitExperimentCounts: { ...state.visitExperimentCounts },
    lastEventAtByKey: { ...state.lastEventAtByKey },
  };

  const { type, bodyId, branch, secondaryBranch, dedupeKey, dwellMs } = input;
  const key = dedupeKey ?? `${bodyId}:${type}`;

  switch (type) {
    case 'object_open': {
      const seenKey = `open:${visitToken}:${bodyId}`;
      if (next.seenEvents[seenKey]) return state;
      next.seenEvents[seenKey] = true;
      return addPoints(next, branch, 1, sessionId);
    }

    case 'cutaway_layer_tap': {
      const seenKey = `layer:${visitToken}:${bodyId}:${key}`;
      if (next.seenEvents[seenKey]) return state;
      next.seenEvents[seenKey] = true;
      return addPoints(next, branch, 2, sessionId);
    }

    case 'lab_experiment_run': {
      const cooldownKey = `exp:${bodyId}`;
      const lastAt = next.lastEventAtByKey[cooldownKey] ?? 0;
      if (nowMs - lastAt < EXPERIMENT_COOLDOWN_MS) return state;

      const paramKey = `expparam:${visitToken}:${bodyId}:${key}`;
      if (dedupeKey && next.seenEvents[paramKey]) return state;

      const countKey = `${visitToken}:${bodyId}`;
      const count = (next.visitExperimentCounts[countKey] ?? 0) + 1;
      next.visitExperimentCounts[countKey] = count;
      next.lastEventAtByKey[cooldownKey] = nowMs;
      if (dedupeKey) next.seenEvents[paramKey] = true;

      const pts = count <= 5 ? 3 : 1;
      next = addPoints(next, branch, pts, sessionId);
      if (secondaryBranch && secondaryBranch !== branch && count <= 5) {
        next = addPoints(next, secondaryBranch, 1, sessionId);
      }
      return next;
    }

    case 'what_if_discovery': {
      const firstKey = `whatif:${bodyId}:${key}`;
      const isRepeat = Boolean(next.seenEvents[firstKey]);
      if (isRepeat) {
        const repeatSessionKey = `whatif_rep:${sessionId}:${bodyId}:${key}`;
        if (next.seenEvents[repeatSessionKey]) return state;
        next.seenEvents[repeatSessionKey] = true;
        return addPoints(next, branch, 2, sessionId);
      }
      next.seenEvents[firstKey] = true;
      return addPoints(next, branch, 5, sessionId);
    }

    case 'lab_core_stamp': {
      const seenKey = `core_stamp:${bodyId}`;
      if (next.seenEvents[seenKey]) return state;
      next.seenEvents[seenKey] = true;
      return addPoints(next, branch, 6, sessionId);
    }

    case 'fact_card_read': {
      if ((dwellMs ?? 0) < FACT_MIN_DWELL_MS) return state;
      const seenKey = `fact:${sessionId}:${key}`;
      if (next.seenEvents[seenKey]) return state;
      next.seenEvents[seenKey] = true;
      return addPoints(next, branch, 2, sessionId);
    }

    case 'deep_card_read': {
      if ((dwellMs ?? 0) < DEEP_MIN_DWELL_MS) return state;
      const firstKey = `deep:${bodyId}`;
      const isRepeat = Boolean(next.seenEvents[firstKey]);
      if (isRepeat) {
        const repeatSessionKey = `deep_rep:${sessionId}:${bodyId}`;
        if (next.seenEvents[repeatSessionKey]) return state;
        next.seenEvents[repeatSessionKey] = true;
        return addPoints(next, branch, 3, sessionId);
      }
      next.seenEvents[firstKey] = true;
      return addPoints(next, branch, 7, sessionId);
    }

    case 'journal_compare_use': {
      const cooldownKey = `compare:${bodyId}`;
      const lastAt = next.lastEventAtByKey[cooldownKey] ?? 0;
      if (nowMs - lastAt < COMPARE_COOLDOWN_MS) return state;
      next.lastEventAtByKey[cooldownKey] = nowMs;
      return addPoints(next, branch, 2, sessionId);
    }

    case 'voluntary_revisit': {
      const seenKey = `revisit:${sessionId}:${bodyId}`;
      if (next.seenEvents[seenKey]) return state;
      next.seenEvents[seenKey] = true;
      return addPoints(next, branch, 5, sessionId);
    }

    case 'dad_prompt_like': {
      return addPoints(next, branch, 10, sessionId);
    }
  }
}

export function computeRadarSnapshot(state: InterestRadarState): InterestRadarSnapshot {
  const weightedScores = createEmptyBranchScores();
  let totalWeighted = 0;

  for (const branch of INTEREST_BRANCH_IDS) {
    const recentVal = state.recent[branch] ?? 0;
    const allTimeVal = state.allTime[branch] ?? 0;
    const totalSessions = Math.max(state.recentSessions.length, state.totalSessionsCount ?? 0);
    const weighted =
      totalSessions <= MAX_RECENT_SESSIONS
        ? allTimeVal
        : 0.6 * recentVal + 0.4 * allTimeVal;
    weightedScores[branch] = weighted;
    totalWeighted += weighted;
  }

  const unexploredBranches = INTEREST_BRANCH_IDS.filter(
    (branch) => (state.depthScore[branch] ?? 0) === 0
  );

  if (totalWeighted < MIN_RADAR_TOTAL) {
    return {
      status: 'insufficient_data',
      weightedScores,
      sharePct: { rocketry: 25, physics: 25, planets: 25, deep_space: 25 },
      depthScore: { ...state.depthScore },
      totalWeighted: Math.round(totalWeighted),
      sparkBranch: null,
      isBalancedExplorer: false,
      unexploredBranches,
      summaryText:
        'Капитан только начал экспедицию. Загляните сюда после 1–2 лабораторий!',
    };
  }

  const sharePct = createEmptyBranchScores();
  let sumPct = 0;
  let largestBranch: InterestBranch = 'rocketry';

  for (const branch of INTEREST_BRANCH_IDS) {
    const pct = Math.round((weightedScores[branch] / totalWeighted) * 100);
    sharePct[branch] = pct;
    sumPct += pct;
    if (weightedScores[branch] > weightedScores[largestBranch]) {
      largestBranch = branch;
    }
  }

  // Compensate rounding delta so sum is always strictly 100%
  if (sumPct !== 100) {
    sharePct[largestBranch] = Math.max(0, sharePct[largestBranch] + (100 - sumPct));
  }

  const pctValues = INTEREST_BRANCH_IDS.map((b) => sharePct[b]);
  const minPct = Math.min(...pctValues);
  const maxPct = Math.max(...pctValues);
  const topDepth = state.depthScore[largestBranch] ?? 0;
  const allExplored = INTEREST_BRANCH_IDS.every((b) => (state.depthScore[b] ?? 0) >= 25);

  const isSpark = sharePct[largestBranch] >= 37 && topDepth >= 40;
  const isBalancedExplorer = allExplored && maxPct - minPct <= 12;

  let summaryText = '';
  if (isSpark) {
    summaryText = `Яркая искра: ${BRANCH_META[largestBranch].name}! Посмотрите идеи домашних опытов ниже.`;
  } else if (isBalancedExplorer) {
    summaryText =
      'Разносторонний исследователь: все четыре грани космоса зажигают интерес почти одинаково!';
  } else {
    summaryText = `Сейчас чуть впереди тема «${BRANCH_META[largestBranch].name}» (${sharePct[largestBranch]}%).`;
  }

  if (unexploredBranches.length > 0) {
    const names = unexploredBranches.map((b) => BRANCH_META[b].shortName).join(', ');
    summaryText += ` Пока не открыты: ${names} — рано сравнивать.`;
  }

  return {
    status: 'ready',
    weightedScores,
    sharePct,
    depthScore: { ...state.depthScore },
    totalWeighted: Math.round(totalWeighted),
    sparkBranch: isSpark ? largestBranch : null,
    isBalancedExplorer,
    unexploredBranches,
    summaryText,
  };
}
