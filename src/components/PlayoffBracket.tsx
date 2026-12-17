import React from 'react';
import { Trophy } from 'lucide-react';
import { Match } from '../types/league';
import { compareMatchesChronological, formatKickoffTime, formatMatchDayHeader } from '../utils/dateTime';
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

  // Catch any other playoff rounds if present
  const knownKeys = new Set(ROUND_ORDER.map((r) => r.key.toLowerCase()));
  const otherMatches = playoffMatches.filter(
    (m) => !knownKeys.has(m.round.trim().toLowerCase())
  );
  if (otherMatches.length > 0) {
    grouped.push({ key: 'Other', label: 'Playoff Rounds', matches: otherMatches });
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <Trophy className="w-5 h-5 text-[#D97706]" />
        <h3 className="text-lg font-extrabold tracking-tight text-[#0A1526]">
          Postseason Playoff Bracket
        </h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {grouped.map((round) => (
          <div key={round.key} className="space-y-3">
            <div className="px-3 py-1.5 rounded-lg bg-[#F1F5F9] text-xs font-extrabold uppercase tracking-wider text-[#334155] flex items-center justify-between">
              <span>{round.label}</span>
              <span className="tabular-nums text-[#64748B]">{round.matches.length}</span>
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
                const isChamp = round.key === 'Final';

                return (
                  <div
                    key={m.id}
                    className={`bg-white rounded-xl border overflow-hidden ${
                      isChamp ? 'border-[#D97706]' : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="px-3 py-1.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                      <span>{formatMatchDayHeader(m.date)}</span>
                      <span className="tabular-nums">{formatKickoffTime(m.time)}</span>
                    </div>

                    <div className="divide-y divide-[#F1F5F9]">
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
                            side.won ? 'bg-[#ECFDF5]/50' : ''
                          }`}
                        >
                          <button
                            type="button"
                            disabled={!side.id}
                            onClick={() => side.id && navigateTo(teamHash(side.id))}
                            className={`inline-flex items-center gap-2 min-w-0 text-left ${
                              side.id ? 'cursor-pointer hover:text-[#059669]' : ''
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                              style={{ backgroundColor: side.color }}
                            />
                            <span
                              className={`text-sm truncate ${
                                side.won
                                  ? 'font-extrabold text-[#0A1526]'
                                  : 'font-medium text-[#475569]'
                              }`}
                            >
                              {side.name}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            {hasPk && side.pk !== null && (
                              <span className="text-[11px] font-bold text-[#059669]">
                                ({side.pk})
                              </span>
                            )}
                            <span
                              className={`text-sm ${
                                side.won
                                  ? 'font-extrabold text-[#0A1526]'
                                  : 'font-semibold text-[#64748B]'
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
        ))}
      </div>
    </section>
  );
};
