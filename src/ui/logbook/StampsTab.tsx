import { ArrowRight, Award, BookOpen, Check, Circle, Star } from 'lucide-react';
import { audioEngine } from '@/audio/AudioEngine';
import { BRANCH_META } from '@/data/branches';
import { CELESTIAL_BY_ID, SOLAR_SYSTEM_BODY_IDS } from '@/data/celestial';
import { useAppStore } from '@/store/useAppStore';
import { BranchIcon, CockpitButton } from '@/ui/components';

export function StampsTab() {
  const logbook = useAppStore((s) => s.logbook);
  const openObject = useAppStore((s) => s.openObject);

  return (
    <div className="scroll-region grid h-full grid-cols-2 gap-3.5 pr-1">
      {SOLAR_SYSTEM_BODY_IDS.map((bodyId) => {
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
            className="cockpit-tile flex flex-col justify-between gap-2.5 rounded-[24px] p-4 transition-colors"
            style={{
              borderColor: coreEarned ? `${branch.colorHex}80` : 'rgba(184,198,224,0.24)',
            }}
          >
            {/* Header: planet badge + title */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border-2 shadow-inner"
                  style={{
                    borderColor: branch.colorHex,
                    background: `radial-gradient(circle at 30% 30%, ${body.visual.primaryColorHex}, #0F172B 85%)`,
                  }}
                >
                  <BranchIcon branch={body.primaryBranch} size={24} color="#F4F7FC" />
                </div>
                <div className="min-w-0">
                  <div
                    className="text-[13px] font-bold uppercase tracking-[0.06em]"
                    style={{ color: branch.colorHex }}
                  >
                    {branch.shortName}
                  </div>
                  <h3 className="font-display truncate text-[21px] font-bold leading-tight text-[#F4F7FC]">
                    {body.name}
                  </h3>
                  <p className="truncate text-[13px] font-medium text-[#B8C6E0]">
                    {body.subtitle}
                  </p>
                </div>
              </div>

              {/* Core stamp emblem */}
              <div
                className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full border-2"
                style={{
                  borderColor: coreEarned ? branch.colorHex : 'rgba(184,198,224,0.28)',
                  backgroundColor: coreEarned ? `${branch.colorHex}26` : 'rgba(15,23,43,0.7)',
                }}
              >
                <Award
                  size={24}
                  color={coreEarned ? branch.colorHex : '#64748B'}
                  strokeWidth={2.2}
                />
              </div>
            </div>

            {/* Center: 3 clear reward chips with real titles and ✓ / ○ */}
            <div className="flex flex-wrap gap-1.5">
              {coreStamp && (
                <div
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-bold"
                  style={{
                    borderColor: coreEarned ? `${branch.colorHex}90` : 'rgba(184,198,224,0.24)',
                    backgroundColor: coreEarned ? `${branch.colorHex}24` : 'rgba(15,23,43,0.7)',
                    color: coreEarned ? '#F4F7FC' : '#B8C6E0',
                  }}
                >
                  {coreEarned ? (
                    <Check size={15} style={{ color: branch.colorHex }} strokeWidth={3} />
                  ) : (
                    <Circle size={13} className="text-[#8FA2C4]" />
                  )}
                  <Award size={14} style={{ color: coreEarned ? branch.colorHex : '#8FA2C4' }} />
                  <span>{coreStamp.title}</span>
                </div>
              )}

              {bonusStamps.map((bs) => {
                const earned = Boolean(entry?.earnedStampIds.includes(bs.id));
                return (
                  <div
                    key={bs.id}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-bold"
                    style={{
                      borderColor: earned
                        ? 'rgba(255,209,102,0.7)'
                        : 'rgba(184,198,224,0.22)',
                      backgroundColor: earned
                        ? 'rgba(255,209,102,0.18)'
                        : 'rgba(15,23,43,0.65)',
                      color: earned ? '#FFE8A3' : '#B8C6E0',
                    }}
                  >
                    {earned ? (
                      <Check size={15} className="text-[#FFD166]" strokeWidth={3} />
                    ) : (
                      <Circle size={13} className="text-[#8FA2C4]" />
                    )}
                    <Star
                      size={14}
                      color={earned ? '#FFD166' : '#8FA2C4'}
                      fill={earned ? '#FFD166' : 'none'}
                    />
                    <span>{bs.title}</span>
                  </div>
                );
              })}
            </div>

            {/* Footer: fact counter + Летим! button */}
            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="tabular-nums inline-flex items-center gap-1.5 rounded-full bg-[#0F172B]/80 px-3 py-1.5 text-[14px] font-bold text-[#B8C6E0]">
                <BookOpen size={15} className="text-[#38D9F5]" />
                <span>
                  Факты: {Math.min(body.factCards.length, factsRead)}/{body.factCards.length}
                </span>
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
