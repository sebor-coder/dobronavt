import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BatteryCharging,
  Download,
  Mic,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import {
  clearAllDadAudio,
  deleteDadAudioBlob,
  getDadAudioBlob,
  saveDadAudioBlob,
} from '@/audio/dadMessageStore';
import { BRANCH_META } from '@/data/branches';
import { DAD_PROMPTS } from '@/data/dadPrompts';
import {
  downloadBackupFile,
  parseAndValidateBackup,
  type BackupPreview,
} from '@/store/backup';
import { computeRadarSnapshot } from '@/store/radarEngine';
import { APP_VERSION, useAppStore } from '@/store/useAppStore';
import type { DadMessageSpec, DroidNameOption, InterestBranch } from '@/types';
import { CockpitButton, TactileSlider, TactileToggle } from '@/ui/components';
import { InterestRadarChart } from './InterestRadarChart';

const DROID_OPTIONS: DroidNameOption[] = ['Орби', 'Пикс', 'Люми'];
const BREAK_OPTIONS: { value: null | 15 | 20; label: string }[] = [
  { value: null, label: 'Выкл' },
  { value: 15, label: '15 мин' },
  { value: 20, label: '20 мин' },
];
const MESSAGE_TARGETS: { id: DadMessageSpec['targetBodyId']; label: string }[] = [
  { id: 'welcome', label: 'Старт' },
  { id: 'earth-iss', label: 'Земля' },
  { id: 'moon', label: 'Луна' },
  { id: 'sun', label: 'Солнце' },
  { id: 'mars', label: 'Марс' },
];

const RESET_HOLD_MS = 3000;
const MAX_RECORD_SECONDS = 60;
const MAX_AUDIO_UPLOAD_BYTES = 10 * 1024 * 1024;

export function DadCenterView() {
  const profile = useAppStore((s) => s.profile);
  const logbook = useAppStore((s) => s.logbook);
  const interestRadar = useAppStore((s) => s.interestRadar);
  const settings = useAppStore((s) => s.settings);
  const dadMessages = useAppStore((s) => s.dadMessages);
  const dailyDiscoveries = useAppStore((s) => s.dailyDiscoveries);
  const selectedDailyDiscoveryId = useAppStore((s) => s.selectedDailyDiscoveryId);

  const closeParentCenter = useAppStore((s) => s.closeParentCenter);
  const setCaptainName = useAppStore((s) => s.setCaptainName);
  const setDroidName = useAppStore((s) => s.setDroidName);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const updateAudioSettings = useAppStore((s) => s.updateAudioSettings);
  const setRestRitualPhase = useAppStore((s) => s.setRestRitualPhase);
  const addDadConfirmedSpark = useAppStore((s) => s.addDadConfirmedSpark);
  const addDadMessage = useAppStore((s) => s.addDadMessage);
  const removeDadMessage = useAppStore((s) => s.removeDadMessage);
  const importBackupData = useAppStore((s) => s.importBackupData);
  const resetAllProgress = useAppStore((s) => s.resetAllProgress);

  const snapshot = useMemo(() => computeRadarSnapshot(interestRadar), [interestRadar]);
  const [captainDraft, setCaptainDraft] = useState(profile.captainName || '');
  const [sparkNotice, setSparkNotice] = useState<string | null>(null);

  // Dad audio message state
  const [targetId, setTargetId] = useState<DadMessageSpec['targetBodyId']>('welcome');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const uploadAudioInputRef = useRef<HTMLInputElement>(null);

  // JSON Backup import state
  const importInputRef = useRef<HTMLInputElement>(null);
  const [backupPreview, setBackupPreview] = useState<BackupPreview | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);

  // Double-protected Reset state (dialog + 3s hold)
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetHoldPct, setResetHoldPct] = useState(0);
  const resetStartRef = useRef<number | null>(null);
  const resetRafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      if (resetRafRef.current !== null) cancelAnimationFrame(resetRafRef.current);
      if (recorderRef.current) {
        recorderRef.current.onstop = null;
        if (recorderRef.current.state !== 'inactive') {
          try {
            recorderRef.current.stop();
          } catch {
            // ignore stop errors during unmount
          }
        }
        recorderRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const orderedPrompts = useMemo(() => {
    if (!snapshot.sparkBranch) return DAD_PROMPTS;
    const spark = DAD_PROMPTS.filter((p) => p.branch === snapshot.sparkBranch);
    const rest = DAD_PROMPTS.filter((p) => p.branch !== snapshot.sparkBranch);
    return [...spark, ...rest];
  }, [snapshot.sparkBranch]);

  const highlightedDiscovery =
    dailyDiscoveries.find((d) => d.id === selectedDailyDiscoveryId) ??
    dailyDiscoveries[0] ??
    null;

  function handleExportJson() {
    downloadBackupFile({
      profile,
      logbook,
      interestRadar,
      settings,
      dadMessages,
      dailyDiscoveries,
      selectedDailyDiscoveryId,
    });
    setBackupError(null);
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const preview = parseAndValidateBackup(text);
      setBackupError(null);
      setBackupPreview(preview);
    } catch (err) {
      setBackupPreview(null);
      setBackupError(err instanceof Error ? err.message : 'Не удалось прочитать файл копии.');
    }
  }

  async function startRecording() {
    setAudioStatus(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAudioStatus('Запись с микрофона недоступна в этом браузере — загрузите аудиофайл.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const supportsMp4 =
        typeof MediaRecorder.isTypeSupported === 'function' &&
        MediaRecorder.isTypeSupported('audio/mp4');
      const recorder = supportsMp4
        ? new MediaRecorder(stream, { mimeType: 'audio/mp4' })
        : new MediaRecorder(stream);
      recorderRef.current = recorder;
      const startedAt = Date.now();
      const targetAtStart = targetId;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (recordTimerRef.current !== null) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const preferredMime =
          typeof MediaRecorder.isTypeSupported === 'function' &&
          MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : ((chunksRef.current[0] as Blob | undefined)?.type || 'audio/mp4');
        const blob = new Blob(chunksRef.current, { type: preferredMime });
        const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        const id = `dad-${targetAtStart}-${Date.now().toString(36)}`;
        const storageKey = id;
        const ok = await saveDadAudioBlob(storageKey, blob);
        if (!ok) {
          setAudioStatus('Не удалось сохранить запись в локальное хранилище iPad.');
          setIsRecording(false);
          setRecordSeconds(0);
          return;
        }

        // Delete previous stored audio blob for the same target slot when overwriting
        const existingMsgs = useAppStore
          .getState()
          .dadMessages.filter((m) => m.targetBodyId === targetAtStart);
        for (const old of existingMsgs) {
          if (old.sourceType === 'indexeddb_blob' && old.storageKey !== storageKey) {
            void deleteDadAudioBlob(old.storageKey).catch(() => {});
          }
        }

        const targetLabel =
          MESSAGE_TARGETS.find((t) => t.id === targetAtStart)?.label ?? targetAtStart;
        addDadMessage({
          id,
          targetBodyId: targetAtStart,
          title: `Послание для «${targetLabel}»`,
          recordedAt: new Date().toISOString(),
          durationSec,
          sourceType: 'indexeddb_blob',
          storageKey,
        });
        setAudioStatus(`Сохранено голосовое сообщение (${durationSec} с).`);
        setIsRecording(false);
        setRecordSeconds(0);
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          const next = s + 1;
          if (next >= MAX_RECORD_SECONDS) {
            window.setTimeout(() => stopRecording(), 0);
          }
          return Math.min(next, MAX_RECORD_SECONDS);
        });
      }, 1000);
    } catch {
      setAudioStatus(
        'Нет доступа к микрофону. Разрешите доступ в настройках iPad или загрузите MP3/M4A.'
      );
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  async function handleUploadAudio(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAudioStatus(null);
    if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
      setAudioStatus('Файл слишком большой (максимум 10 МБ). Выберите короткое послание.');
      return;
    }
    const id = `dad-${targetId}-${Date.now().toString(36)}`;
    const ok = await saveDadAudioBlob(id, file);
    if (!ok) {
      setAudioStatus('Не удалось сохранить аудиофайл в локальное хранилище.');
      return;
    }

    const existingMsgs = useAppStore
      .getState()
      .dadMessages.filter((m) => m.targetBodyId === targetId);
    for (const old of existingMsgs) {
      if (old.sourceType === 'indexeddb_blob' && old.storageKey !== id) {
        void deleteDadAudioBlob(old.storageKey).catch(() => {});
      }
    }

    const targetLabel = MESSAGE_TARGETS.find((t) => t.id === targetId)?.label ?? targetId;
    addDadMessage({
      id,
      targetBodyId: targetId,
      title: `Аудио для «${targetLabel}»`,
      recordedAt: new Date().toISOString(),
      durationSec: 0,
      sourceType: 'indexeddb_blob',
      storageKey: id,
    });
    setAudioStatus(`Файл «${file.name}» загружен в ЦУП!`);
  }

  async function handleDeleteMessage(msg: DadMessageSpec) {
    audioEngine.stopVoice();
    if (msg.sourceType === 'indexeddb_blob') {
      try {
        await deleteDadAudioBlob(msg.storageKey);
      } catch {
        // Ignore missing IndexedDB entry on delete
      }
    }
    removeDadMessage(msg.id);
  }

  function handleSparkConfirm(branch: InterestBranch, title: string) {
    addDadConfirmedSpark(branch, title);
    setSparkNotice(`+10 в «${BRANCH_META[branch].shortName}» — записано!`);
    window.setTimeout(() => setSparkNotice(null), 2600);
  }

  function startResetHold(e: ReactPointerEvent<HTMLButtonElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    resetStartRef.current = performance.now();
    const tick = (now: number) => {
      if (resetStartRef.current === null) return;
      const pct = Math.min(1, (now - resetStartRef.current) / RESET_HOLD_MS);
      setResetHoldPct(pct);
      if (pct >= 1) {
        resetStartRef.current = null;
        resetRafRef.current = null;
        setResetHoldPct(0);
        setResetDialogOpen(false);
        audioEngine.stopVoice();
        void clearAllDadAudio().catch(() => {});
        resetAllProgress();
        return;
      }
      resetRafRef.current = requestAnimationFrame(tick);
    };
    resetRafRef.current = requestAnimationFrame(tick);
  }

  function cancelResetHold() {
    if (resetRafRef.current !== null) {
      cancelAnimationFrame(resetRafRef.current);
      resetRafRef.current = null;
    }
    resetStartRef.current = null;
    setResetHoldPct(0);
  }

  return (
    <div className="safe-hud fixed inset-0 z-40 flex flex-col gap-4 bg-[#090E22]/90">
      {/* Header */}
      <header className="flex items-center justify-between gap-4">
        <CockpitButton
          variant="secondary"
          size="md"
          icon={<ArrowLeft size={20} />}
          onClick={closeParentCenter}
        >
          Выйти на карту
        </CockpitButton>

        <div className="text-center">
          <div className="text-[12px] font-bold uppercase tracking-[0.09em] text-[#FFD166]">
            Защищённый режим
          </div>
          <h1 className="font-display text-[24px] font-bold text-[#F4F7FC]">
            Центр управления для папы
          </h1>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <CockpitButton
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={16} />}
              onClick={async () => {
                if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                  setUpdateNotice('Сейчас нет сети — приложение работает офлайн.');
                  window.setTimeout(() => setUpdateNotice(null), 3200);
                  return;
                }
                setUpdateNotice(null);
                try {
                  if ('caches' in window) {
                    const keys = await window.caches.keys();
                    await Promise.all(keys.map((k) => window.caches.delete(k)));
                  }
                  if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map((r) => r.unregister()));
                  }
                } catch {
                  // ignore cache cleanup errors
                }
                const cleanUrl = `${window.location.origin}${window.location.pathname}?_r=${Date.now()}`;
                window.location.replace(cleanUrl);
              }}
              className="min-h-[48px] px-3.5 text-[13px]"
            >
              Обновить
            </CockpitButton>
            <span className="tabular-nums rounded-full border border-[#B8C6E0]/25 bg-[#141E36]/80 px-3.5 py-2 text-[13px] font-bold text-[#B8C6E0]">
              v{APP_VERSION}
            </span>
          </div>
          {updateNotice && (
            <span className="text-[12px] font-semibold text-[#FFD78A]">{updateNotice}</span>
          )}
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="scroll-region min-h-0 flex-1 pr-1">
        <div className="flex flex-col gap-5 pb-6">
          {/* Two-column primary area */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* LEFT COLUMN: Interest Radar + Discovery of the Day */}
            <div className="flex flex-col gap-4">
              <InterestRadarChart snapshot={snapshot} />

              <div className="cockpit-tile flex flex-col gap-2 rounded-[22px] p-5">
                <div className="flex items-center gap-2 text-[14px] font-bold uppercase tracking-[0.06em] text-[#FFD166]">
                  <Sparkles size={17} />
                  <span>Открытие дня</span>
                </div>
                {highlightedDiscovery ? (
                  <p className="font-display text-[20px] font-bold text-[#F4F7FC]">
                    {highlightedDiscovery.label}
                  </p>
                ) : (
                  <p className="text-[15px] font-medium text-[#B8C6E0]">
                    Пока не выбрано — появится после первой лаборатории или «Солнечной подзарядки».
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Ship Settings */}
            <div className="cockpit-tile flex flex-col gap-4 rounded-[22px] p-5">
              <h3 className="font-display text-[20px] font-bold text-[#F4F7FC]">
                Настройки корабля
              </h3>

              {/* Captain name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="dad-captain-name"
                  className="text-[14px] font-bold text-[#B8C6E0]"
                >
                  Имя Капитана
                </label>
                <div className="flex gap-2">
                  <input
                    id="dad-captain-name"
                    type="text"
                    value={captainDraft}
                    onChange={(e) => setCaptainDraft(e.target.value.slice(0, 16))}
                    onBlur={() => setCaptainName(captainDraft)}
                    placeholder="Исследователь"
                    autoCapitalize="words"
                    className="font-display min-h-[52px] flex-1 rounded-[14px] border border-[#B8C6E0]/30 bg-[#0F172B] px-3.5 text-[18px] font-semibold text-[#F4F7FC] outline-none focus:border-[#38D9F5]"
                    style={{ fontSize: '18px' }}
                  />
                  <CockpitButton
                    variant="secondary"
                    size="md"
                    onClick={() => setCaptainName(captainDraft)}
                  >
                    Сохранить
                  </CockpitButton>
                </div>
              </div>

              {/* Droid name */}
              <div className="space-y-1.5">
                <div className="text-[14px] font-bold text-[#B8C6E0]">Имя напарника</div>
                <div className="grid grid-cols-3 gap-2">
                  {DROID_OPTIONS.map((name) => (
                    <CockpitButton
                      key={name}
                      variant="secondary"
                      active={profile.droidName === name}
                      size="md"
                      onClick={() => setDroidName(name)}
                    >
                      {name}
                    </CockpitButton>
                  ))}
                </div>
              </div>

              {/* Volume sliders */}
              <div className="space-y-1 pt-1">
                <TactileSlider
                  label="Эффекты (SFX)"
                  valueLabel={`${Math.round(settings.audio.sfxVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.sfxVolume}
                  accentColor="#38D9F5"
                  onChange={(v) => {
                    updateAudioSettings({ sfxVolume: v });
                    audioEngine.syncSettings();
                  }}
                />
                <TactileSlider
                  label="Космический эмбиент"
                  valueLabel={`${Math.round(settings.audio.ambientVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.ambientVolume}
                  accentColor="#2EE6A6"
                  onChange={(v) => {
                    updateAudioSettings({ ambientVolume: v });
                    audioEngine.syncSettings();
                  }}
                />
                <TactileSlider
                  label="Голос и послания"
                  valueLabel={`${Math.round(settings.audio.voiceVolume * 100)}%`}
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.audio.voiceVolume}
                  accentColor="#FFD166"
                  onChange={(v) => {
                    updateAudioSettings({ voiceVolume: v });
                    audioEngine.syncSettings();
                  }}
                />
              </div>

              <TactileToggle
                label="Только текст"
                description="Отключить авто-озвучку реплик Орби"
                checked={settings.audio.textOnlyMode}
                onChange={(checked) => {
                  updateAudioSettings({ textOnlyMode: checked });
                  audioEngine.syncSettings();
                }}
              />

              {/* Gentle break timer */}
              <div className="space-y-2">
                <div className="text-[14px] font-bold text-[#B8C6E0]">
                  Мягкая пауза «Солнечная подзарядка»
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {BREAK_OPTIONS.map((opt) => (
                    <CockpitButton
                      key={String(opt.value)}
                      variant="secondary"
                      active={settings.gentleBreakMinutes === opt.value}
                      size="md"
                      onClick={() => updateSettings({ gentleBreakMinutes: opt.value })}
                    >
                      {opt.label}
                    </CockpitButton>
                  ))}
                </div>
              </div>

              <TactileToggle
                label="Экономичный режим графики"
                description="Меньше нагрузки на батарею старых iPad"
                checked={settings.lowPowerGraphics}
                onChange={(checked) => updateSettings({ lowPowerGraphics: checked })}
              />

              <CockpitButton
                variant="secondary"
                size="md"
                icon={<BatteryCharging size={20} className="text-[#2EE6A6]" />}
                onClick={() => {
                  closeParentCenter();
                  setRestRitualPhase('choose_discovery');
                }}
              >
                Проверить подзарядку
              </CockpitButton>
            </div>
          </div>

          {/* Dad Audio Messages (ЦУП) */}
          <section className="cockpit-tile flex flex-col gap-4 rounded-[22px] p-5">
            <div>
              <h3 className="font-display text-[20px] font-bold text-[#FFD166]">
                Послания от папы (ЦУП)
              </h3>
              <p className="text-[14px] font-medium text-[#B8C6E0]">
                Запишите тёплое напутствие — оно хранится только на этом iPad.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {MESSAGE_TARGETS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTargetId(t.id)}
                  className={`font-display min-h-[48px] cursor-pointer rounded-[14px] border px-4 text-[15px] font-bold transition-colors ${
                    targetId === t.id
                      ? 'border-[#FFE8A3]/70 bg-[#FFD166] text-[#131926]'
                      : 'border-[#B8C6E0]/24 bg-[#0F172B]/80 text-[#F4F7FC] hover:bg-[#223359]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!isRecording ? (
                <CockpitButton
                  variant="primary"
                  size="md"
                  icon={<Mic size={20} />}
                  onClick={() => void startRecording()}
                >
                  Записать с микрофона
                </CockpitButton>
              ) : (
                <CockpitButton
                  variant="danger"
                  active
                  size="md"
                  icon={<Square size={18} />}
                  onClick={stopRecording}
                >
                  Стоп ({recordSeconds} с)
                </CockpitButton>
              )}

              <CockpitButton
                variant="secondary"
                size="md"
                icon={<Upload size={19} />}
                onClick={() => uploadAudioInputRef.current?.click()}
              >
                Загрузить MP3/M4A/WAV
              </CockpitButton>
              <input
                ref={uploadAudioInputRef}
                type="file"
                accept="audio/mpeg,audio/mp4,audio/wav,audio/x-m4a,audio/*"
                className="hidden"
                onChange={(e) => void handleUploadAudio(e)}
              />
            </div>

            {audioStatus && (
              <p className="rounded-[12px] bg-[#0F172B]/80 px-3.5 py-2 text-[14px] font-semibold text-[#FFD78A]">
                {audioStatus}
              </p>
            )}

            {dadMessages.length > 0 && (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {dadMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="flex items-center justify-between gap-3 rounded-[16px] border border-[#FFD166]/30 bg-[#0F172B]/80 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="font-display truncate text-[15px] font-bold text-[#F4F7FC]">
                        {msg.title}
                      </div>
                      <div className="text-[12px] font-medium text-[#B8C6E0]">
                        {msg.durationSec > 0 ? `${msg.durationSec} сек` : 'Загруженный файл'}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Прослушать"
                        onClick={() => {
                          audioEngine.unlock();
                          void audioEngine.playDadMessage(msg);
                        }}
                        className="flex h-[48px] w-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-[#2EE6A6]/20 text-[#2EE6A6] hover:bg-[#2EE6A6]/32"
                      >
                        <Play size={20} />
                      </button>
                      <button
                        type="button"
                        aria-label="Удалить послание"
                        onClick={() => void handleDeleteMessage(msg)}
                        className="flex h-[48px] w-[48px] cursor-pointer items-center justify-center rounded-[12px] bg-[#FF6B57]/16 text-[#FF8C7A] hover:bg-[#FF6B57]/28"
                      >
                        <Trash2 size={19} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* What to discuss & try with Dad */}
          <section className="cockpit-tile flex flex-col gap-4 rounded-[22px] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-[20px] font-bold text-[#F4F7FC]">
                  Что обсудить и посмотреть с папой
                </h3>
                <p className="text-[14px] font-medium text-[#B8C6E0]">
                  {snapshot.sparkBranch
                    ? `Сначала идеи по яркой теме «${BRANCH_META[snapshot.sparkBranch].name}».`
                    : 'Живые домашние опыты и вопросы по всем четырём темам.'}
                </p>
              </div>
              {sparkNotice && (
                <span className="rounded-full bg-[#FFD166]/20 px-3.5 py-1.5 text-[13px] font-bold text-[#FFD166]">
                  {sparkNotice}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {orderedPrompts.map((prompt) => {
                const branch = BRANCH_META[prompt.branch];
                const isSpark = snapshot.sparkBranch === prompt.branch;
                return (
                  <article
                    key={prompt.id}
                    className="flex flex-col justify-between gap-3 rounded-[18px] border bg-[#0F172B]/78 p-4"
                    style={{
                      borderColor: isSpark
                        ? `${branch.colorHex}80`
                        : 'rgba(184,198,224,0.2)',
                    }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[12px] font-bold"
                          style={{ backgroundColor: branch.badgeBg, color: branch.colorHex }}
                        >
                          {branch.shortName}
                        </span>
                        {isSpark && (
                          <span className="text-[11px] font-bold text-[#FFD166]">
                            ★ Рекомендация
                          </span>
                        )}
                      </div>
                      <h4 className="font-display text-[17px] font-bold text-[#F4F7FC]">
                        {prompt.title}
                      </h4>
                      <p className="text-[14px] leading-relaxed text-[#B8C6E0]">
                        {prompt.description}
                      </p>
                      {prompt.safetyNote && (
                        <div className="flex items-start gap-2 rounded-[12px] border border-[#FFA94D]/40 bg-[#FFA94D]/12 px-3 py-2 text-[12px] font-semibold text-[#FFD78A]">
                          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                          <span>{prompt.safetyNote}</span>
                        </div>
                      )}
                    </div>

                    <CockpitButton
                      variant="secondary"
                      size="sm"
                      icon={<Star size={16} className="text-[#FFD166]" />}
                      onClick={() => handleSparkConfirm(prompt.branch, prompt.title)}
                      className="w-fit"
                    >
                      Сын сам спросил!
                    </CockpitButton>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Footer: Backup / Restore / Double-protected Reset */}
          <footer className="cockpit-tile flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-5">
            <div className="flex flex-wrap items-center gap-3">
              <CockpitButton
                variant="secondary"
                size="md"
                icon={<Download size={19} />}
                onClick={handleExportJson}
              >
                Скачать JSON
              </CockpitButton>
              <CockpitButton
                variant="secondary"
                size="md"
                icon={<Upload size={19} />}
                onClick={() => importInputRef.current?.click()}
              >
                Восстановить JSON
              </CockpitButton>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => void handleImportFile(e)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex flex-col items-end leading-tight">
                <span className="tabular-nums text-[13px] font-semibold text-[#8FA2C4]">
                  Добронавт v{APP_VERSION}
                </span>
                <span className="text-[11px] font-medium text-[#8FA2C4]/75">
                  Текстуры планет: NASA / Solar System Scope (CC BY 4.0)
                </span>
              </div>
              <CockpitButton
                variant="danger"
                size="md"
                icon={<ShieldAlert size={19} />}
                onClick={() => setResetDialogOpen(true)}
              >
                Сбросить всё
              </CockpitButton>
            </div>

            {backupError && (
              <p className="w-full text-[14px] font-semibold text-[#FFB5A8]">{backupError}</p>
            )}
          </footer>
        </div>
      </div>

      {/* Restore Backup Preview Modal */}
      <AnimatePresence>
        {backupPreview && (
          <motion.div
            key="backup-preview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-[#090E22]/82 px-6"
            role="dialog"
            aria-modal="true"
            aria-label="Подтверждение восстановления копии"
          >
            <div className="cockpit-elevated flex w-full max-w-[440px] flex-col gap-4 rounded-[26px] p-6">
              <h3 className="font-display text-[22px] font-bold text-[#F4F7FC]">
                Восстановить копию?
              </h3>
              <div className="cockpit-tile space-y-1.5 rounded-[16px] p-4 text-[15px] text-[#F4F7FC]">
                <div>Капитан: <strong>{backupPreview.captainName}</strong></div>
                <div>Штампов: <strong>{backupPreview.stampsCount}</strong></div>
                <div>Сессий в Радаре: <strong>{backupPreview.sessionsCount}</strong></div>
              </div>
              <p className="rounded-[12px] border border-[#FFA94D]/40 bg-[#FFA94D]/12 px-3.5 py-2.5 text-[13px] font-medium leading-snug text-[#FFD78A]">
                Голосовые аудиофайлы хранятся только локально в IndexedDB на исходном iPad и не
                переносятся в JSON-файле. Недостающие записи будут пропущены.
              </p>
              <div className="flex justify-end gap-2.5">
                <CockpitButton
                  variant="secondary"
                  size="md"
                  onClick={() => setBackupPreview(null)}
                >
                  Отмена
                </CockpitButton>
                <CockpitButton
                  variant="primary"
                  size="md"
                  onClick={() => {
                    void (async () => {
                      const rawData = backupPreview.envelope.data;
                      const keptMessages: DadMessageSpec[] = [];
                      for (const msg of rawData.dadMessages ?? []) {
                        if (msg.sourceType === 'indexeddb_blob') {
                          const blob = await getDadAudioBlob(msg.storageKey);
                          if (!blob) continue;
                        }
                        keptMessages.push(msg);
                      }
                      importBackupData({
                        ...rawData,
                        dadMessages: keptMessages,
                      });
                      setCaptainDraft(backupPreview.captainName);
                      setBackupPreview(null);
                      audioEngine.syncSettings();
                    })();
                  }}
                >
                  Восстановить
                </CockpitButton>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Double-Protected Reset Dialog (3-second hold button) */}
      <AnimatePresence>
        {resetDialogOpen && (
          <motion.div
            key="reset-confirm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[95] flex items-center justify-center bg-[#090E22]/84 px-6"
            role="dialog"
            aria-modal="true"
            aria-label="Сброс всего прогресса"
          >
            <div className="cockpit-elevated flex w-full max-w-[460px] flex-col gap-4 rounded-[26px] p-6">
              <div className="flex items-center gap-3 text-[#FFB5A8]">
                <ShieldAlert size={28} />
                <h3 className="font-display text-[22px] font-bold text-[#F4F7FC]">
                  Сбросить весь прогресс?
                </h3>
              </div>

              <p className="text-[15px] leading-relaxed text-[#B8C6E0]">
                Будут удалены штампы, журнал, Радар интересов, настройки и голосовые послания от
                папы. Советуем сначала скачать JSON-копию.
              </p>

              <div className="flex flex-col gap-2.5 pt-1">
                <CockpitButton
                  variant="secondary"
                  size="md"
                  icon={<Download size={18} />}
                  onClick={handleExportJson}
                >
                  Сначала скачать JSON-копию
                </CockpitButton>

                <button
                  type="button"
                  onPointerDown={startResetHold}
                  onPointerUp={cancelResetHold}
                  onPointerCancel={cancelResetHold}
                  onContextMenu={(e) => e.preventDefault()}
                  className="font-display relative min-h-[60px] w-full cursor-pointer overflow-hidden rounded-[18px] border border-[#FF6B57]/60 bg-[#3A1E24] text-[17px] font-bold text-[#FFB5A8]"
                  style={{ touchAction: 'none' }}
                >
                  <span
                    className="pointer-events-none absolute inset-y-0 left-0 bg-[#C94A38]/85"
                    style={{ width: `${resetHoldPct * 100}%` }}
                  />
                  <span className="relative z-10">
                    {resetHoldPct > 0
                      ? 'Удерживайте 3 секунды...'
                      : 'Держите 3 сек, чтобы сбросить'}
                  </span>
                </button>

                <CockpitButton
                  variant="ghost"
                  size="md"
                  onClick={() => {
                    cancelResetHold();
                    setResetDialogOpen(false);
                  }}
                >
                  Отмена
                </CockpitButton>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
