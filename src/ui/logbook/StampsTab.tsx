import { ArrowRight, Award, BookOpen, Star } from 'lucide-react';
import { audioEngine } from '@/audio/AudioEngine';
import { BRANCH_META } from '@/data/branches';
import { CELESTIAL_BY_ID, STAGE_1_BODY_IDS } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import { BranchIcon, CockpitButton } from '@/ui/components';

export function StampsTab() {
  const logbook = useAppStore((s) => s.logbook);
  const openObject = useAppStore((s) => s.openObject);

  return (
    <div className="grid h-full grid-cols-2 grid-rows-2 gap-4">
      {STAGE_1_BODY_IDS.map((bodyId) => {
        const body = CELESTIAL_BY_ID[bodyId];
        if (!body) return null;

        const entry = logbook[bodyId];
        const branch = BRANCH_META[body.primaryBranch];
        const coreStamp = body.stamps.find((s) => s.kind === 'core');
        const bonusStamps = body.stamps.filter((s) => s.kind === 'bonus');
        const coreEarned = Boolean(
          coreStamp && entry?.earnedStampIds.includes(coreStamp.id)
        );
        const factsRead = entry?.unlockedFactCardIds.length ?? 0;

        return (
          <article
            key={bodyId}
            className="cockpit-tile flex flex-col justify-between gap-3 rounded-[24px] p-5 transition-colors"
            style={{
              borderColor: coreEarned ? `${branch.colorHex}80` : 'rgba(184,198,224,0.24)',
            }}
          >
            {/* Header: planet badge + core stamp status */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <div
                  className="flex h-[56px] w-[56px] shrink-0 items-center justify-center rounded-full border-2 shadow-inner"
                  style={{
                    borderColor: branch.colorHex,
                    background: `radial-gradient(circle at 30% 30%, ${body.visual.primaryColorHex}, #0F172B 85%)`,
                  }}
                >
                  <BranchIcon branch={body.primaryBranch} size={26} color="#F4F7FC" />
                </div>
                <div className="min-w-0">
                  <div
                    className="text-[12px] font-bold uppercase tracking-[0.06em]"
                    style={{ color: branch.colorHex }}
                  >
                    {branch.shortName}
                  </div>
                  <h3 className="font-display truncate text-[22px] font-bold text-[#F4F7FC]">
                    {body.name}
                  </h3>
                  <p className="truncate text-[14px] font-medium text-[#B8C6E0]">
                    {body.subtitle}
                  </p>
                </div>
              </div>

              {/* Core stamp emblem */}
              <div
                className="flex h-[56px] w-[56px] shrink-0 flex-col items-center justify-center rounded-full border-2"
                style={{
                  borderColor: coreEarned ? branch.colorHex : 'rgba(184,198,224,0.28)',
                  backgroundColor: coreEarned ? `${branch.colorHex}26` : 'rgba(15,23,43,0.7)',
                }}
                title={coreStamp?.title}
              >
                <Award
                  size={28}
                  color={coreEarned ? branch.colorHex : '#64748B'}
                  strokeWidth={2.2}
                />
              </div>
            </div>

            {/* Footer: 2 bonus stars + fact count + Летим! button */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                {/* Bonus stars */}
                <div className="flex items-center gap-1.5" aria-label="Бонусные звёзды">
                  {bonusStamps.map((bs) => {
                    const earned = Boolean(entry?.earnedStampIds.includes(bs.id));
                    return (
                      <span
                        key={bs.id}
                        title={bs.title}
                        className="flex h-[34px] w-[34px] items-center justify-center rounded-full border"
                        style={{
                          borderColor: earned
                            ? 'rgba(255,209,102,0.7)'
                            : 'rgba(184,198,224,0.22)',
                          backgroundColor: earned
                            ? 'rgba(255,209,102,0.18)'
                            : 'rgba(15,23,43,0.65)',
                        }}
                      >
                        <Star
                          size={18}
                          color={earned ? '#FFD166' : '#64748B'}
                          fill={earned ? '#FFD166' : 'none'}
                        />
                      </span>
                    );
                  })}
                </div>

                {/* Fact counter */}
                <div className="tabular-nums inline-flex items-center gap-1.5 rounded-full bg-[#0F172B]/80 px-3 py-1.5 text-[14px] font-bold text-[#B8C6E0]">
                  <BookOpen size={15} className="text-[#38D9F5]" />
                  <span>
                    {Math.min(body.factCards.length, factsRead)}/{body.factCards.length}
                  </span>
                </div>
              </div>

              <CockpitButton
                variant={coreEarned ? 'secondary' : 'primary'}
                size="md"
                onClick={() => {
                  audioEngine.playSfx('ui_tap');
                  openObject(bodyId);
                }}
              >
                Летим!
                <ArrowRight size={18} />
              </CockpitButton>
            </div>
          </article>
        );
      })}
    </div>
  );
}
