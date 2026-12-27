import { Tablet } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAppStore } from '@/store/useAppStore';
import { OrbiAvatar } from '@/ui/orbi';

export function PortraitGuard() {
  const isPortrait = useAppStore((s) => s.isPortrait);
  if (!isPortrait) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Поверните iPad горизонтально"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#090E22]/96 px-6 text-center"
    >
      <div className="cockpit-elevated flex max-w-[360px] flex-col items-center gap-5 rounded-[28px] p-7">
        <OrbiAvatar mood="thinking" variant="portrait" size={116} />

        <motion.div
          animate={{ rotate: [0, -90, -90, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          className="flex h-[68px] w-[68px] items-center justify-center rounded-[20px] bg-[#38D9F5]/18 text-[#38D9F5]"
        >
          <Tablet size={38} strokeWidth={2.1} />
        </motion.div>

        <h2 className="font-display text-[24px] font-bold leading-snug text-[#F4F7FC]">
          Поверни iPad на бок — так космос намного шире!
        </h2>

        <p className="text-[16px] font-semibold text-[#B8C6E0]">
          Экспедиция на паузе — ничего не потеряется.
        </p>
      </div>
    </div>
  );
}
