import React from 'react';
import { Star } from 'lucide-react';
import { Division, StandingRow } from '../types/league';
import { navigateTo, teamHash } from '../utils/router';

interface StandingsTableProps {
  division: Division;
  rows: StandingRow[];
  starredTeam: string | null;
  onToggleStarTeam: (teamName: string) => void;
}

export const StandingsTable: React.FC<StandingsTableProps> = ({
  division,
  rows,
  starredTeam,
  onToggleStarTeam,
}) => {
  const isDivA = division.tier === 1 || division.name.toLowerCase().includes('a');
  const playoffSpots = division.playoffSpots || 8;
  const adjustments = rows.filter((r) => r.pointsAdjustment !== 0 || r.status === 'withdrawn');

  return (
    <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
      <div
        className={`px-3.5 sm:px-5 py-3 flex items-center justify-between text-white ${
          isDivA ? 'div-a-gradient' : 'div-b-gradient'
        }`}
      >
        <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider">
          {division.name} Standings
        </h2>
        <span className="text-[11px] font-bold text-white/85 tabular-nums">
          {rows.length} Teams
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="p-8 text-center text-sm text-[#64748B]">
          No standings recorded for this division yet.
        </div>
      ) : (
        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F4F7FB] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                <th className="py-2.5 pl-3 sm:pl-4 pr-1 w-7 sm:w-10">#</th>
                <th className="py-2.5 px-1.5 sm:px-2">Team</th>
                <th className="py-2.5 px-1 sm:px-2 text-right w-8 sm:w-11">GP</th>
                <th className="py-2.5 px-1 sm:px-2 text-right w-7 sm:w-11">W</th>
                <th className="py-2.5 px-1 sm:px-2 text-right w-7 sm:w-11">D</th>
                <th className="py-2.5 px-1 sm:px-2 text-right w-7 sm:w-11">L</th>
                <th className="py-2.5 px-2 text-right w-12 hidden sm:table-cell">GF</th>
                <th className="py-2.5 px-2 text-right w-12 hidden sm:table-cell">GA</th>
                <th className="py-2.5 px-1 sm:px-2 text-right w-9 sm:w-14">GD</th>
                <th className="py-2.5 pl-1 pr-3 sm:px-3 text-right w-10 sm:w-14">PTS</th>
                <th className="py-2.5 pl-2 pr-4 text-right w-28 hidden md:table-cell">
                  Last 3
                </th>
              </tr>
            </thead>
            <tbody className="text-xs sm:text-sm">
              {rows.map((row, idx) => {
                const isStarred =
                  Boolean(starredTeam) &&
                  starredTeam!.toLowerCase() === row.teamName.toLowerCase();
                const isCutoffRow = idx + 1 === playoffSpots && idx + 1 < rows.length;
                const isWithdrawn = row.status === 'withdrawn';
                const recentThree = row.form.slice(-3);

                return (
                  <tr
                    key={row.teamName}
                    className={`transition-colors ${
                      isCutoffRow
                        ? isDivA
                          ? 'border-b-2 border-b-[#059669]'
                          : 'border-b-2 border-b-[#1E40AF]'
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
                    <td className="py-2.5 sm:py-3 pl-3 sm:pl-4 pr-1 font-black text-xs tabular-nums">
                      <span
                        className={
                          row.rank === 1
                            ? isDivA
                              ? 'text-[#059669]'
                              : 'text-[#1E40AF]'
                            : row.qualifiesForPlayoffs
                              ? 'text-[#0A1526]'
                              : 'text-[#94A3B8]'
                        }
                      >
                        {row.rank}
                      </span>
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

      <div className="px-3.5 sm:px-5 py-2.5 bg-[#F4F7FB] border-t border-[#E2E8F0] flex items-center gap-2 text-xs font-semibold text-[#475569]">
        <span
          className={`w-4 h-0.5 rounded-full inline-block ${
            isDivA ? 'bg-[#059669]' : 'bg-[#1E40AF]'
          }`}
        />
        <span>Top {playoffSpots} teams qualify for Playoffs</span>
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
