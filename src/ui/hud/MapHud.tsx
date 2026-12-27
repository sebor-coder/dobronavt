import { BookOpen, Scale, Volume2, VolumeX } from 'lucide-react';
import { motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { getOrbiLine } from '@/data/orbiScripts';
import { useAppStore } from '@/store/useAppStore';
import { OrbiWidget } from '@/ui/orbi';
import { TopBar } from './TopBar';

export function MapHud() {
  const openLogbook = useAppStore((s) => s.openLogbook);
  const toggleMasterMute = useAppStore((s) => s.toggleMasterMute);
  const masterMuted = useAppStore((s) => s.settings.audio.masterMuted);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const logbook = useAppStore((s) => s.logbook);

  const totalStamps = Object.values(logbook).reduce(
    (sum, entry) => sum + entry.earnedStampIds.length,
    0
  );

  function handleOrbiHint() {
    const line = getOrbiLine('map_idle_hint');
    sayOrbi(line.text, line.mood);
    audioEngine.playOrbiMood(line.mood);
  }

  return (
    <div className="safe-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar: Captain badge + Hyperjump battery + Sound & 3s Dad Gear */}
      <TopBar mode="map" showHyperjump showGear />

      {/* Bottom Row: Orbi (left-bottom) + 3 Squircle Portals (right-bottom thumb arc) */}
      <div className="flex items-end justify-between gap-4">
        <div className="pointer-events-auto max-w-[440px]">
          <OrbiWidget bodyId={null} onTapHint={handleOrbiHint} />
        </div>

        <nav
          aria-label="Порталы корабля"
          className="pointer-events-auto flex items-end gap-3"
        >
          {/* Журнал */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94, y: 2 }}
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playSfx('ui_tap');
              openLogbook('stamps');
            }}
            className="cockpit-tile relative flex h-[84px] w-[96px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[22px] border-[#A78BFA]/55 transition-colors hover:bg-[#24325B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA]"
          >
            {totalStamps > 0 && (
              <span className="tabular-nums absolute -top-2 -right-2 flex h-[26px] min-w-[26px] items-center justify-center rounded-full bg-[#A78BFA] px-1.5 text-[12px] font-extrabold text-[#1A112E] shadow-md">
                {totalStamps}
              </span>
            )}
            <BookOpen size={28} strokeWidth={2.2} className="text-[#A78BFA]" />
            <span className="font-display text-[14px] font-bold text-[#F4F7FC]">
              Журнал
            </span>
          </motion.button>

          {/* Сравнить */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94, y: 2 }}
            onClick={() => {
              audioEngine.unlock();
              audioEngine.playSfx('ui_tap');
              openLogbook('compare');
            }}
            className="cockpit-tile flex h-[84px] w-[96px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[22px] border-[#2EE6A6]/55 transition-colors hover:bg-[#24325B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2EE6A6]"
          >
            <Scale size={28} strokeWidth={2.2} className="text-[#2EE6A6]" />
            <span className="font-display text-[14px] font-bold text-[#F4F7FC]">
              Сравнить
            </span>
          </motion.button>

          {/* Звук */}
          <motion.button
            type="button"
            whileTap={{ scale: 0.94, y: 2 }}
            onClick={() => {
              audioEngine.unlock();
              toggleMasterMute();
              audioEngine.syncSettings();
              if (masterMuted) {
                audioEngine.playSfx('ui_tap');
              }
            }}
            className="cockpit-tile flex h-[84px] w-[96px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[22px] border-[#38D9F5]/55 transition-colors hover:bg-[#24325B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]"
          >
            {masterMuted ? (
              <VolumeX size={28} strokeWidth={2.2} className="text-[#B8C6E0]" />
            ) : (
              <Volume2 size={28} strokeWidth={2.2} className="text-[#38D9F5]" />
            )}
            <span className="font-display text-[14px] font-bold text-[#F4F7FC]">
              {masterMuted ? 'Тихо' : 'Звук'}
            </span>
          </motion.button>
        </nav>
      </div>
    </div>
  );
}
