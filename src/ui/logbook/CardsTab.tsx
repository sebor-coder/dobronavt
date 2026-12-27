import { ArrowUpRight, Lock, Sparkles, Telescope } from 'lucide-react';
import { BRANCH_META } from '@/data/branches';
import { CELESTIAL_BY_ID, STAGE_1_BODY_IDS } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import { BranchIcon, CockpitButton } from '@/ui/components';

export function CardsTab() {
  const logbook = useAppStore((s) => s.logbook);
  const openObject = useAppStore((s) => s.openObject);
  const setFactOverlayOpen = useAppStore((s) => s.setFactOverlayOpen);

  function jumpToFacts(bodyId: string) {
    openObject(bodyId);
    // Open the docked FactCardOverlay right after navigating to object view
    setFactOverlayOpen(true);
  }

  return (
    <div className="scroll-region flex h-full flex-col gap-5 pr-1">
      {STAGE_1_BODY_IDS.map((bodyId) => {
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return null;
        const entry = logbook[bodyId];
        const branch = BRANCH_META[body.primaryBranch];
        const deepOpened = Boolean(entry?.deepCardOpened);

        return (
          <section key={bodyId} className="space-y-2.5">
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2.5">
                <BranchIcon branch={body.primaryBranch} size={20} />
                <h3 className="font-display text-[20px] font-bold text-[#F4F7FC]">
                  {body.name}
                </h3>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[12px] font-bold"
                  style={{ backgroundColor: branch.badgeBg, color: branch.colorHex }}
                >
                  {branch.shortName}
                </span>
              </div>

              <CockpitButton
                variant="ghost"
                size="sm"
                onClick={() => jumpToFacts(bodyId)}
              >
                Открыть
                <ArrowUpRight size={16} />
              </CockpitButton>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {body.factCards.map((card, idx) => {
                const unlocked = Boolean(entry?.unlockedFactCardIds.includes(card.id));
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => jumpToFacts(bodyId)}
                    className="cockpit-tile flex min-h-[118px] cursor-pointer flex-col justify-between gap-2 rounded-[18px] p-3.5 text-left transition-colors hover:bg-[#223359]"
                    style={{
                      borderColor: unlocked ? `${branch.colorHex}55` : 'rgba(184,198,224,0.2)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[#B8C6E0]">
                        Факт {idx + 1}
                      </span>
                      {unlocked ? (
                        <BranchIcon iconKey={card.iconKey} branch={body.primaryBranch} size={18} />
                      ) : (
                        <Lock size={15} className="text-[#8FA2C4]" />
                      )}
                    </div>
                    <div className="font-display text-[16px] font-bold leading-snug text-[#F4F7FC]">
                      {card.title}
                    </div>
                    <div className="text-[12px] font-semibold text-[#B8C6E0]">
                      {unlocked ? 'Прочитано' : 'Нажми, чтобы открыть'}
                    </div>
                  </button>
                );
              })}

              {/* Deep Card */}
              <button
                type="button"
                onClick={() => jumpToFacts(bodyId)}
                className="cockpit-tile flex min-h-[118px] cursor-pointer flex-col justify-between gap-2 rounded-[18px] p-3.5 text-left transition-colors hover:bg-[#2A2D4F]"
                style={{
                  borderColor: deepOpened
                    ? 'rgba(255,209,102,0.7)'
                    : 'rgba(255,209,102,0.32)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#FFD166]">
                    <Telescope size={14} />
                    Глубже!
                  </span>
                  <Sparkles size={16} className="text-[#FFD166]" />
                </div>
                <div className="font-display text-[16px] font-bold leading-snug text-[#F4F7FC]">
                  {body.deepCard.title}
                </div>
                <div className="text-[12px] font-semibold text-[#FFD166]/90">
                  {deepOpened ? 'Исследовано с папой' : 'Вопрос для смелых'}
                </div>
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
