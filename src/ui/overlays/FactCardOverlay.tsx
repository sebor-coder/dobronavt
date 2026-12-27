import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, Telescope, Volume2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { BRANCH_META } from '@/data/branches';
import { useAppStore } from '@/store/useAppStore';
import type { CelestialBodySpec } from '@/types';
import { BranchIcon, CockpitButton } from '@/ui/components';

export interface FactCardOverlayProps {
  body: CelestialBodySpec;
  initialTabIndex?: number;
}

const FACT_DWELL_MS = 4000;
const DEEP_DWELL_MS = 5000;

export function FactCardOverlay({ body, initialTabIndex = 0 }: FactCardOverlayProps) {
  const isOpen = useAppStore((s) => s.isFactOverlayOpen);
  const entry = useAppStore((s) => s.logbook[body.id]);
  const setFactOverlayOpen = useAppStore((s) => s.setFactOverlayOpen);
  const unlockFactCard = useAppStore((s) => s.unlockFactCard);
  const markDeepCardOpened = useAppStore((s) => s.markDeepCardOpened);
  const trackRadar = useAppStore((s) => s.trackRadar);

  const [tabIndex, setTabIndex] = useState(initialTabIndex);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const speakTimerRef = useRef<number | null>(null);
  const tabEnteredAtRef = useRef<number>(Date.now());

  const branchColor = BRANCH_META[body.primaryBranch].colorHex;
  const totalTabs = body.factCards.length + 1; // 3 facts + Deep card
  const isDeepTab = tabIndex === body.factCards.length;
  const currentFact = !isDeepTab ? body.factCards[tabIndex] : null;

  useEffect(() => {
    if (isOpen) {
      setTabIndex(Math.min(Math.max(0, initialTabIndex), body.factCards.length));
    }
  }, [isOpen, initialTabIndex, body.id, body.factCards.length]);

  // Dwell-time tracking for honest Interest Radar signal
  useEffect(() => {
    if (!isOpen) return;
    tabEnteredAtRef.current = Date.now();

    if (currentFact) {
      unlockFactCard(body.id, currentFact.id);
    }

    const dwellTarget = isDeepTab ? DEEP_DWELL_MS : FACT_DWELL_MS;
    const timer = window.setTimeout(() => {
      const elapsed = Date.now() - tabEnteredAtRef.current;
      if (isDeepTab) {
        markDeepCardOpened(body.id, Math.max(DEEP_DWELL_MS, elapsed));
      } else if (currentFact) {
        trackRadar({
          type: 'fact_card_read',
          bodyId: body.id,
          branch: body.primaryBranch,
          dedupeKey: currentFact.id,
          dwellMs: Math.max(FACT_DWELL_MS, elapsed),
        });
      }
    }, dwellTarget);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen, tabIndex, body.id, body.primaryBranch, isDeepTab, currentFact, unlockFactCard, markDeepCardOpened, trackRadar]);

  useEffect(() => {
    return () => {
      if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
    };
  }, []);

  function handleSpeak() {
    audioEngine.unlock();
    audioEngine.playOrbiMood(isDeepTab ? 'curious' : 'happy');
    setIsSpeaking(true);
    if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
    speakTimerRef.current = window.setTimeout(() => setIsSpeaking(false), 1800);
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          key="fact-card-overlay"
          initial={{ opacity: 0, y: 28, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          aria-label={`Факты: ${body.name}`}
          className="pointer-events-auto fixed right-6 bottom-7 z-30 w-[min(540px,54vw)]"
          style={{ bottom: 'max(28px, calc(env(safe-area-inset-bottom) + 12px))' }}
        >
          <div className="cockpit-elevated flex flex-col gap-3.5 rounded-[26px] p-5">
            {/* Header + Tabs */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {body.factCards.map((card, idx) => {
                  const active = tabIndex === idx;
                  const unlocked = entry?.unlockedFactCardIds.includes(card.id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.playSfx('ui_tap');
                        setTabIndex(idx);
                      }}
                      className={`font-display min-h-[48px] cursor-pointer rounded-[14px] border px-3.5 text-[14px] font-bold transition-colors ${
                        active
                          ? 'text-[#0B1524]'
                          : 'border-[#B8C6E0]/22 bg-[#141E36]/75 text-[#B8C6E0] hover:text-[#F4F7FC]'
                      }`}
                      style={
                        active
                          ? { backgroundColor: branchColor, borderColor: 'rgba(255,255,255,0.5)' }
                          : undefined
                      }
                    >
                      Факт {idx + 1}
                      {unlocked && !active ? ' •' : ''}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.unlock();
                    audioEngine.playSfx('ui_tap');
                    setTabIndex(body.factCards.length);
                  }}
                  className={`font-display inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-[14px] border px-3.5 text-[14px] font-bold transition-colors ${
                    isDeepTab
                      ? 'border-[#FFE8A3]/70 bg-[#FFD166] text-[#131926]'
                      : 'border-[#FFD166]/40 bg-[#141E36]/75 text-[#FFD166] hover:bg-[#24325B]'
                  }`}
                >
                  <Telescope size={16} />
                  <span>Глубже!</span>
                </button>
              </div>

              <button
                type="button"
                aria-label="Закрыть карточки"
                onClick={() => {
                  audioEngine.unlock();
                  audioEngine.playSfx('ui_tap');
                  setFactOverlayOpen(false);
                }}
                className="flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-[14px] bg-[#141E36]/80 text-[#B8C6E0] hover:text-[#F4F7FC]"
              >
                <X size={22} />
              </button>
            </div>

            {/* Content Area */}
            <div className="cockpit-tile flex min-h-[205px] flex-col justify-between gap-3 rounded-[20px] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[12px]"
                    style={{
                      backgroundColor: isDeepTab
                        ? 'rgba(255, 209, 102, 0.2)'
                        : `${branchColor}25`,
                    }}
                  >
                    {isDeepTab ? (
                      <Sparkles size={21} className="text-[#FFD166]" />
                    ) : (
                      <BranchIcon
                        iconKey={currentFact?.iconKey}
                        branch={body.primaryBranch}
                        size={21}
                      />
                    )}
                  </span>
                  <h3 className="font-display text-[21px] font-bold leading-tight text-[#F4F7FC]">
                    {isDeepTab ? body.deepCard.title : currentFact?.title}
                  </h3>
                </div>

                {/* Speaker button (plays cheerful Orbi blip + pulse; full MP3 in Stage 3) */}
                <motion.button
                  type="button"
                  animate={isSpeaking ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                  transition={isSpeaking ? { duration: 0.6, repeat: Infinity } : undefined}
                  aria-label="Озвучить сигнал Орби"
                  onClick={handleSpeak}
                  className={`flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                    isSpeaking
                      ? 'border-[#38D9F5] bg-[#38D9F5] text-[#0B1524]'
                      : 'border-[#B8C6E0]/28 bg-[#141E36]/85 text-[#38D9F5] hover:bg-[#223359]'
                  }`}
                >
                  <Volume2 size={21} />
                </motion.button>
              </div>

              <p className="text-[20px] font-medium leading-[1.48] text-[#F4F7FC]">
                {isDeepTab ? body.deepCard.text : currentFact?.text}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {!isDeepTab && currentFact?.termTag ? (
                  <span
                    className="inline-flex items-center rounded-full border px-3 py-1 text-[13px] font-bold"
                    style={{
                      borderColor: `${branchColor}55`,
                      backgroundColor: `${branchColor}18`,
                      color: branchColor,
                    }}
                  >
                    Слово: {currentFact.termTag}
                  </span>
                ) : isDeepTab ? (
                  <span className="inline-flex items-center rounded-full border border-[#FFD166]/45 bg-[#FFD166]/14 px-3 py-1 text-[13px] font-bold text-[#FFD166]">
                    Подумай вместе с папой!
                  </span>
                ) : (
                  <span />
                )}
              </div>
            </div>

            {/* Footer Navigation */}
            <div className="flex items-center justify-between gap-3">
              <CockpitButton
                variant="secondary"
                size="md"
                icon={<ChevronLeft size={20} />}
                disabled={tabIndex <= 0}
                onClick={() => setTabIndex((i) => Math.max(0, i - 1))}
              >
                Пред.
              </CockpitButton>

              <span className="tabular-nums text-[14px] font-bold text-[#B8C6E0]">
                {tabIndex + 1} / {totalTabs}
              </span>

              <CockpitButton
                variant={isDeepTab ? 'primary' : 'secondary'}
                size="md"
                onClick={() => {
                  if (isDeepTab) {
                    setFactOverlayOpen(false);
                  } else {
                    setTabIndex((i) => Math.min(totalTabs - 1, i + 1));
                  }
                }}
              >
                {isDeepTab ? 'Понятно!' : 'След.'}
                {!isDeepTab && <ChevronRight size={20} />}
              </CockpitButton>
            </div>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
