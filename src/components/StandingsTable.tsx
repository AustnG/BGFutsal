import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Minus,
  RotateCcw,
  Star,
  Table2,
  TrendingUp,
} from 'lucide-react';
import { Division, StandingRow } from '../types/league';
import { navigateTo, teamHash } from '../utils/router';
import { normalizeName } from '../utils/standings';

interface StandingsTableProps {
  division: Division;
  rows: StandingRow[];
  starredTeam: string | null;
  onToggleStarTeam: (teamName: string) => void;
  rankChangeByTeam?: Map<string, number>;
  previousGameweek?: number;
  latestGameweek?: number;
  canShowTrend?: boolean;
  onChangeViewMode?: (mode: 'table' | 'trajectory') => void;
}

type StandingSortKey = 'rank' | 'gp' | 'wins' | 'draws' | 'losses' | 'gf' | 'ga' | 'gd' | 'points';

export const StandingsTable: React.FC<StandingsTableProps> = ({
  division,
  rows,
  starredTeam,
  onToggleStarTeam,
  rankChangeByTeam,
  previousGameweek,
  latestGameweek,
  canShowTrend = false,
  onChangeViewMode,
}) => {
  const [sortKey, setSortKey] = useState<StandingSortKey>('rank');
  const [sortAsc, setSortAsc] = useState<boolean>(true);

  const isDivA = division.tier === 1 || division.name.toLowerCase().includes('a');
  const playoffSpots = division.playoffSpots || 8;
  const adjustments = rows.filter((r) => r.pointsAdjustment !== 0 || r.status === 'withdrawn');
  const showRankChange = Boolean(rankChangeByTeam && rankChangeByTeam.size > 0);
  const isCustomSorted = sortKey !== 'rank' || !sortAsc;

  const handleSort = (key: StandingSortKey) => {
    if (sortKey === key) {
      setSortAsc((a) => !a);
    } else {
      setSortKey(key);
      setSortAsc(key === 'rank' || key === 'ga' || key === 'losses');
    }
  };

  const resetSort = () => {
    setSortKey('rank');
    setSortAsc(true);
  };

  const sortedRows = useMemo(() => {
    if (!isCustomSorted) return rows;
    return [...rows].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      if (diff !== 0) return sortAsc ? diff : -diff;
      return a.rank - b.rank;
    });
  }, [rows, isCustomSorted, sortKey, sortAsc]);

  const renderSortIndicator = (key: StandingSortKey) => {
    if (sortKey !== key || !isCustomSorted) return null;
    return sortAsc ? (
      <ArrowUp className="w-2.5 h-2.5 inline-block ml-0.5 text-[#059669]" />
    ) : (
      <ArrowDown className="w-2.5 h-2.5 inline-block ml-0.5 text-[#059669]" />
    );
  };

  return (
    <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
      <div
        className={`px-3.5 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-2 text-white ${
          isDivA ? 'div-a-gradient' : 'div-b-gradient'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider truncate">
            {division.name} Standings
          </h2>
          <span className="hidden sm:inline text-[11px] font-bold text-white/75 tabular-nums shrink-0">
            {rows.length} Teams
          </span>
        </div>

        {onChangeViewMode ? (
          <div className="inline-flex p-0.5 rounded-lg bg-black/20 border border-white/15 shrink-0">
            <button
              type="button"
              onClick={() => onChangeViewMode('table')}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-[11px] sm:text-xs font-extrabold bg-white text-[#0A1526] shadow-xs cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
            <button
              type="button"
              disabled={!canShowTrend}
              onClick={() => onChangeViewMode('trajectory')}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-md text-[11px] sm:text-xs font-extrabold transition-colors ${
                !canShowTrend
                  ? 'text-white/35 cursor-not-allowed'
                  : 'text-white/85 hover:text-white cursor-pointer'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Trend</span>
            </button>
          </div>
        ) : (
          <span className="text-[11px] font-bold text-white/85 tabular-nums">
            {rows.length} Teams
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#64748B]">
          No standings recorded for this division yet.
        </div>
      ) : (
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F4F7FB] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] select-none">
                <th
                  onClick={resetSort}
                  title="Official standings rank"
                  className={`py-2.5 pl-3 sm:pl-4 cursor-pointer hover:text-[#0A1526] ${
                    showRankChange ? 'pr-2.5 sm:pr-4 w-16 sm:w-20' : 'pr-1 w-7 sm:w-10'
                  }`}
                >
                  #
                </th>
                <th className="py-2.5 px-1.5 sm:px-2">Team</th>
                <th
                  onClick={() => handleSort('gp')}
                  className="py-2.5 px-1 sm:px-2 text-right w-8 sm:w-11 cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  GP{renderSortIndicator('gp')}
                </th>
                <th
                  onClick={() => handleSort('wins')}
                  className="py-2.5 px-1 sm:px-2 text-right w-7 sm:w-11 cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  W{renderSortIndicator('wins')}
                </th>
                <th
                  onClick={() => handleSort('draws')}
                  className="py-2.5 px-1 sm:px-2 text-right w-7 sm:w-11 cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  D{renderSortIndicator('draws')}
                </th>
                <th
                  onClick={() => handleSort('losses')}
                  className="py-2.5 px-1 sm:px-2 text-right w-7 sm:w-11 cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  L{renderSortIndicator('losses')}
                </th>
                <th
                  onClick={() => handleSort('gf')}
                  className="py-2.5 px-2 text-right w-12 hidden sm:table-cell cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  GF{renderSortIndicator('gf')}
                </th>
                <th
                  onClick={() => handleSort('ga')}
                  className="py-2.5 px-2 text-right w-12 hidden sm:table-cell cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  GA{renderSortIndicator('ga')}
                </th>
                <th
                  onClick={() => handleSort('gd')}
                  className="py-2.5 px-1 sm:px-2 text-right w-9 sm:w-14 cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  GD{renderSortIndicator('gd')}
                </th>
                <th
                  onClick={() => handleSort('points')}
                  className="py-2.5 pl-1 pr-3 sm:px-3 text-right w-10 sm:w-14 cursor-pointer hover:text-[#0A1526] whitespace-nowrap"
                >
                  PTS{renderSortIndicator('points')}
                </th>
                <th className="py-2.5 pl-2 pr-4 sm:pr-5 text-right w-28 hidden md:table-cell">
                  Last 3
                </th>
              </tr>
            </thead>
            <tbody className="text-xs sm:text-sm">
              {sortedRows.map((row, idx) => {
                const isStarred =
                  Boolean(starredTeam) &&
                  starredTeam!.toLowerCase() === row.teamName.toLowerCase();
                const isCutoffRow =
                  !isCustomSorted && idx + 1 === playoffSpots && idx + 1 < rows.length;
                const isWithdrawn = row.status === 'withdrawn';
                const recentThree = row.form.slice(-3);
                const rankDelta = showRankChange
                  ? rankChangeByTeam!.get(normalizeName(row.teamName))
                  : undefined;

                return (
                  <tr
                    key={row.teamName}
                    className={`transition-colors ${
                      isCutoffRow
                        ? isDivA
                          ? 'border-b-2 border-b-[#059669]'
                          : 'border-b-2 border-b-[#2563EB]'
                        : 'border-b border-[#F1F5F9]'
                    } ${
                      isStarred
                        ? 'bg-[#FEF3C7]/45'
                        : row.rank === 1
                          ? isDivA
                            ? 'bg-[#ECFDF5]/65'
                            : 'bg-[#EFF6FF]/65'
                          : idx % 2 === 1
                            ? 'bg-[#F8FAFC]/70'
                            : 'bg-white'
                    } hover:bg-[#F0FDF9]`}
                  >
                    <td
                      className={`py-2.5 sm:py-3 pl-3 sm:pl-4 font-black text-xs tabular-nums ${
                        showRankChange ? 'pr-2.5 sm:pr-4' : 'pr-1'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3.5">
                        <span
                          className={`w-4 text-right shrink-0 ${
                            row.rank === 1
                              ? isDivA
                                ? 'text-[#059669]'
                                : 'text-[#1E40AF]'
                              : row.qualifiesForPlayoffs
                                ? 'text-[#0A1526]'
                                : 'text-[#94A3B8]'
                          }`}
                        >
                          {row.rank}
                        </span>
                        {showRankChange && rankDelta !== undefined && (
                          <span
                            title={
                              rankDelta > 0
                                ? `Up ${rankDelta} ${rankDelta === 1 ? 'spot' : 'spots'} from GW ${previousGameweek ?? ''} to GW ${latestGameweek ?? ''}`
                                : rankDelta < 0
                                  ? `Down ${Math.abs(rankDelta)} ${Math.abs(rankDelta) === 1 ? 'spot' : 'spots'} from GW ${previousGameweek ?? ''} to GW ${latestGameweek ?? ''}`
                                  : `No rank change from GW ${previousGameweek ?? ''} to GW ${latestGameweek ?? ''}`
                            }
                            aria-label={
                              rankDelta > 0
                                ? `Up ${rankDelta} since previous game week`
                                : rankDelta < 0
                                  ? `Down ${Math.abs(rankDelta)} since previous game week`
                                  : 'Unchanged since previous game week'
                            }
                            className={`inline-flex items-center justify-center w-4 shrink-0 ${
                              rankDelta > 0
                                ? 'text-[#059669]'
                                : rankDelta < 0
                                  ? 'text-[#E11D48]'
                                  : 'text-[#CBD5E1]'
                            }`}
                          >
                            {rankDelta > 0 ? (
                              <ChevronUp className="w-4 h-4 stroke-[2.75]" />
                            ) : rankDelta < 0 ? (
                              <ChevronDown className="w-4 h-4 stroke-[2.75]" />
                            ) : (
                              <Minus className="w-3 h-3 stroke-[2.25]" />
                            )}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 sm:py-3 px-1.5 sm:px-2 max-w-[130px] sm:max-w-none">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleStarTeam(row.teamName)}
                          title={isStarred ? 'Unstar team' : `Star ${row.teamName}`}
                          className={`hidden sm:inline-flex shrink-0 cursor-pointer transition-colors ${
                            isStarred
                              ? 'text-[#D97706]'
                              : 'text-[#CBD5E1] hover:text-[#64748B]'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
                        </button>
                        <span
                          className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0 border border-[#CBD5E1]"
                          style={{ backgroundColor: row.color }}
                        />
                        <button
                          type="button"
                          onClick={() => navigateTo(teamHash(row.teamId))}
                          className={`font-extrabold truncate text-left cursor-pointer transition-colors ${
                            isWithdrawn
                              ? 'text-[#94A3B8] line-through'
                              : 'text-[#0A1526] hover:text-[#059669]'
                          }`}
                        >
                          {row.teamName}
                        </button>
                        {row.pointsAdjustment !== 0 && (
                          <span
                            title={row.adjustmentReason || 'Points adjustment applied'}
                            className="hidden sm:inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] tabular-nums shrink-0"
                          >
                            {row.pointsAdjustment > 0
                              ? `+${row.pointsAdjustment}`
                              : row.pointsAdjustment}{' '}
                            adj
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-right text-xs font-medium text-[#475569] tabular-nums">
                      {row.gp}
                    </td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-right text-xs font-bold text-[#0A1526] tabular-nums">
                      {row.wins}
                    </td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-right text-xs text-[#475569] tabular-nums">
                      {row.draws}
                    </td>
                    <td className="py-2.5 sm:py-3 px-1 sm:px-2 text-right text-xs text-[#475569] tabular-nums">
                      {row.losses}
                    </td>
                    <td className="py-2.5 sm:py-3 px-2 text-right text-xs text-[#475569] tabular-nums hidden sm:table-cell">
                      {row.gf}
                    </td>
                    <td className="py-2.5 sm:py-3 px-2 text-right text-xs text-[#475569] tabular-nums hidden sm:table-cell">
                      {row.ga}
                    </td>
                    <td
                      className={`py-2.5 sm:py-3 px-1 sm:px-2 text-right text-xs font-extrabold tabular-nums ${
                        row.gd > 0
                          ? 'text-[#059669]'
                          : row.gd < 0
                            ? 'text-[#E11D48]'
                            : 'text-[#64748B]'
                      }`}
                    >
                      {row.gd > 0 ? `+${row.gd}` : row.gd}
                    </td>
                    <td className="py-2.5 sm:py-3 pl-1 pr-3 sm:px-3 text-right font-black text-[#0A1526] tabular-nums">
                      {row.points}
                    </td>
                    <td className="py-2.5 sm:py-3 pl-2 pr-4 hidden md:table-cell">
                      <div className="flex items-center justify-end gap-1.5">
                        {recentThree.map((res, i) => {
                          const isLatest = i === recentThree.length - 1;
                          if (isLatest) {
                            return (
                              <span
                                key={i}
                                title={`Most recent match: ${res === 'W' ? 'Win' : res === 'D' ? 'Draw' : 'Loss'}`}
                                className={`w-6 h-6 rounded-full text-[11px] font-black inline-flex items-center justify-center ring-2 ring-[#0A1526] ring-offset-1 ${
                                  res === 'W'
                                    ? 'bg-[#059669] text-white'
                                    : res === 'D'
                                      ? 'bg-[#475569] text-white'
                                      : 'bg-[#E11D48] text-white'
                                }`}
                              >
                                {res}
                              </span>
                            );
                          }
                          return (
                            <span
                              key={i}
                              className={`w-5 h-5 rounded-md text-[10px] font-extrabold inline-flex items-center justify-center ${
                                res === 'W'
                                  ? 'bg-[#D1FAE5] text-[#065F46]'
                                  : res === 'D'
                                    ? 'bg-[#E2E8F0] text-[#475569]'
                                    : 'bg-[#FFE4E6] text-[#BE123C]'
                              }`}
                            >
                              {res}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-3.5 sm:px-5 py-2.5 bg-[#F4F7FB] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#475569]">
        <div className="flex items-center gap-2">
          <span
            className={`w-4 h-0.5 rounded-full inline-block ${
              isDivA ? 'bg-[#059669]' : 'bg-[#2563EB]'
            }`}
          />
          <span>
            {rows.length > 0 && rows.length <= playoffSpots
              ? `All ${rows.length} teams qualify for Playoffs`
              : `Top ${playoffSpots} teams qualify for Playoffs`}
          </span>
        </div>

        {isCustomSorted && (
          <button
            type="button"
            onClick={resetSort}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#CBD5E1] hover:border-[#059669] text-[11px] font-extrabold text-[#0A1526] hover:text-[#059669] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Rank Order</span>
          </button>
        )}
      </div>

      {adjustments.length > 0 && (
        <div className="px-3.5 sm:px-5 py-3 bg-[#FFFBEB] border-t border-[#FDE68A] space-y-1">
          {adjustments.map((row) => (
            <p key={row.teamName} className="text-xs text-[#92400E]">
              <strong className="font-bold text-[#78350F]">{row.teamName}:</strong>{' '}
              {row.pointsAdjustment !== 0 &&
                `${row.pointsAdjustment > 0 ? '+' : ''}${row.pointsAdjustment} pt adjustment${
                  row.adjustmentReason ? ` (${row.adjustmentReason})` : ''
                }`}
              {row.status === 'withdrawn' &&
                `Withdrawn${row.statusNote ? ` (${row.statusNote})` : ''}`}
            </p>
          ))}
        </div>
      )}
    </div>
  );
};
