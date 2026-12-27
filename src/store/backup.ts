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

  const stampsCount = Object.values(d.logbook).reduce(
    (acc, entry) => acc + (Array.isArray(entry?.earnedStampIds) ? entry.earnedStampIds.length : 0),
    0
  );
  const sessionsCount = Array.isArray(d.interestRadar.recentSessions)
    ? d.interestRadar.recentSessions.length
    : 0;

  return {
    envelope: env as BackupEnvelope,
    captainName: d.profile.captainName || 'Исследователь',
    stampsCount,
    sessionsCount,
  };
}
