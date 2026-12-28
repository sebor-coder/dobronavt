import { CheckCircle2, Target } from 'lucide-react';
import { motion } from 'framer-motion';

export interface MissionBannerProps {
  text: string;
  done?: boolean;
  accentColor?: string;
  className?: string;
}

/**
 * Single crisp 1-line goal pill placed cleanly below the TopBar so a 7-year-old
 * immediately understands "what do I do here?" on every screen.
 */
export function MissionBanner({
  text,
  done = false,
  accentColor = '#FFD166',
  className = '',
}: MissionBannerProps) {
  const iconColor = done ? '#2EE6A6' : accentColor;
  const borderColor = done ? 'rgba(46, 230, 166, 0.72)' : 'rgba(255, 209, 102, 0.62)';
  const bgColor = done ? 'rgba(14, 42, 38, 0.88)' : 'rgba(15, 24, 48, 0.86)';

  return (
    <div className={`pointer-events-none flex w-full justify-center px-3 ${className}`}>
      <motion.div
        key={`${done ? 'done' : 'active'}:${text}`}
        initial={{ opacity: 0.7, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="inline-flex max-w-[min(680px,84vw)] items-center gap-2 rounded-full border px-4 py-1.5 text-center shadow-lg backdrop-blur-md"
        style={{ backgroundColor: bgColor, borderColor }}
      >
        {done ? (
          <CheckCircle2 size={18} strokeWidth={2.5} className="shrink-0" style={{ color: iconColor }} />
        ) : (
          <Target size={18} strokeWidth={2.5} className="shrink-0" style={{ color: iconColor }} />
        )}
        <span className="font-display text-[14px] leading-snug font-bold text-[#F4F7FC]">
          {text}
        </span>
      </motion.div>
    </div>
  );
}
