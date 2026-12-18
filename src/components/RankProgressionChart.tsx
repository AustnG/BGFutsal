import React, { useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { RankTrajectorySeries } from '../types/league';

interface RankProgressionChartProps {
  gameweeks: number[];
  series: RankTrajectorySeries[];
  playoffSpots: number;
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return false;
  return (r * 299 + g * 587 + b * 114) / 1000 < 75;
}

const BRIGHT_FALLBACKS = ['#38BDF8', '#A7F3D0', '#FDE047', '#F472B6', '#C084FC', '#FB923C'];

export const RankProgressionChart: React.FC<RankProgressionChartProps> = ({
  gameweeks,
  series,
  playoffSpots,
}) => {
  const [highlighted, setHighlighted] = useState<string | null>(null);

  if (gameweeks.length < 2 || series.length === 0) return null;

  const teamCount = series.length;
  const width = 760;
  // Compact, dense height so even 18-team Division B stays short and scannable on mobile
  const height = Math.min(340, Math.max(200, teamCount * 15 + 48));
  const padLeft = 32;
  const padRight = 138;
  const padTop = 18;
  const padBottom = 28;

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
    <section className="bg-[#0A1526] text-white border border-[#1E3252] border-t-4 border-t-[#10B981] rounded-2xl p-4 sm:p-5 shadow-lg space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#34D399]" />
          <h3 className="text-sm font-black uppercase tracking-wider text-white">
            Rank Trend by Game Week
          </h3>
        </div>
        <span className="text-[11px] font-semibold text-[#94A3B8]">
          Hover or tap a team to highlight
        </span>
      </div>

      <div className="overflow-x-auto dark-scroll">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[540px] h-auto select-none"
          role="img"
          aria-label="Week by week rank progression chart"
        >
          {/* Horizontal rank guide lines */}
          {Array.from({ length: teamCount }, (_, i) => i + 1).map((rank) => {
            const y = yForRank(rank);
            const showRankLabel =
              teamCount <= 10 || rank === 1 || rank === playoffSpots || rank === teamCount || rank % 3 === 0;
            return (
              <g key={rank}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="#1E3252"
                  strokeWidth="1"
                  opacity="0.7"
                />
                {showRankLabel && (
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    className="fill-[#94A3B8] text-[9px] font-bold"
                  >
                    {rank}
                  </text>
                )}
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
              stroke="#10B981"
              strokeWidth="1.5"
              strokeDasharray="5 4"
              opacity="0.85"
            />
          )}

          {/* X-axis gameweek labels */}
          {gameweeks.map((gw) => (
            <text
              key={gw}
              x={xForGw(gw)}
              y={height - 8}
              textAnchor="middle"
              className="fill-[#CBD5E1] text-[10px] font-extrabold"
            >
              GW {gw}
            </text>
          ))}

          {/* Team smooth bump curves */}
          {series.map((team, idx) => {
            const isActive = highlighted === team.teamName;
            const isDimmed = highlighted !== null && !isActive;
            const strokeColor = isDarkHex(team.color)
              ? BRIGHT_FALLBACKS[idx % BRIGHT_FALLBACKS.length]
              : team.color;
            const coords = team.ranks.map((pt) => ({
              x: xForGw(pt.gameweek),
              y: yForRank(pt.rank),
              pt,
            }));
            const smoothPath = coords.reduce((acc, curr, i) => {
              if (i === 0) return `M ${curr.x} ${curr.y}`;
              const prev = coords[i - 1];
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
                opacity={isDimmed ? 0.14 : 1}
              >
                <path
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isActive ? 3.5 : 2.1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={smoothPath}
                />
                {coords.map(({ x, y, pt }) => (
                  <circle
                    key={pt.gameweek}
                    cx={x}
                    cy={y}
                    r={isActive ? 4 : 2.4}
                    fill="#0A1526"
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
                    x={width - padRight + 9}
                    y={yForRank(last.rank) + 3.5}
                    className={`text-[10px] ${
                      isActive
                        ? 'fill-white font-black'
                        : 'fill-[#CBD5E1] font-semibold'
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
