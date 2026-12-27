import { useEffect } from 'react';
import { Award, BookOpen, Map as MapIcon, RotateCcw, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { BRANCH_META } from '@/data/branches';
import { useAppStore } from '@/store/useAppStore';
import { CockpitButton } from '@/ui/components';

const SPARK_OFFSETS = [
  { x: -64, y: -42 },
  { x: 64, y: -40 },
  { x: -76, y: 8 },
  { x: 76, y: 10 },
  { x: -42, y: 60 },
  { x: 46, y: 58 },
];

export function StampCelebration() {
  const celebration = useAppStore((s) => s.stampCelebration);
  const dismiss = useAppStore((s) => s.dismissStampCelebration);
  const openLogbook = useAppStore((s) => s.openLogbook);
  const goToMap = useAppStore((s) => s.goToMap);
  const reducedMotionOverride = useAppStore((s) => s.settings.reducedMotionOverride);

  const reduced = reducedMotionOverride === 'on';

  useEffect(() => {
    if (celebration) {
      audioEngine.unlock();
      audioEngine.playSfx('stamp_hit');
    }
  }, [celebration]);

  const branchColor = celebration
    ? BRANCH_META[celebration.branch].colorHex
    : '#F5A623';

  return (
    <AnimatePresence>
      {celebration && (
        <motion.div
          key={celebration.stampId}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#090E22]/58 px-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Новый штамп: ${celebration.title}`}
        >
          <motion.div
            initial={{ scale: reduced ? 1 : 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="cockpit-elevated flex w-full max-w-[490px] flex-col items-center gap-5 rounded-[30px] p-7 text-center"
          >
            {/* Stamp badge with localized gentle sparks (NO full-screen flashing) */}
            <div className="relative flex h-[132px] w-[132px] items-center justify-center">
              {!reduced &&
                SPARK_OFFSETS.map((pt, i) => (
                  <motion.span
                    key={i}
                    initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                    animate={{
                      opacity: [0, 1, 0],
                      scale: [0.4, 1.15, 0.5],
                      x: pt.x,
                      y: pt.y,
                    }}
                    transition={{ duration: 0.9, delay: 0.1 + i * 0.04, ease: 'easeOut' }}
                    className="pointer-events-none absolute h-[10px] w-[10px] rounded-full"
                    style={{ backgroundColor: i % 2 === 0 ? '#FFD166' : branchColor }}
                  />
                ))}

              <motion.div
                initial={reduced ? { scale: 1 } : { scale: 1.5, rotate: -10 }}
                animate={{ scale: 1, rotate: -4 }}
                transition={{ type: 'spring', stiffness: 340, damping: 18 }}
                className="flex h-[116px] w-[116px] items-center justify-center rounded-full border-[4px] shadow-[0_12px_30px_rgba(5,9,24,0.5)]"
                style={{
                  borderColor: branchColor,
                  background: `radial-gradient(circle at 32% 28%, ${branchColor}45, #141E36 72%)`,
                }}
              >
                {celebration.kind === 'core' ? (
                  <Award size={56} color={branchColor} strokeWidth={2.2} />
                ) : (
                  <Star size={54} color="#FFD166" fill="#FFD166" strokeWidth={2} />
                )}
              </motion.div>
            </div>

            <div className="space-y-1.5">
              <div
                className="font-display text-[13px] font-bold uppercase tracking-[0.1em]"
                style={{ color: celebration.kind === 'core' ? branchColor : '#FFD166' }}
              >
                {celebration.kind === 'core'
                  ? 'Штамп экспедиции получен!'
                  : 'Звезда любопытства!'}
              </div>
              <h2 className="font-display text-[28px] font-bold leading-tight text-[#F4F7FC]">
                {celebration.title}
              </h2>
              <p className="text-[17px] font-medium leading-relaxed text-[#B8C6E0]">
                {celebration.description}
              </p>
            </div>

            <div className="grid w-full grid-cols-3 gap-2.5 pt-1">
              <CockpitButton
                variant="primary"
                size="md"
                icon={<RotateCcw size={18} />}
                onClick={dismiss}
              >
                Ещё опыт
              </CockpitButton>
              <CockpitButton
                variant="secondary"
                size="md"
                icon={<BookOpen size={18} />}
                onClick={() => {
                  dismiss();
                  openLogbook('stamps');
                }}
              >
                В Журнал
              </CockpitButton>
              <CockpitButton
                variant="secondary"
                size="md"
                icon={<MapIcon size={18} />}
                onClick={() => {
                  dismiss();
                  goToMap();
                }}
              >
                Карта
              </CockpitButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
