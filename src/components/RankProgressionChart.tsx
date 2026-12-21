import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  Minus,
  Star,
  Table2,
  TrendingUp,
  X,
} from 'lucide-react';
import { Division, RankTrajectorySeries } from '../types/league';
import { navigateTo, teamHash } from '../utils/router';

interface RankProgressionChartProps {
  division?: Division;
  gameweeks: number[];
  series: RankTrajectorySeries[];
  playoffSpots: number;
  starredTeam?: string | null;
  onChangeViewMode?: (mode: 'table' | 'trajectory') => void;
}

type FilterMode = 'all' | 'playoffs' | 'top4';

interface ParsedColor {
  hex: string;
  luminance: number;
  isVeryLight: boolean;
  isLight: boolean;
  badgeText: string;
  casingStroke: string;
}

function parseHexColor(hex: string): ParsedColor {
  const clean = (hex || '').replace('#', '').trim();
  const valid = /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(clean);
  if (!valid) {
    return {
      hex: '#475569',
      luminance: 0.12,
      isVeryLight: false,
      isLight: false,
      badgeText: '#FFFFFF',
      casingStroke: '#334155',
    };
  }
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  const isVeryLight = luminance > 0.68;
  const isLight = luminance > 0.45;

  return {
    hex: `#${full.toUpperCase()}`,
    luminance,
    isVeryLight,
    isLight,
    badgeText: isLight ? '#0A1526' : '#FFFFFF',
    casingStroke: luminance > 0.85 ? '#334155' : '#475569',
  };
}

export const RankProgressionChart: React.FC<RankProgressionChartProps> = ({
  division,
  gameweeks,
  series,
  playoffSpots,
  starredTeam,
  onChangeViewMode,
}) => {
  const [hoveredTeam, setHoveredTeam] = useState<string | null>(null);
  const [pinnedTeam, setPinnedTeam] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);

  // Reset local filter/pin when switching divisions or seasons
  useEffect(() => {
    setPinnedTeam(null);
    setHoveredTeam(null);
    setFilterMode('all');
  }, [division?.id, series.length]);

  useEffect(() => {
    const el = chartContainerRef.current;
    if (!el) return;
    const update = () => {
      const next = Math.max(320, Math.floor(el.clientWidth));
      setContainerWidth(next);
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isDivA = division
    ? division.tier === 1 || division.name.toLowerCase().includes('a')
    : true;
  const accentColor = isDivA ? '#059669' : '#1E40AF';

  // Enrich series with resolved color metadata and movement stats
  const enrichedSeries = useMemo(() => {
    return series.map((team, idx) => {
      const hasCustom = team.hasTeamColor !== false;
      const colorInfo = parseHexColor(team.color);
      const firstRank = team.ranks[0]?.rank ?? idx + 1;
      const lastPoint = team.ranks[team.ranks.length - 1];
      const finalRank = lastPoint?.rank ?? idx + 1;
      const finalPoints = lastPoint?.points ?? 0;
      const bestRank = team.ranks.reduce((min, pt) => Math.min(min, pt.rank), finalRank);
      // Positive delta means moved UP the table (lower rank number)
      const delta = firstRank - finalRank;

      return {
        ...team,
        finalRank,
        finalPoints,
        bestRank,
        delta,
        hasCustomColor: hasCustom,
        colorInfo,
      };
    });
  }, [series]);

  if (gameweeks.length < 2 || enrichedSeries.length === 0) return null;

  const teamCount = enrichedSeries.length;
  const rowHeight = teamCount <= 8 ? 38 : teamCount <= 12 ? 34 : 30;
  const topPad = 36;
  const bottomPad = 14;
  const svgHeight = topPad + teamCount * rowHeight + bottomPad;

  const minSvgWidth = Math.max(380, gameweeks.length * 64 + 84);
  const svgWidth = Math.max(containerWidth, minSvgWidth);

  const axisDividerX = 34;
  const padLeft = 58;
  const padRight = 24;
  const plotW = svgWidth - padLeft - padRight;
  const colStep = gameweeks.length > 1 ? plotW / (gameweeks.length - 1) : plotW;
  const shelfHalf = Math.min(11, colStep * 0.14);

  const xForGw = (gw: number) => {
    const idx = gameweeks.indexOf(gw);
    if (gameweeks.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (gameweeks.length - 1)) * plotW;
  };

  const yForRank = (rank: number) => topPad + (rank - 1) * rowHeight + rowHeight / 2;

  const cutoffY =
    playoffSpots > 0 && playoffSpots < teamCount
      ? topPad + playoffSpots * rowHeight
      : null;

  const activeTeamName = hoveredTeam || pinnedTeam;
  const activeTeam = activeTeamName
    ? enrichedSeries.find((t) => t.teamName === activeTeamName) || null
    : null;

  const starredEntry = starredTeam
    ? enrichedSeries.find((t) => t.teamName.toLowerCase() === starredTeam.toLowerCase()) || null
    : null;

  const isTeamInFilter = (finalRank: number) => {
    if (filterMode === 'top4') return finalRank <= 4;
    if (filterMode === 'playoffs') return finalRank <= playoffSpots;
    return true;
  };

  // Paint order: dimmed/unfiltered first, then normal, then active team on very top
  const orderedForPaint = [...enrichedSeries].sort((a, b) => {
    const aActive = a.teamName === activeTeamName ? 2 : isTeamInFilter(a.finalRank) ? 1 : 0;
    const bActive = b.teamName === activeTeamName ? 2 : isTeamInFilter(b.finalRank) ? 1 : 0;
    if (aActive !== bActive) return aActive - bActive;
    return b.finalRank - a.finalRank;
  });

  // Build crisp geometric broadcast polyline with flat horizontal anchor shelves at each GW
  const buildBroadcastPath = (coords: { x: number; y: number }[]) => {
    if (coords.length === 0) return '';
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;

    const segments: string[] = [];
    for (let i = 0; i < coords.length; i++) {
      const curr = coords[i];
      if (i === 0) {
        segments.push(`M ${curr.x} ${curr.y}`);
        segments.push(`L ${curr.x + shelfHalf} ${curr.y}`);
      } else if (i === coords.length - 1) {
        segments.push(`L ${curr.x - shelfHalf} ${curr.y}`);
        segments.push(`L ${curr.x} ${curr.y}`);
      } else {
        segments.push(`L ${curr.x - shelfHalf} ${curr.y}`);
        segments.push(`L ${curr.x + shelfHalf} ${curr.y}`);
      }
    }
    return segments.join(' ');
  };

  const togglePin = (teamName: string) => {
    setPinnedTeam((prev) => (prev === teamName ? null : teamName));
  };

  return (
    <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
      {/* Matching Division Broadcast Header */}
      <div
        className={`px-3.5 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-2 text-white ${
          isDivA ? 'div-a-gradient' : 'div-b-gradient'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider truncate">
            {division ? `${division.name} Rank Trend` : 'Rank Trend by Game Week'}
          </h2>
          <span className="hidden sm:inline text-[11px] font-bold text-white/75 tabular-nums shrink-0">
            {gameweeks.length} Game Weeks · {teamCount} Teams
          </span>
        </div>

        {onChangeViewMode ? (
          <div className="inline-flex p-0.5 rounded-lg bg-black/20 border border-white/15 shrink-0">
            <button
              type="button"
              onClick={() => onChangeViewMode('table')}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-[11px] sm:text-xs font-extrabold text-white/85 hover:text-white transition-colors cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('trajectory')}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-[11px] sm:text-xs font-extrabold bg-white text-[#0A1526] shadow-xs cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Trend</span>
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-bold text-white/85 tabular-nums">
            {gameweeks.length} Game Weeks · {teamCount} Teams
          </span>
        )}
      </div>

      {/* Broadcast Filter & Telemetry Strip */}
      <div className="px-3.5 sm:px-5 py-2.5 bg-[#F4F7FB] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2.5">
        {/* Quick focus filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex p-0.5 rounded-lg bg-white border border-[#D5DFEC]">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-[#0A1526] text-white'
                  : 'text-[#475569] hover:text-[#0A1526]'
              }`}
            >
              All ({teamCount})
            </button>
            {playoffSpots < teamCount && (
              <button
                type="button"
                onClick={() => setFilterMode('playoffs')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer ${
                  filterMode === 'playoffs'
                    ? isDivA
                      ? 'bg-[#059669] text-white'
                      : 'bg-[#1E40AF] text-white'
                    : 'text-[#475569] hover:text-[#0A1526]'
                }`}
              >
                Playoff Cut (Top {playoffSpots})
              </button>
            )}
            {teamCount > 6 && (
              <button
                type="button"
                onClick={() => setFilterMode('top4')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer ${
                  filterMode === 'top4'
                    ? 'bg-[#0A1526] text-white'
                    : 'text-[#475569] hover:text-[#0A1526]'
                }`}
              >
                Top 4
              </button>
            )}
          </div>

          {starredEntry && (
            <button
              type="button"
              onClick={() => togglePin(starredEntry.teamName)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold transition-colors cursor-pointer ${
                pinnedTeam === starredEntry.teamName
                  ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                  : 'bg-white border-[#D5DFEC] text-[#475569] hover:border-[#F59E0B] hover:text-[#92400E]'
              }`}
            >
              <Star className="w-3 h-3 fill-current text-[#D97706]" />
              <span className="truncate max-w-[120px]">{starredEntry.teamName}</span>
            </button>
          )}
        </div>

        {/* Active Team Broadcast Readout */}
        {activeTeam ? (
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                style={{
                  backgroundColor: activeTeam.colorInfo.hex,
                  border: activeTeam.colorInfo.isVeryLight
                    ? '1.5px solid #475569'
                    : '1px solid rgba(10, 21, 38, 0.15)',
                }}
              />
              <span className="font-black text-[#0A1526]">{activeTeam.teamName}</span>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-bold tabular-nums text-[#334155]">
              <span className="px-1.5 py-0.5 rounded bg-white border border-[#D5DFEC] font-black text-[#0A1526]">
                #{activeTeam.finalRank}
              </span>
              <span>{activeTeam.finalPoints} pts</span>
              <span className="text-[#64748B]">Best #{activeTeam.bestRank}</span>
              <span
                className={`inline-flex items-center font-extrabold ${
                  activeTeam.delta > 0
                    ? 'text-[#059669]'
                    : activeTeam.delta < 0
                      ? 'text-[#E11D48]'
                      : 'text-[#64748B]'
                }`}
              >
                {activeTeam.delta > 0 ? (
                  <>
                    <ArrowUpRight className="w-3.5 h-3.5" />+{activeTeam.delta}
                  </>
                ) : activeTeam.delta < 0 ? (
                  <>
                    <ArrowDownRight className="w-3.5 h-3.5" />
                    {activeTeam.delta}
                  </>
                ) : (
                  'Even'
                )}
              </span>
            </div>

            {pinnedTeam === activeTeam.teamName && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => navigateTo(teamHash(activeTeam.teamId))}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-[#D5DFEC] text-[11px] font-extrabold text-[#0A1526] hover:border-[#059669] hover:text-[#059669] transition-colors cursor-pointer"
                >
                  <span>Profile</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setPinnedTeam(null)}
                  aria-label="Clear pinned team"
                  className="p-1 rounded bg-white border border-[#D5DFEC] text-[#64748B] hover:text-[#0A1526] transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <span className="text-[11px] font-semibold text-[#64748B]">
            Hover or click any team to inspect its week-by-week path
          </span>
        )}
      </div>

      {/* Synchronized Split Layout: Crisp SVG Tracker + Right Broadcast Leaderboard Rail */}
      <div className="overflow-x-auto clean-scroll">
        <div className="flex min-w-[600px]">
          {/* Left: Precision SVG Position Chart */}
          <div ref={chartContainerRef} className="flex-1 min-w-[360px] bg-white">
            <svg
              width={svgWidth}
              height={svgHeight}
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="block select-none"
              role="img"
              aria-label="Week by week rank progression chart"
            >
              {/* Header band background */}
              <rect
                x={0}
                y={0}
                width={svgWidth}
                height={topPad}
                fill="#F8FAFC"
              />
              <line
                x1={0}
                x2={svgWidth}
                y1={topPad}
                y2={topPad}
                stroke="#E2E8F0"
                strokeWidth="1"
              />

              {/* Left rank column header */}
              <text
                x={axisDividerX - 10}
                y={topPad / 2 + 4}
                textAnchor="end"
                className="fill-[#64748B] text-[10px] font-extrabold uppercase tracking-wider"
              >
                #
              </text>

              {/* Row bands and left-axis rank numbers */}
              {Array.from({ length: teamCount }, (_, i) => i + 1).map((rank) => {
                const rowTop = topPad + (rank - 1) * rowHeight;
                const y = yForRank(rank);
                const isLeader = rank === 1;
                const isPlayoff = rank <= playoffSpots;
                const rowFill = isLeader
                  ? isDivA
                    ? '#ECFDF5'
                    : '#EFF6FF'
                  : rank % 2 === 0
                    ? '#F8FAFC'
                    : '#FFFFFF';

                return (
                  <g key={rank}>
                    <rect
                      x={0}
                      y={rowTop}
                      width={svgWidth}
                      height={rowHeight}
                      fill={rowFill}
                      fillOpacity={isLeader ? 0.65 : 1}
                    />
                    <line
                      x1={0}
                      x2={svgWidth}
                      y1={rowTop + rowHeight}
                      y2={rowTop + rowHeight}
                      stroke="#EEF2F7"
                      strokeWidth="1"
                    />
                    <text
                      x={axisDividerX - 10}
                      y={y + 4}
                      textAnchor="end"
                      className="text-[11px] font-black tabular-nums"
                      fill={
                        isLeader
                          ? accentColor
                          : isPlayoff
                            ? '#0A1526'
                            : '#94A3B8'
                      }
                    >
                      {rank}
                    </text>
                  </g>
                );
              })}

              {/* Crisp vertical divider separating left rank column from GW plot */}
              <line
                x1={axisDividerX}
                x2={axisDividerX}
                y1={0}
                y2={topPad + teamCount * rowHeight}
                stroke="#E2E8F0"
                strokeWidth="1"
              />

              {/* Vertical Game Week guide lines + column headers */}
              {gameweeks.map((gw, idx) => {
                const x = xForGw(gw);
                const isLatest = idx === gameweeks.length - 1;
                return (
                  <g key={gw}>
                    <line
                      x1={x}
                      x2={x}
                      y1={topPad}
                      y2={topPad + teamCount * rowHeight}
                      stroke={isLatest ? '#CBD5E1' : '#E2E8F0'}
                      strokeWidth={isLatest ? 1.25 : 1}
                      strokeDasharray={isLatest ? undefined : '2 3'}
                    />
                    <text
                      x={x}
                      y={topPad / 2 + 4}
                      textAnchor="middle"
                      className="text-[10px] font-extrabold uppercase tracking-wider tabular-nums"
                      fill={isLatest ? '#0A1526' : '#64748B'}
                    >
                      GW {gw}
                    </text>
                  </g>
                );
              })}

              {/* Playoff cutoff dashed line (spans across plot) */}
              {cutoffY !== null && (
                <line
                  x1={axisDividerX}
                  x2={svgWidth}
                  y1={cutoffY}
                  y2={cutoffY}
                  stroke={accentColor}
                  strokeWidth="1.75"
                  strokeDasharray="6 4"
                />
              )}

              {/* Team trajectory vectors */}
              {orderedForPaint.map((team) => {
                const isActive = activeTeamName === team.teamName;
                const inFilter = isTeamInFilter(team.finalRank);
                const isDimmed =
                  (activeTeamName !== null && !isActive) ||
                  (activeTeamName === null && !inFilter);

                const coords = team.ranks.map((pt) => ({
                  x: xForGw(pt.gameweek),
                  y: yForRank(pt.rank),
                  pt,
                }));
                const pathD = buildBroadcastPath(coords);
                const strokeWidth = isActive ? 3.5 : 2.25;
                const needsCasing = team.colorInfo.isVeryLight;

                return (
                  <g
                    key={team.teamName}
                    onMouseEnter={() => setHoveredTeam(team.teamName)}
                    onMouseLeave={() => setHoveredTeam(null)}
                    onClick={() => togglePin(team.teamName)}
                    className="cursor-pointer transition-opacity duration-150"
                    opacity={isDimmed ? 0.13 : activeTeamName ? 1 : 0.88}
                  >
                    {/* Generous invisible hit area for effortless hovering */}
                    <path
                      fill="none"
                      stroke="transparent"
                      strokeWidth={14}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d={pathD}
                    />

                    {/* Subtle white bridge halo at crossings for non-dimmed lines */}
                    {!isDimmed && (
                      <path
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={strokeWidth + (needsCasing ? 4.4 : 2.6)}
                        strokeLinecap="butt"
                        strokeLinejoin="miter"
                        strokeMiterlimit={4}
                        d={pathD}
                        opacity={0.92}
                      />
                    )}

                    {/* Casing stroke for white/silver/yellow/cream kits */}
                    {needsCasing && (
                      <path
                        fill="none"
                        stroke={isActive ? '#0A1526' : team.colorInfo.casingStroke}
                        strokeWidth={strokeWidth + 2}
                        strokeLinecap="butt"
                        strokeLinejoin="miter"
                        strokeMiterlimit={4}
                        d={pathD}
                      />
                    )}

                    {/* Primary true-color broadcast vector */}
                    <path
                      fill="none"
                      stroke={team.colorInfo.hex}
                      strokeWidth={strokeWidth}
                      strokeLinecap="butt"
                      strokeLinejoin="miter"
                      strokeMiterlimit={4}
                      d={pathD}
                    />

                    {/* Crisp square node ticks (at rest) or rank badges (when active) */}
                    {coords.map(({ x, y, pt }) =>
                      isActive ? (
                        <g key={pt.gameweek}>
                          <rect
                            x={x - 11}
                            y={y - 9}
                            width={22}
                            height={18}
                            rx={4}
                            fill={team.colorInfo.hex}
                            stroke={needsCasing ? '#0A1526' : '#FFFFFF'}
                            strokeWidth={1.5}
                          />
                          <text
                            x={x}
                            y={y + 3.5}
                            textAnchor="middle"
                            className="text-[10px] font-black tabular-nums"
                            fill={team.colorInfo.badgeText}
                          >
                            {pt.rank}
                          </text>
                        </g>
                      ) : (
                        <rect
                          key={pt.gameweek}
                          x={x - 2.5}
                          y={y - 2.5}
                          width={5}
                          height={5}
                          rx={1}
                          fill={team.colorInfo.hex}
                          stroke={needsCasing ? team.colorInfo.casingStroke : '#FFFFFF'}
                          strokeWidth={1}
                        />
                      )
                    )}
                  </g>
                );
              })}

              {/* Playoff cutoff pill rendered cleanly above crossing lines */}
              {cutoffY !== null && (
                <g className="pointer-events-none">
                  <rect
                    x={axisDividerX + 8}
                    y={cutoffY - 8.5}
                    width={82}
                    height={17}
                    rx={4}
                    fill="#FFFFFF"
                    stroke={accentColor}
                    strokeWidth="1.25"
                  />
                  <text
                    x={axisDividerX + 49}
                    y={cutoffY + 3}
                    textAnchor="middle"
                    className="text-[8.5px] font-black uppercase tracking-wider"
                    fill={accentColor}
                  >
                    Playoff Cut
                  </text>
                </g>
              )}
            </svg>
          </div>

          {/* Right: Synchronized Broadcast Leaderboard Rail */}
          <div className="w-[218px] sm:w-[258px] shrink-0 border-l border-[#E2E8F0] bg-white">
            {/* Rail Header matching SVG topPad */}
            <div
              style={{ height: topPad }}
              className="px-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]"
            >
              <span>Team</span>
              <div className="flex items-center gap-3">
                <span className="w-8 text-right">Move</span>
                <span className="w-8 text-right">PTS</span>
              </div>
            </div>

            {/* Synchronized team rows */}
            <div>
              {enrichedSeries.map((team, idx) => {
                const isActive = activeTeamName === team.teamName;
                const isPinned = pinnedTeam === team.teamName;
                const inFilter = isTeamInFilter(team.finalRank);
                const isDimmed =
                  (activeTeamName !== null && !isActive) ||
                  (activeTeamName === null && !inFilter);
                const isCutoffRow = idx + 1 === playoffSpots && idx + 1 < teamCount;
                const isLeader = team.finalRank === 1;
                const isStarred =
                  Boolean(starredTeam) &&
                  starredTeam!.toLowerCase() === team.teamName.toLowerCase();

                return (
                  <button
                    key={team.teamName}
                    type="button"
                    style={{ height: rowHeight }}
                    onMouseEnter={() => setHoveredTeam(team.teamName)}
                    onMouseLeave={() => setHoveredTeam(null)}
                    onClick={() => togglePin(team.teamName)}
                    className={`w-full px-3 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer border-b ${
                      isCutoffRow
                        ? isDivA
                          ? 'border-b-2 border-b-[#059669]'
                          : 'border-b-2 border-b-[#1E40AF]'
                        : 'border-b-[#EEF2F7]'
                    } ${
                      isActive
                        ? 'bg-[#F0FDF9]'
                        : isStarred
                          ? 'bg-[#FEF3C7]/45'
                          : isLeader
                            ? isDivA
                              ? 'bg-[#ECFDF5]/65'
                              : 'bg-[#EFF6FF]/65'
                            : idx % 2 === 1
                              ? 'bg-[#F8FAFC]'
                              : 'bg-white'
                    } ${isDimmed ? 'opacity-40' : 'opacity-100'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {/* Crisp vertical team color bar */}
                      <span
                        className="w-1.5 h-4 rounded-xs shrink-0"
                        style={{
                          backgroundColor: team.colorInfo.hex,
                          border: team.colorInfo.isVeryLight
                            ? '1px solid #475569'
                            : 'none',
                        }}
                      />
                      <span
                        className={`text-[11px] font-black tabular-nums w-4 text-right shrink-0 ${
                          isLeader
                            ? isDivA
                              ? 'text-[#059669]'
                              : 'text-[#1E40AF]'
                            : team.finalRank <= playoffSpots
                              ? 'text-[#0A1526]'
                              : 'text-[#94A3B8]'
                        }`}
                      >
                        {team.finalRank}
                      </span>
                      <span
                        className={`text-xs truncate ${
                          isActive || isPinned
                            ? 'font-black text-[#0A1526]'
                            : 'font-bold text-[#1E293B]'
                        }`}
                      >
                        {team.teamName}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span
                        className={`w-8 text-right text-[10px] font-extrabold inline-flex items-center justify-end ${
                          team.delta > 0
                            ? 'text-[#059669]'
                            : team.delta < 0
                              ? 'text-[#E11D48]'
                              : 'text-[#94A3B8]'
                        }`}
                        title={`Moved ${team.delta > 0 ? `up ${team.delta}` : team.delta < 0 ? `down ${Math.abs(team.delta)}` : '0 spots'} since GW ${gameweeks[0]}`}
                      >
                        {team.delta > 0 ? (
                          `+${team.delta}`
                        ) : team.delta < 0 ? (
                          `${team.delta}`
                        ) : (
                          <Minus className="w-3 h-3" />
                        )}
                      </span>
                      <span className="w-8 text-right text-xs font-black text-[#0A1526]">
                        {team.finalPoints}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Matching Broadcast Footer Legend */}
      <div className="px-3.5 sm:px-5 py-2.5 bg-[#F4F7FB] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#475569]">
        <div className="flex items-center gap-2">
          <span
            className="w-4 h-0.5 rounded-full inline-block"
            style={{ backgroundColor: accentColor }}
          />
          <span>
            {playoffSpots < teamCount
              ? `Top ${playoffSpots} qualify for Playoffs`
              : `All ${teamCount} teams qualify for Playoffs`}
          </span>
        </div>
        <span className="text-[11px] text-[#64748B]">
          Move shows rank change from GW {gameweeks[0]} to GW {gameweeks[gameweeks.length - 1]} · Click any team to pin
        </span>
      </div>
    </section>
  );
};
