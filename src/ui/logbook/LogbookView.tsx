import { Award, BookOpen, Scale, Trophy } from 'lucide-react';
import { audioEngine } from '@/audio/AudioEngine';
import { ALL_BODY_IDS } from '@/data/celestial';
import { getCoreStampCount, useAppStore } from '@/store/useAppStore';
import type { LogbookTab } from '@/types';
import { pluralizeRu } from '@/utils/textTemplate';
import { TopBar } from '@/ui/hud/TopBar';
import { CardsTab } from './CardsTab';
import { CompareTab } from './CompareTab';
import { RecordsTab } from './RecordsTab';
import { StampsTab } from './StampsTab';

const TABS: { id: LogbookTab; label: string; color: string; icon: typeof Award }[] = [
  { id: 'stamps', label: 'Штампы', color: '#F5A623', icon: Award },
  { id: 'cards', label: 'Карточки', color: '#38D9F5', icon: BookOpen },
  { id: 'compare', label: 'Сравнение', color: '#2EE6A6', icon: Scale },
  { id: 'records', label: 'Рекорды', color: '#A78BFA', icon: Trophy },
];

export function LogbookView() {
  const activeTab = useAppStore((s) => s.activeLogbookTab);
  const setLogbookTab = useAppStore((s) => s.setLogbookTab);
  const captainName = useAppStore((s) => s.profile.captainName) || 'Исследователь';
  const rankTitle = useAppStore((s) => s.profile.rankTitle);
  const logbook = useAppStore((s) => s.logbook);

  const coreCount = getCoreStampCount(logbook);

  return (
    <div className="safe-hud fixed inset-0 z-30 flex flex-col gap-4 bg-[#090E22]/78">
      <TopBar
        mode="subview"
        title="Бортовой журнал"
        subtitle={`${rankTitle} ${captainName} • ${coreCount}/${ALL_BODY_IDS.length} ${pluralizeRu(coreCount, 'штамп', 'штампа', 'штампов')}`}
        backLabel="В космос"
      />

      {/* Tab pills */}
      <nav
        aria-label="Разделы Бортового журнала"
        className="flex flex-wrap items-center justify-center gap-2.5"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.playSfx('ui_tap');
                setLogbookTab(tab.id);
              }}
              className="font-display inline-flex min-h-[56px] min-w-[144px] cursor-pointer items-center justify-center gap-2 rounded-[18px] border px-5 text-[17px] font-bold transition-all active:scale-95"
              style={
                active
                  ? {
                      backgroundColor: tab.color,
                      color: '#0B1524',
                      borderColor: 'rgba(255,255,255,0.55)',
                      boxShadow: `0 6px 20px ${tab.color}40`,
                    }
                  : {
                      backgroundColor: 'rgba(27,40,71,0.82)',
                      color: '#F4F7FC',
                      borderColor: 'rgba(184,198,224,0.24)',
                    }
              }
            >
              <Icon size={20} strokeWidth={2.3} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main content container (1 glass panel) */}
      <main className="cockpit-glass min-h-0 flex-1 overflow-hidden rounded-[26px] p-5">
        {activeTab === 'stamps' && <StampsTab />}
        {activeTab === 'cards' && <CardsTab />}
        {activeTab === 'compare' && <CompareTab />}
        {activeTab === 'records' && <RecordsTab />}
      </main>
    </div>
  );
}
