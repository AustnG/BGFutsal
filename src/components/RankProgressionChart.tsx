import React, { useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { RankTrajectorySeries } from '../types/league';

interface RankProgressionChartProps {
  gameweeks: number[];
  series: RankTrajectorySeries[];
  playoffSpots: number;
}

export const RankProgressionChart: React.FC<RankProgressionChartProps> = ({
  gameweeks,
  series,
  playoffSpots,
}) => {
  const [highlighted, setHighlighted] = useState<string | null>(null);

  if (gameweeks.length < 2 || series.length === 0) return null;

  const teamCount = series.length;
  const width = 760;
  const height = Math.max(260, teamCount * 28 + 56);
  const padLeft = 36;
  const padRight = 140;
  const padTop = 24;
  const padBottom = 34;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xForGw = (gw: number) => {
    const idx = gameweeks.indexOf(gw);
    if (gameweeks.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (gameweeks.length - 1)) * plotW;
  };

  const yForRank = (rank: number) => {
    if (teamCount <= 1) return padTop + plotH / 2;
    return padTop + ((rank - 1) / (teamCount - 1)) * plotH;
  };

  const cutoffY =
    playoffSpots < teamCount
      ? (yForRank(playoffSpots) + yForRank(playoffSpots + 1)) / 2
      : null;

  return (
    <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#059669]" />
          <h3 className="text-base font-extrabold tracking-tight text-[#0A1526]">
            Rank Progression by Game Week
          </h3>
        </div>
        <span className="text-xs text-[#64748B]">
          Hover or tap a team to isolate its season trajectory
        </span>
      </div>

      <div className="overflow-x-auto clean-scroll">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[580px] h-auto select-none"
          role="img"
          aria-label="Week by week rank progression chart"
        >
          {/* Horizontal rank guide lines */}
          {Array.from({ length: teamCount }, (_, i) => i + 1).map((rank) => {
            const y = yForRank(rank);
            return (
              <g key={rank}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="#F1F5F9"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#94A3B8] text-[10px] font-bold"
                >
                  {rank}
                </text>
              </g>
            );
          })}

          {/* Playoff cutoff dashed line */}
          {cutoffY !== null && (
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={cutoffY}
              y2={cutoffY}
              stroke="#059669"
              strokeWidth="1.25"
              strokeDasharray="4 4"
              opacity="0.65"
            />
          )}

          {/* X-axis gameweek labels */}
          {gameweeks.map((gw) => (
            <text
              key={gw}
              x={xForGw(gw)}
              y={height - 10}
              textAnchor="middle"
              className="fill-[#64748B] text-[10px] font-bold"
            >
              GW {gw}
            </text>
          ))}

          {/* Team smooth bump curves */}
          {series.map((team) => {
            const isActive = highlighted === team.teamName;
            const isDimmed = highlighted !== null && !isActive;
            const strokeColor = /^#(?:fff|ffffff|f8fafc|f1f5f9)$/i.test(team.color.trim())
              ? '#475569'
              : team.color;
            const coords = team.ranks.map((pt) => ({
              x: xForGw(pt.gameweek),
              y: yForRank(pt.rank),
              pt,
            }));
            const smoothPath = coords.reduce((acc, curr, idx) => {
              if (idx === 0) return `M ${curr.x} ${curr.y}`;
              const prev = coords[idx - 1];
              const midX = (prev.x + curr.x) / 2;
              return `${acc} C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
            }, '');
            const last = team.ranks[team.ranks.length - 1];

            return (
              <g
                key={team.teamName}
                onMouseEnter={() => setHighlighted(team.teamName)}
                onMouseLeave={() => setHighlighted(null)}
                onClick={() =>
                  setHighlighted((prev) =>
                    prev === team.teamName ? null : team.teamName
                  )
                }
                className="cursor-pointer transition-opacity duration-150"
                opacity={isDimmed ? 0.18 : 1}
              >
                <path
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isActive ? 3.5 : 2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={smoothPath}
                />
                {coords.map(({ x, y, pt }) => (
                  <circle
                    key={pt.gameweek}
                    cx={x}
                    cy={y}
                    r={isActive ? 4.25 : 3}
                    fill="#FFFFFF"
                    stroke={strokeColor}
                    strokeWidth={2}
                  >
                    <title>
                      {team.teamName} - GW {pt.gameweek}: #{pt.rank} ({pt.points} pts)
                    </title>
                  </circle>
                ))}
                {last && (
                  <text
                    x={width - padRight + 10}
                    y={yForRank(last.rank) + 4}
                    className={`text-[11px] ${
                      isActive
                        ? 'fill-[#0A1526] font-extrabold'
                        : 'fill-[#334155] font-semibold'
                    }`}
                  >
                    {team.teamName.length > 18
                      ? `${team.teamName.slice(0, 17)}...`
                      : team.teamName}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
};
