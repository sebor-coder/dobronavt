import { ArrowLeft, Gem, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { HYPERJUMP_REQUIRED_CORES, SOLAR_SYSTEM_BODY_IDS } from '@/data/celestial';
import { getCoreStampCount, useAppStore } from '@/store/useAppStore';
import { CockpitButton } from '@/ui/components';
import { TopBar } from '@/ui/hud/TopBar';
import { OrbiAvatar } from '@/ui/orbi';

const UPCOMING_WORLDS = [
  { name: 'Чёрная дыра', color: '#A78BFA' },
  { name: 'Туманность', color: '#38D9F5' },
  { name: 'Экзопланеты', color: '#2EE6A6' },
];

export function HyperjumpTeaser() {
  const captainName = useAppStore((s) => s.profile.captainName) || 'Исследователь';
  const logbook = useAppStore((s) => s.logbook);
  const goToMap = useAppStore((s) => s.goToMap);
  const coreCount = getCoreStampCount(logbook);
  const isReady = coreCount >= HYPERJUMP_REQUIRED_CORES;

  return (
    <div className="safe-hud fixed inset-0 z-30 flex flex-col justify-between bg-[#090E22]/72">
      <TopBar mode="subview" title="Гиперпрыжок" backLabel="В космос" />

      <div className="flex flex-1 items-center justify-center py-4">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="cockpit-glass flex w-full max-w-[820px] items-center gap-7 rounded-[30px] p-7"
        >
          {/* Left: Orbi Amazed + glowing crystal */}
          <div className="relative flex shrink-0 flex-col items-center">
            <div className="animate-gentle-pulse pointer-events-none absolute top-4 h-[190px] w-[190px] rounded-full bg-[#38D9F5]/20 blur-2xl" />
            <OrbiAvatar mood={isReady ? 'amazed' : 'curious'} variant="full" size={210} />
            <div className="cockpit-tile -mt-2 inline-flex items-center gap-2 rounded-full border-[#38D9F5]/55 px-4 py-1.5 text-[14px] font-bold text-[#38D9F5]">
              <Gem size={17} />
              <span className="tabular-nums">
                Заряд: {coreCount}/{SOLAR_SYSTEM_BODY_IDS.length}
              </span>
            </div>
          </div>

          {/* Right: Status & Teaser */}
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-[#FFD166]/60 bg-[#FFD166]/16 px-4 py-1.5 text-[14px] font-bold text-[#FFD166]">
              <Sparkles size={16} />
              <span>
                {isReady
                  ? 'Статус: Старший Капитан'
                  : `До прыжка осталось: ${Math.max(0, HYPERJUMP_REQUIRED_CORES - coreCount)}`}
              </span>
            </div>

            <h2 className="font-display text-[32px] font-bold leading-tight text-[#F4F7FC]">
              {isReady
                ? `Ура, ${captainName}! Врата дальнего космоса почти открыты!`
                : `Дальний космос ждёт тебя, ${captainName}!`}
            </h2>

            <p className="text-[18px] font-medium leading-relaxed text-[#B8C6E0]">
              Новые миры уже строятся в следующем обновлении от папы и нашей команды —
              совсем скоро можно будет прыгнуть ещё дальше!
            </p>

            <div className="flex flex-wrap gap-2.5">
              {UPCOMING_WORLDS.map((w) => (
                <div
                  key={w.name}
                  className="cockpit-tile flex items-center gap-2 rounded-[16px] px-4 py-2.5"
                >
                  <span
                    className="h-[12px] w-[12px] rounded-full"
                    style={{ backgroundColor: w.color, boxShadow: `0 0 10px ${w.color}` }}
                  />
                  <span className="font-display text-[15px] font-bold text-[#F4F7FC]">
                    {w.name}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-1">
              <CockpitButton
                variant="primary"
                size="lg"
                icon={<ArrowLeft size={22} />}
                onClick={goToMap}
              >
                В космос
              </CockpitButton>
            </div>
          </div>
        </motion.div>
      </div>

      <div />
    </div>
  );
}
