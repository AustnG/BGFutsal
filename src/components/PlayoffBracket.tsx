import React from 'react';
import { Trophy } from 'lucide-react';
import { Match } from '../types/league';
import {
  compareMatchesChronological,
  formatKickoffTime,
  formatMatchDayHeader,
} from '../utils/dateTime';
import { navigateTo, teamHash } from '../utils/router';
import { resolveTeamColor, resolveTeamId, TeamLookupIndex } from '../utils/standings';

interface PlayoffBracketProps {
  matches: Match[];
  teamLookup: TeamLookupIndex;
}

const ROUND_ORDER: { key: string; label: string }[] = [
  { key: 'QF', label: 'Quarterfinals' },
  { key: 'SF', label: 'Semifinals' },
  { key: 'Final', label: 'Championship Final' },
];

export const PlayoffBracket: React.FC<PlayoffBracketProps> = ({ matches, teamLookup }) => {
  const playoffMatches = matches
    .filter((m) => m.stage === 'playoff')
    .sort(compareMatchesChronological);

  if (playoffMatches.length === 0) return null;

  const grouped = ROUND_ORDER.map((r) => ({
    ...r,
    matches: playoffMatches.filter(
      (m) => m.round.trim().toLowerCase() === r.key.toLowerCase()
    ),
  })).filter((g) => g.matches.length > 0);

  const knownKeys = new Set(ROUND_ORDER.map((r) => r.key.toLowerCase()));
  const otherMatches = playoffMatches.filter(
    (m) => !knownKeys.has(m.round.trim().toLowerCase())
  );
  if (otherMatches.length > 0) {
    grouped.push({ key: 'Other', label: 'Playoff Rounds', matches: otherMatches });
  }

  return (
    <section className="bg-[#0A1526] text-white border border-[#1E3252] border-t-4 border-t-[#F59E0B] rounded-2xl overflow-hidden shadow-lg">
      <div className="px-4 sm:px-5 py-3.5 bg-[#0F1E36] border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#FBBF24]" />
          <h3 className="text-sm font-black uppercase tracking-wider text-white">
            Postseason Playoff Bracket
          </h3>
        </div>
        <span className="text-[11px] font-bold text-[#94A3B8]">Single Elimination</span>
      </div>

      <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        {grouped.map((round) => {
          const isChampRound = round.key === 'Final';
          return (
            <div key={round.key} className="space-y-3">
              <div
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center justify-between ${
                  isChampRound
                    ? 'bg-gradient-to-r from-[#D97706] to-[#F59E0B] text-[#0A1526]'
                    : 'bg-[#162947] text-[#CBD5E1] border border-white/10'
                }`}
              >
                <span>{round.label}</span>
                <span className="tabular-nums opacity-85">{round.matches.length}</span>
              </div>

              <div className="space-y-3">
                {round.matches.map((m) => {
                  const isFinal =
                    m.status === 'final' && m.homeScore !== null && m.awayScore !== null;
                  const hasPk = m.homePk !== null && m.awayPk !== null;
                  const homeWon =
                    isFinal &&
                    (m.homeScore! > m.awayScore! ||
                      (m.homeScore === m.awayScore && hasPk && m.homePk! > m.awayPk!));
                  const awayWon =
                    isFinal &&
                    (m.awayScore! > m.homeScore! ||
                      (m.homeScore === m.awayScore && hasPk && m.awayPk! > m.homePk!));

                  const homeId = resolveTeamId(teamLookup, m.homeTeam);
                  const awayId = resolveTeamId(teamLookup, m.awayTeam);

                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border overflow-hidden ${
                        isChampRound
                          ? 'bg-[#12223C] border-[#F59E0B]/60 shadow-md'
                          : 'bg-[#12223C] border-white/10'
                      }`}
                    >
                      <div className="px-3 py-1.5 bg-[#0F1E36] border-b border-white/10 flex items-center justify-between text-[10px] font-bold text-[#94A3B8]">
                        <span>{formatMatchDayHeader(m.date)}</span>
                        <span className="tabular-nums">{formatKickoffTime(m.time)}</span>
                      </div>

                      <div className="divide-y divide-white/10">
                        {(
                          [
                            {
                              name: m.homeTeam,
                              id: homeId,
                              score: m.homeScore,
                              pk: m.homePk,
                              won: homeWon,
                              color: resolveTeamColor(teamLookup, m.homeTeam, m.seasonId),
                            },
                            {
                              name: m.awayTeam,
                              id: awayId,
                              score: m.awayScore,
                              pk: m.awayPk,
                              won: awayWon,
                              color: resolveTeamColor(teamLookup, m.awayTeam, m.seasonId),
                            },
                          ] as const
                        ).map((side, i) => (
                          <div
                            key={i}
                            className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
                              side.won ? 'bg-[#059669]/20' : ''
                            }`}
                          >
                            <button
                              type="button"
                              disabled={!side.id}
                              onClick={() => side.id && navigateTo(teamHash(side.id))}
                              className={`inline-flex items-center gap-2 min-w-0 text-left ${
                                side.id ? 'cursor-pointer hover:text-[#34D399]' : ''
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                                style={{ backgroundColor: side.color }}
                              />
                              <span
                                className={`text-sm truncate ${
                                  side.won
                                    ? 'font-black text-white'
                                    : 'font-semibold text-[#94A3B8]'
                                }`}
                              >
                                {side.name}
                              </span>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                              {hasPk && side.pk !== null && (
                                <span className="text-[11px] font-extrabold text-[#34D399]">
                                  ({side.pk})
                                </span>
                              )}
                              <span
                                className={`text-sm min-w-[24px] text-center px-1.5 py-0.5 rounded ${
                                  side.won
                                    ? 'bg-[#059669] text-white font-black'
                                    : 'bg-[#0A1526] text-[#CBD5E1] font-bold'
                                }`}
                              >
                                {isFinal ? side.score : '-'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
