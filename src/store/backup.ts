import type {
  CaptainProfile,
  DadMessageSpec,
  DailyDiscoveryItem,
  InterestRadarState,
  LogbookEntry,
  ParentSettings,
} from '@/types';

export const BACKUP_APP_ID = 'ai-cosmos-dobronavt';
export const BACKUP_SCHEMA_VERSION = 1;

export interface PersistedAppData {
  profile: CaptainProfile;
  logbook: Record<string, LogbookEntry>;
  interestRadar: InterestRadarState;
  settings: ParentSettings;
  dadMessages: DadMessageSpec[];
  dailyDiscoveries: DailyDiscoveryItem[];
  selectedDailyDiscoveryId: string | null;
}

export interface BackupEnvelope {
  app: typeof BACKUP_APP_ID;
  schemaVersion: number;
  exportedAt: string;
  data: PersistedAppData;
}

export function buildBackupJson(data: PersistedAppData): string {
  const envelope: BackupEnvelope = {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(envelope, null, 2);
}

export function downloadBackupFile(data: PersistedAppData): void {
  const json = buildBackupJson(data);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const date = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `dobronavt-backup-${date}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface BackupPreview {
  envelope: BackupEnvelope;
  captainName: string;
  stampsCount: number;
  sessionsCount: number;
}

export function parseAndValidateBackup(rawText: string): BackupPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Файл не похож на корректный JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Пустой или повреждённый файл копии.');
  }

  const env = parsed as Partial<BackupEnvelope>;
  if (env.app !== BACKUP_APP_ID) {
    throw new Error('Эта копия создана не в приложении «Добронавт».');
  }
  if (typeof env.schemaVersion !== 'number' || !env.data || typeof env.data !== 'object') {
    throw new Error('Отсутствуют обязательные данные резервной копии.');
  }

  const d = env.data as Partial<PersistedAppData>;
  if (!d.profile || !d.logbook || !d.interestRadar || !d.settings) {
    throw new Error('В копии не хватает части разделов (профиль, журнал, радар или настройки).');
  }

  // Deep-validate and normalize nested interestRadar fields so corrupted JSON cannot crash computeRadarSnapshot
  const r = d.interestRadar as Partial<InterestRadarState>;
  const normalizeScores = (raw: unknown) => {
    const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    return {
      rocketry: Number.isFinite(Number(o.rocketry)) ? Math.max(0, Number(o.rocketry)) : 0,
      physics: Number.isFinite(Number(o.physics)) ? Math.max(0, Number(o.physics)) : 0,
      planets: Number.isFinite(Number(o.planets)) ? Math.max(0, Number(o.planets)) : 0,
      deep_space: Number.isFinite(Number(o.deep_space)) ? Math.max(0, Number(o.deep_space)) : 0,
    };
  };
  const recentSessions = Array.isArray(r.recentSessions)
    ? r.recentSessions
        .filter((s): s is InterestRadarState['recentSessions'][number] => Boolean(s && typeof s === 'object'))
        .map((s) => ({
          sessionId: typeof s.sessionId === 'string' ? s.sessionId : 'restored',
          startedAt: typeof s.startedAt === 'string' ? s.startedAt : new Date().toISOString(),
          scores: normalizeScores(s.scores),
        }))
    : [];
  d.interestRadar = {
    allTime: normalizeScores(r.allTime),
    recentSessions,
    recent: normalizeScores(r.recent),
    depthScore: normalizeScores(r.depthScore),
    seenEvents:
      r.seenEvents && typeof r.seenEvents === 'object' && !Array.isArray(r.seenEvents)
        ? r.seenEvents
        : {},
    visitExperimentCounts:
      r.visitExperimentCounts &&
      typeof r.visitExperimentCounts === 'object' &&
      !Array.isArray(r.visitExperimentCounts)
        ? r.visitExperimentCounts
        : {},
    lastEventAtByKey:
      r.lastEventAtByKey &&
      typeof r.lastEventAtByKey === 'object' &&
      !Array.isArray(r.lastEventAtByKey)
        ? r.lastEventAtByKey
        : {},
    dadConfirmedSparks: Array.isArray(r.dadConfirmedSparks) ? r.dadConfirmedSparks : [],
    totalSessionsCount:
      typeof r.totalSessionsCount === 'number' && Number.isFinite(r.totalSessionsCount)
        ? r.totalSessionsCount
        : recentSessions.length,
  };

  const stampsCount = Object.values(d.logbook).reduce(
    (acc, entry) => acc + (Array.isArray(entry?.earnedStampIds) ? entry.earnedStampIds.length : 0),
    0
  );
  const sessionsCount = d.interestRadar.recentSessions.length;

  return {
    envelope: env as BackupEnvelope,
    captainName: d.profile.captainName || 'Исследователь',
    stampsCount,
    sessionsCount,
  };
}
