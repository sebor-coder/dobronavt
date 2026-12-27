import { useEffect, useState } from 'react';
import { Delete, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { useAppStore } from '@/store/useAppStore';

interface MathChallenge {
  question: string;
  answer: number;
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateChallenge(): MathChallenge {
  const mode = randomInt(0, 2);
  if (mode === 0) {
    const a = randomInt(14, 48);
    const b = randomInt(17, 39);
    return { question: `${a} + ${b} = ?`, answer: a + b };
  }
  if (mode === 1) {
    const a = randomInt(6, 9);
    const b = randomInt(6, 9);
    return { question: `${a} × ${b} = ?`, answer: a * b };
  }
  const a = randomInt(52, 85);
  const b = randomInt(16, 38);
  return { question: `${a} − ${b} = ?`, answer: a - b };
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function ParentalGateModal() {
  const open = useAppStore((s) => s.parentalGateOpen);
  const openParentalGate = useAppStore((s) => s.openParentalGate);
  const openParentCenter = useAppStore((s) => s.openParentCenter);

  const [challenge, setChallenge] = useState<MathChallenge>(() => generateChallenge());
  const [input, setInput] = useState('');
  const [wrongCount, setWrongCount] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setChallenge(generateChallenge());
      setInput('');
      setWrongCount(0);
      setCooldownSec(0);
      setFeedback(null);
    }
  }, [open]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  function pressDigit(d: string) {
    if (cooldownSec > 0) return;
    audioEngine.unlock();
    audioEngine.playSfx('ui_tap');
    setFeedback(null);
    setInput((prev) => (prev.length >= 3 ? prev : prev + d));
  }

  function pressBackspace() {
    if (cooldownSec > 0) return;
    audioEngine.playSfx('ui_tap');
    setFeedback(null);
    setInput((prev) => prev.slice(0, -1));
  }

  function handleSubmit() {
    if (cooldownSec > 0 || !input) return;
    audioEngine.unlock();
    const numeric = Number(input);
    if (numeric === challenge.answer) {
      audioEngine.playSfx('ui_tap');
      openParentCenter();
      return;
    }

    const nextWrong = wrongCount + 1;
    setWrongCount(nextWrong);
    setInput('');
    if (nextWrong >= 3) {
      setCooldownSec(5);
      setWrongCount(0);
      setFeedback('Спроси папу! Попробуем через 5 секунд.');
      setChallenge(generateChallenge());
    } else {
      setFeedback('Не совсем так — попробуйте ещё раз.');
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="parental-gate"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => openParentalGate(false)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#090E22]/78 px-6"
          role="dialog"
          aria-modal="true"
          aria-label="Родительский замок"
        >
          <motion.div
            initial={{ scale: 0.94, y: 14 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 14 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="cockpit-elevated flex w-full max-w-[390px] flex-col gap-4 rounded-[28px] p-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-[44px] w-[44px] items-center justify-center rounded-[14px] bg-[#FFD166]/18 text-[#FFD166]">
                  <ShieldCheck size={24} />
                </span>
                <div>
                  <h2 className="font-display text-[20px] font-bold text-[#F4F7FC]">
                    Вход для папы
                  </h2>
                  <p className="text-[13px] font-medium text-[#B8C6E0]">
                    Решите пример для взрослых
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => openParentalGate(false)}
                className="flex h-[48px] w-[48px] cursor-pointer items-center justify-center rounded-[14px] bg-[#141E36]/80 text-[#B8C6E0] hover:text-[#F4F7FC]"
              >
                <X size={22} />
              </button>
            </div>

            {/* Challenge & Display */}
            <div className="cockpit-tile flex flex-col items-center gap-2 rounded-[20px] p-4">
              <div className="tabular-nums font-display text-[30px] font-bold tracking-[0.02em] text-[#F4F7FC]">
                {challenge.question}
              </div>
              <div className="tabular-nums font-display flex h-[50px] w-full items-center justify-center rounded-[14px] border border-[#B8C6E0]/28 bg-[#0F172B] text-[28px] font-bold text-[#FFD166]">
                {cooldownSec > 0 ? `Пауза: ${cooldownSec} с` : input || '—'}
              </div>
              {feedback && (
                <p className="text-center text-[13px] font-semibold text-[#FFB5A8]">
                  {feedback}
                </p>
              )}
            </div>

            {/* Built-in Numeric Keypad (68×64px, zero <input> keyboard jump) */}
            <div className="grid grid-cols-3 justify-items-center gap-2.5">
              {KEYPAD_DIGITS.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={cooldownSec > 0}
                  onClick={() => pressDigit(digit)}
                  className="tabular-nums font-display flex h-[64px] w-full min-w-[68px] cursor-pointer items-center justify-center rounded-[16px] border border-[#B8C6E0]/24 bg-[#141E36]/90 text-[24px] font-bold text-[#F4F7FC] transition-all hover:bg-[#223359] active:scale-95 disabled:opacity-45"
                >
                  {digit}
                </button>
              ))}

              <button
                type="button"
                disabled={cooldownSec > 0}
                aria-label="Стереть цифру"
                onClick={pressBackspace}
                className="flex h-[64px] w-full min-w-[68px] cursor-pointer items-center justify-center rounded-[16px] border border-[#B8C6E0]/24 bg-[#141E36]/75 text-[#B8C6E0] transition-all hover:bg-[#223359] active:scale-95 disabled:opacity-45"
              >
                <Delete size={24} />
              </button>

              <button
                type="button"
                disabled={cooldownSec > 0}
                onClick={() => pressDigit('0')}
                className="tabular-nums font-display flex h-[64px] w-full min-w-[68px] cursor-pointer items-center justify-center rounded-[16px] border border-[#B8C6E0]/24 bg-[#141E36]/90 text-[24px] font-bold text-[#F4F7FC] transition-all hover:bg-[#223359] active:scale-95 disabled:opacity-45"
              >
                0
              </button>

              <button
                type="button"
                disabled={cooldownSec > 0 || !input}
                onClick={handleSubmit}
                className="font-display flex h-[64px] w-full min-w-[68px] cursor-pointer items-center justify-center rounded-[16px] border border-[#FFD78A]/70 bg-[#F5A623] text-[20px] font-bold text-[#131926] transition-all hover:bg-[#FFB53B] active:scale-95 disabled:opacity-45"
              >
                ОК
              </button>
            </div>

            <button
              type="button"
              onClick={() => openParentalGate(false)}
              className="font-display min-h-[48px] w-full cursor-pointer rounded-[14px] text-[15px] font-bold text-[#B8C6E0] hover:bg-[#1B2847]/70 hover:text-[#F4F7FC]"
            >
              Отмена
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
