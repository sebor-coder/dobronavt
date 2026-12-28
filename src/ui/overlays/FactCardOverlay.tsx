import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Square,
  Telescope,
  Volume2,
  X,
} from 'lucide-react';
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
  const tabEnteredAtRef = useRef<number>(Date.now());

  const branchColor = BRANCH_META[body.primaryBranch].colorHex;
  const totalTabs = body.factCards.length + 1; // 3 facts + Deep card
  const isDeepTab = tabIndex === body.factCards.length;
  const currentFact = !isDeepTab ? body.factCards[tabIndex] : null;
  const activeCardId = isDeepTab ? body.deepCard.id : currentFact?.id ?? '';

  const activeCardIdRef = useRef(activeCardId);
  activeCardIdRef.current = activeCardId;

  // Subscribe to live voiceover playback state from AudioEngine
  useEffect(() => {
    return audioEngine.subscribeSpeaking((speaking) => {
      setIsSpeaking(speaking);
    });
  }, []);

  useEffect(() => {
    if (isOpen) {
      setTabIndex(Math.min(Math.max(0, initialTabIndex), body.factCards.length));
    } else if (activeCardIdRef.current && audioEngine.getCurrentVoiceKey() === activeCardIdRef.current) {
      audioEngine.stopVoice();
    }
  }, [isOpen, initialTabIndex, body.id, body.factCards.length]);

  // Stop voice on unmount only if this overlay owns the currently playing card voice
  useEffect(() => {
    return () => {
      const id = activeCardIdRef.current;
      if (id && audioEngine.getCurrentVoiceKey() === id) {
        audioEngine.stopVoice();
      }
    };
  }, []);

  // Stop previous card voice when switching tabs + track honest dwell time
  useEffect(() => {
    if (!isOpen) return;
    const thisCardId = activeCardId;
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
      if (thisCardId && audioEngine.getCurrentVoiceKey() === thisCardId) {
        audioEngine.stopVoice();
      }
    };
  }, [
    isOpen,
    tabIndex,
    activeCardId,
    body.id,
    body.primaryBranch,
    isDeepTab,
    currentFact,
    unlockFactCard,
    markDeepCardOpened,
    trackRadar,
  ]);

  function handleClose() {
    audioEngine.unlock();
    if (activeCardId && audioEngine.getCurrentVoiceKey() === activeCardId) {
      audioEngine.stopVoice();
    }
    audioEngine.playSfx('ui_tap');
    setFactOverlayOpen(false);
  }

  function handleListenToggle() {
    audioEngine.unlock();
    if (isSpeaking && activeCardId && audioEngine.getCurrentVoiceKey() === activeCardId) {
      audioEngine.stopVoice();
      return;
    }
    if (!activeCardId) return;
    void audioEngine.playOrbiVoice(activeCardId, isDeepTab ? 'curious' : 'happy', undefined, {
      manual: true,
      skipChirp: true,
    });
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="fact-card-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={handleClose}
          className="fixed inset-x-0 bottom-0 z-40 flex items-start justify-center bg-[#060A1A]/74 px-6 pt-4 pb-6 backdrop-blur-md"
          style={{ top: 'max(84px, calc(env(safe-area-inset-top) + 64px))' }}
        >
          <motion.aside
            key="fact-card-overlay"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            aria-label={`Факты: ${body.name}`}
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto w-[min(600px,92vw)]"
          >
            <div className="cockpit-elevated flex flex-col gap-3.5 rounded-[28px] p-5">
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
                            ? {
                                backgroundColor: branchColor,
                                borderColor: 'rgba(255,255,255,0.5)',
                              }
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
                  onClick={handleClose}
                  className="flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-[14px] bg-[#141E36]/80 text-[#B8C6E0] hover:text-[#F4F7FC]"
                >
                  <X size={22} />
                </button>
              </div>

              {/* Content Area */}
              <div className="cockpit-tile flex min-h-[210px] flex-col justify-between gap-3.5 rounded-[22px] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px]"
                      style={{
                        backgroundColor: isDeepTab
                          ? 'rgba(255, 209, 102, 0.2)'
                          : `${branchColor}25`,
                      }}
                    >
                      {isDeepTab ? (
                        <Sparkles size={22} className="text-[#FFD166]" />
                      ) : (
                        <BranchIcon
                          iconKey={currentFact?.iconKey}
                          branch={body.primaryBranch}
                          size={22}
                        />
                      )}
                    </span>
                    <h3 className="font-display text-[22px] font-bold leading-tight text-[#F4F7FC]">
                      {isDeepTab ? body.deepCard.title : currentFact?.title}
                    </h3>
                  </div>

                  {/* Prominent Слушать / Стоп button wired to real MP3 voiceover */}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={handleListenToggle}
                    aria-label={isSpeaking ? 'Остановить озвучку' : 'Слушать озвучку Орби'}
                    className={`font-display flex min-h-[48px] shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-[15px] font-bold transition-colors ${
                      isSpeaking
                        ? 'border-[#FFE0A3]/80 bg-[#F5A623] text-[#131926] shadow-[0_0_18px_rgba(245,166,35,0.4)]'
                        : 'border-[#38D9F5]/60 bg-[#38D9F5]/18 text-[#A8F0FF] hover:bg-[#38D9F5]/28'
                    }`}
                  >
                    {isSpeaking ? (
                      <>
                        <Square size={16} fill="currentColor" />
                        <span>Стоп</span>
                      </>
                    ) : (
                      <>
                        <motion.span
                          animate={{ scale: [1, 1.1, 1] }}
                          transition={{ duration: 2.2, repeat: Infinity }}
                          className="inline-flex"
                        >
                          <Volume2 size={20} />
                        </motion.span>
                        <span>Слушать</span>
                      </>
                    )}
                  </motion.button>
                </div>

                <p className="text-[20px] font-medium leading-[1.5] text-[#F4F7FC]">
                  {isDeepTab ? body.deepCard.text : currentFact?.text}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {!isDeepTab && currentFact?.termTag ? (
                    <span
                      className="inline-flex items-center rounded-full border bg-[#0F172B]/90 px-3.5 py-1.5 text-[14px] font-bold text-[#F4F7FC]"
                      style={{
                        borderColor: `${branchColor}75`,
                      }}
                    >
                      Слово: <span className="ml-1 text-[#FFE8A3]">{currentFact.termTag}</span>
                    </span>
                  ) : isDeepTab ? (
                    <span className="inline-flex items-center rounded-full border border-[#FFD166]/55 bg-[#0F172B]/90 px-3.5 py-1.5 text-[14px] font-bold text-[#FFE8A3]">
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
                      handleClose();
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
        </motion.div>
      )}
    </AnimatePresence>
  );
}
