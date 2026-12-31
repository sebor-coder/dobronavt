import { BookOpen, Globe, Rocket, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';

const LAB_CTA_LABELS: Record<string, string> = {
  'earth-iss': 'Запуск ракеты',
  moon: 'Опыт на Луне',
  sun: 'Зона жизни',
  mars: 'Марсоход',
  mercury: 'День и ночь',
  venus: 'Облака Венеры',
  jupiter: 'Шторм и щит',
  saturn: 'Кольца и океан',
  uranus: 'Ось Урана',
  neptune: 'Ветры и алмазы',
  'black-hole': 'Лучи света',
  nebula: 'Рождение звезды',
  exoplanet: 'Создать планету',
  galaxy: 'Галактика',
};

export interface WorldModeDockProps {
  body: CelestialBodySpec;
  activeMode: 'object' | 'lab';
  /** Compact variant sits cleanly inside lab top rows without overlapping bottom sliders or docks. */
  compact?: boolean;
  className?: string;
}

export function WorldModeDock({
  body,
  activeMode,
  compact = false,
  className = '',
}: WorldModeDockProps) {
  const isFactOverlayOpen = useAppStore((s) => s.isFactOverlayOpen);
  const entry = useAppStore((s) => s.logbook[body.id]);
  const openObject = useAppStore((s) => s.openObject);
  const openLab = useAppStore((s) => s.openLab);
  const setFactOverlayOpen = useAppStore((s) => s.setFactOverlayOpen);

  const unlockedFacts = Math.min(
    body.factCards.length,
    entry?.unlockedFactCardIds.length ?? 0
  );
  const deepCardOpened = Boolean(entry?.deepCardOpened);
  const labLabel = compact ? 'Опыт' : LAB_CTA_LABELS[body.id] ?? 'Опыт';
  const isPlanet = body.mapZone === 'solar_system' && body.id !== 'sun';
  const objectLabel = compact ? (isPlanet ? 'Планета' : 'Осмотр') : 'Осмотр';

  const isObjectActive = activeMode === 'object' && !isFactOverlayOpen;
  const isLabActive = activeMode === 'lab' && !isFactOverlayOpen;
  const isFactsActive = isFactOverlayOpen;

  const btnBase = compact
    ? 'font-display relative flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[14px] px-3 text-[14px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]'
    : 'font-display relative flex min-h-[56px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[18px] px-4 text-[16px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]';

  const iconSize = compact ? 17 : 20;

  return (
    <nav
      aria-label="Режимы мира"
      className={`cockpit-glass pointer-events-auto inline-flex items-center gap-1.5 ${
        compact ? 'rounded-[18px] p-1' : 'rounded-[24px] p-1.5'
      } ${className}`}
    >
      {/* Mode 1: Планета и Срез */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => {
          audioEngine.unlock();
          audioEngine.playSfx('ui_tap');
          setFactOverlayOpen(false);
          if (activeMode !== 'object') {
            openObject(body.id);
          }
        }}
        className={`${btnBase} ${
          isObjectActive
            ? 'border border-[#38D9F5]/75 bg-[#243B68] text-[#8BF9FF]'
            : 'border border-transparent text-[#F4F7FC] hover:bg-[#223359]/80'
        }`}
      >
        <Globe size={iconSize} strokeWidth={2.3} />
        <span>{objectLabel}</span>
      </motion.button>

      {/* Mode 2: Lab CTA (amber highlight inviting from object view; active inside lab) */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => {
          audioEngine.unlock();
          audioEngine.playSfx('ui_tap');
          setFactOverlayOpen(false);
          if (activeMode !== 'lab') {
            openLab(body.id);
          }
        }}
        className={`${btnBase} ${
          activeMode === 'object'
            ? 'border border-[#FFE0A3]/75 bg-[#F5A623] text-[#131926] shadow-[0_4px_18px_rgba(245,166,35,0.44)] hover:bg-[#FFB534]'
            : isLabActive
              ? 'border border-[#FFE0A3]/75 bg-[#F5A623] text-[#131926] shadow-[0_3px_14px_rgba(245,166,35,0.38)]'
              : 'border border-transparent text-[#F4F7FC] hover:bg-[#223359]/80'
        }`}
      >
        <Rocket size={iconSize} strokeWidth={2.4} />
        <span>{labLabel}</span>
      </motion.button>

      {/* Mode 3: Факты */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onClick={() => {
          audioEngine.unlock();
          audioEngine.playSfx('ui_tap');
          setFactOverlayOpen(!isFactOverlayOpen);
        }}
        className={`${btnBase} ${
          isFactsActive
            ? 'border border-[#E5DCFF]/75 bg-[#A78BFA] text-[#1A112E] shadow-[0_3px_14px_rgba(167,139,250,0.4)]'
            : 'border border-transparent text-[#F4F7FC] hover:bg-[#223359]/80'
        }`}
      >
        <BookOpen size={iconSize} strokeWidth={2.3} />
        <span>Факты</span>
        <span
          className={`tabular-nums inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-extrabold ${
            isFactsActive
              ? 'bg-[#1A112E]/18 text-[#1A112E]'
              : 'bg-[#141E36]/85 text-[#B8C6E0]'
          }`}
        >
          {unlockedFacts}/{body.factCards.length}
          {!deepCardOpened && !isFactsActive && (
            <Sparkles size={10} className="text-[#FFD166]" />
          )}
        </span>
      </motion.button>
    </nav>
  );
}
