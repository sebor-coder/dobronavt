import { Award, Star } from 'lucide-react';
import { motion } from 'framer-motion';
import { BRANCH_META } from '@/data/branches';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';

export interface LabProgressBadgeProps {
  body: CelestialBodySpec;
  className?: string;
}

/**
 * Unified compact reward indicator placed in the TopBar row of ALL 4 labs:
 * 1 Core Stamp emblem (Award) + 2 Bonus Star emblems (Star).
 */
export function LabProgressBadge({ body, className = '' }: LabProgressBadgeProps) {
  const earnedStampIds = useAppStore((s) => s.logbook[body.id]?.earnedStampIds ?? []);
  const coreStamp = body.stamps.find((st) => st.kind === 'core');
  const bonusStamps = body.stamps.filter((st) => st.kind === 'bonus');
  const branchColor = BRANCH_META[body.primaryBranch].colorHex;
  const coreEarned = Boolean(coreStamp && earnedStampIds.includes(coreStamp.id));

  return (
    <div
      className={`pointer-events-auto cockpit-tile flex h-[56px] shrink-0 items-center gap-2 rounded-[20px] px-3.5 ${className}`}
      aria-label={`Награды мира ${body.name}`}
    >
      <motion.span
        key={coreEarned ? 'core-on' : 'core-off'}
        initial={coreEarned ? { scale: 1.32 } : false}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 18 }}
        className="flex h-[32px] w-[32px] items-center justify-center rounded-full border"
        style={{
          borderColor: coreEarned ? branchColor : 'rgba(143,162,196,0.35)',
          backgroundColor: coreEarned ? `${branchColor}28` : 'rgba(15,23,43,0.65)',
        }}
        title={coreStamp?.title}
      >
        <Award
          size={19}
          strokeWidth={2.3}
          color={coreEarned ? branchColor : '#64748B'}
        />
      </motion.span>

      <div className="h-5 w-px bg-[#B8C6E0]/20" aria-hidden="true" />

      <div className="flex items-center gap-1.5">
        {bonusStamps.map((bs) => {
          const earned = earnedStampIds.includes(bs.id);
          return (
            <motion.span
              key={`${bs.id}-${earned ? 'on' : 'off'}`}
              initial={earned ? { scale: 1.3 } : false}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 18 }}
              className="flex h-[26px] w-[26px] items-center justify-center"
              title={bs.title}
            >
              <Star
                size={20}
                className={earned ? 'text-[#FFD166]' : 'text-[#8FA2C4]/45'}
                fill={earned ? '#FFD166' : 'none'}
              />
            </motion.span>
          );
        })}
      </div>
    </div>
  );
}
