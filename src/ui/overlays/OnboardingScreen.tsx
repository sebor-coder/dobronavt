import { useEffect, useState } from 'react';
import { Rocket, Volume2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';
import { getOrbiLine } from '@/data/orbiScripts';
import { useAppStore } from '@/store/useAppStore';
import { CockpitButton } from '@/ui/components';
import { OrbiAvatar } from '@/ui/orbi';

const QUICK_NAMES = ['Артём', 'Миша', 'Лев', 'Макс', 'Саша'];

export function OnboardingScreen() {
  const droidName = useAppStore((s) => s.profile.droidName);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const sayOrbi = useAppStore((s) => s.sayOrbi);
  const [name, setName] = useState('');
  const [keyboardShiftPx, setKeyboardShiftPx] = useState(0);
  const [hasGreeted, setHasGreeted] = useState(false);

  function playWelcomeVoice() {
    audioEngine.unlock();
    const onb = getOrbiLine('onb_welcome');
    sayOrbi(onb.text, onb.mood, 'onb_welcome');
    void audioEngine.playOrbiVoice('onb_welcome', onb.mood);
    setHasGreeted(true);
  }

  // Gracefully lift the card above the iPadOS software keyboard via visualViewport
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardShiftPx(covered > 60 ? Math.min(covered * 0.65, 190) : 0);
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);

  function handleLaunch() {
    audioEngine.unlock();
    audioEngine.playSfx('ui_tap');
    audioEngine.playOrbiMood('happy');
    completeOnboarding(name);
  }

  return (
    <div className="safe-hud fixed inset-0 z-50 flex items-center justify-center bg-[#060A1A]/72 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.97 }}
        animate={{ opacity: 1, y: -keyboardShiftPx, scale: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="cockpit-glass flex w-full max-w-[820px] items-center gap-7 rounded-[30px] p-7"
      >
        {/* Left: Orbi full portrait */}
        <div className="hidden shrink-0 flex-col items-center justify-center sm:flex">
          <div className="relative flex h-[270px] w-[220px] items-center justify-center">
            <div className="pointer-events-none absolute inset-4 rounded-full bg-[#38D9F5]/14 blur-2xl" />
            <OrbiAvatar mood="happy" variant="full" size={236} />
          </div>
        </div>

        {/* Right: Greeting + Name + Quick Chips + Big CTA */}
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div>
            <div className="font-display text-[13px] font-bold uppercase tracking-[0.14em] text-[#38D9F5]">
              Космическая экспедиция
            </div>
            <h1 className="font-display mt-1 text-[44px] font-bold leading-none tracking-[-0.01em] text-[#F4F7FC]">
              Добронавт
            </h1>
          </div>

          <div className="cockpit-tile flex items-center justify-between gap-3 rounded-[20px] px-4 py-3 text-[18px] font-semibold leading-snug text-[#F4F7FC]">
            <span>Привет! Я {droidName}. Помоги выполнить 4 космических задания! Как тебя звать, Капитан?</span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={playWelcomeVoice}
              aria-label="Послушать приветствие Орби"
              className="flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#38D9F5]/60 bg-[#38D9F5]/18 text-[#A8F0FF] transition-colors hover:bg-[#38D9F5]/28"
            >
              <Volume2 size={22} />
            </motion.button>
          </div>

          <div className="flex flex-col gap-2.5">
            <label htmlFor="captain-name-input" className="sr-only">
              Имя Капитана
            </label>
            <input
              id="captain-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 16))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleLaunch();
              }}
              placeholder="Напиши имя или выбери ниже"
              autoCapitalize="words"
              autoCorrect="off"
              autoComplete="off"
              enterKeyHint="go"
              className="font-display min-h-[58px] w-full rounded-[18px] border border-[#B8C6E0]/35 bg-[#0F172B]/90 px-4 text-[20px] font-semibold text-[#F4F7FC] placeholder-[#8FA2C4] outline-none transition-colors focus:border-[#38D9F5]"
              style={{ fontSize: '20px' }}
            />

            <div className="flex flex-wrap gap-2">
              {QUICK_NAMES.map((preset) => {
                const selected = name.trim() === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      audioEngine.unlock();
                      audioEngine.playSfx('ui_tap');
                      setName(preset);
                      if (!hasGreeted) {
                        playWelcomeVoice();
                      }
                    }}
                    className={`font-display min-h-[48px] cursor-pointer rounded-full border px-4 text-[16px] font-bold transition-all active:scale-95 ${
                      selected
                        ? 'border-[#38D9F5] bg-[#38D9F5] text-[#0B1524]'
                        : 'border-[#B8C6E0]/28 bg-[#1B2847]/85 text-[#F4F7FC] hover:bg-[#263861]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-[13px] font-semibold text-[#B8C6E0]">
              Можно сразу нажать «Летим!»
            </span>
            <CockpitButton
              variant="primary"
              size="lg"
              icon={<Rocket size={24} strokeWidth={2.4} />}
              onClick={handleLaunch}
              className="min-h-[72px] min-w-[210px] text-[22px]"
            >
              ЛЕТИМ!
            </CockpitButton>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
