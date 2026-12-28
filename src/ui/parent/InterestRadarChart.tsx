import { BRANCH_META, INTEREST_BRANCH_IDS } from '@/data/branches';
import type { InterestBranch, InterestRadarSnapshot } from '@/types';

export interface InterestRadarChartProps {
  snapshot: InterestRadarSnapshot;
}

const CX = 170;
const CY = 136;
const MAX_R = 88;

const AXIS_ANGLES: Record<InterestBranch, number> = {
  rocketry: -Math.PI / 2, // top
  physics: 0, // right
  planets: Math.PI / 2, // bottom
  deep_space: Math.PI, // left
};

function pointAt(branch: InterestBranch, ratio: number): { x: number; y: number } {
  const angle = AXIS_ANGLES[branch];
  const r = MAX_R * ratio;
  return {
    x: CX + Math.cos(angle) * r,
    y: CY + Math.sin(angle) * r,
  };
}

function diamondPoints(ratio: number): string {
  return INTEREST_BRANCH_IDS.map((b) => {
    const p = pointAt(b, ratio);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');
}

export function InterestRadarChart({ snapshot }: InterestRadarChartProps) {
  const isReady = snapshot.status === 'ready';

  const polygonPoints = INTEREST_BRANCH_IDS.map((b) => {
    const rawPct = isReady ? snapshot.sharePct[b] : 25;
    // Scale sharePct so ~50% reaches near outer ring for clear visual readability
    const ratio = Math.min(1, Math.max(0.14, rawPct / 50));
    const p = pointAt(b, ratio);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="cockpit-tile flex flex-col gap-4 rounded-[22px] p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-[20px] font-bold text-[#F4F7FC]">
            Радар интересов
          </h3>
          <p className="text-[12px] font-semibold text-[#8FA2C4]">
            Строго локально на этом iPad
          </p>
        </div>
        {snapshot.sparkBranch && (
          <span
            className="rounded-full px-3 py-1 text-[12px] font-bold"
            style={{
              backgroundColor: BRANCH_META[snapshot.sparkBranch].badgeBg,
              color: BRANCH_META[snapshot.sparkBranch].colorHex,
            }}
          >
            Искра: {BRANCH_META[snapshot.sparkBranch].shortName}
          </span>
        )}
      </div>

      {/* 4-axis SVG diamond radar */}
      <div className="flex items-center justify-center">
        <svg
          width="340"
          height="272"
          viewBox="0 0 340 272"
          role="img"
          aria-label="Диаграмма Радара интересов по 4 направлениям"
          className="max-w-full"
        >
          {/* Reference diamonds */}
          {[0.33, 0.66, 1].map((r) => (
            <polygon
              key={r}
              points={diamondPoints(r)}
              fill="none"
              stroke="rgba(184, 198, 224, 0.2)"
              strokeWidth="1.2"
              strokeDasharray={r === 1 ? undefined : '4 4'}
            />
          ))}

          {/* Axes */}
          {INTEREST_BRANCH_IDS.map((b) => {
            const outer = pointAt(b, 1);
            return (
              <line
                key={b}
                x1={CX}
                y1={CY}
                x2={outer.x}
                y2={outer.y}
                stroke="rgba(184, 198, 224, 0.24)"
                strokeWidth="1.2"
              />
            );
          })}

          {/* Data polygon */}
          <polygon
            points={polygonPoints}
            fill={isReady ? 'rgba(56, 217, 245, 0.22)' : 'rgba(184, 198, 224, 0.12)'}
            stroke={isReady ? '#38D9F5' : '#8FA2C4'}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />

          {/* Colored branch dots */}
          {INTEREST_BRANCH_IDS.map((b) => {
            const rawPct = isReady ? snapshot.sharePct[b] : 25;
            const ratio = Math.min(1, Math.max(0.14, rawPct / 50));
            const p = pointAt(b, ratio);
            return (
              <circle
                key={b}
                cx={p.x}
                cy={p.y}
                r="6"
                fill={BRANCH_META[b].colorHex}
                stroke="#0F172B"
                strokeWidth="2"
              />
            );
          })}

          {/* Axis Labels */}
          <text
            x={CX}
            y={22}
            textAnchor="middle"
            fill={BRANCH_META.rocketry.colorHex}
            fontSize="13"
            fontWeight="700"
          >
            Ракеты {isReady ? `${snapshot.sharePct.rocketry}%` : ''}
          </text>
          <text
            x={CX + MAX_R + 10}
            y={CY + 4}
            textAnchor="start"
            fill={BRANCH_META.physics.colorHex}
            fontSize="13"
            fontWeight="700"
          >
            Физика
          </text>
          {isReady && (
            <text
              x={CX + MAX_R + 10}
              y={CY + 20}
              textAnchor="start"
              fill="#B8C6E0"
              fontSize="12"
              fontWeight="700"
            >
              {snapshot.sharePct.physics}%
            </text>
          )}
          <text
            x={CX}
            y={CY + MAX_R + 24}
            textAnchor="middle"
            fill={BRANCH_META.planets.colorHex}
            fontSize="13"
            fontWeight="700"
          >
            Планеты {isReady ? `${snapshot.sharePct.planets}%` : ''}
          </text>
          <text
            x={CX - MAX_R - 10}
            y={CY + 4}
            textAnchor="end"
            fill={BRANCH_META.deep_space.colorHex}
            fontSize="13"
            fontWeight="700"
          >
            Звёзды
          </text>
          {isReady && (
            <text
              x={CX - MAX_R - 10}
              y={CY + 20}
              textAnchor="end"
              fill="#B8C6E0"
              fontSize="12"
              fontWeight="700"
            >
              {snapshot.sharePct.deep_space}%
            </text>
          )}
        </svg>
      </div>

      {/* Honest summaryText */}
      <p className="rounded-[14px] bg-[#0F172B]/80 px-3.5 py-2.5 text-[14px] font-medium leading-snug text-[#F4F7FC]">
        {snapshot.summaryText}
      </p>

      {/* Depth progress bars (0–100%) */}
      <div className="space-y-2.5">
        <div className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#B8C6E0]">
          Глубина исследования тем
        </div>
        {INTEREST_BRANCH_IDS.map((b) => {
          const meta = BRANCH_META[b];
          const depth = snapshot.depthScore[b] ?? 0;
          return (
            <div key={b} className="space-y-1">
              <div className="flex items-center justify-between text-[13px] font-bold">
                <span style={{ color: meta.colorHex }}>{meta.shortName}</span>
                <span className="tabular-nums text-[#B8C6E0]">{depth}%</span>
              </div>
              <div className="h-[10px] w-full overflow-hidden rounded-full bg-[#0F172B]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${depth}%`, backgroundColor: meta.colorHex }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
