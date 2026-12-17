import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { Division, Match, Season } from '../types/league';
import { compareMatchesChronological, formatMatchDayHeader } from '../utils/dateTime';
import { navigateTo, PAGE_TO_HASH } from '../utils/router';
import { resolveTeamColor, TeamLookupIndex } from '../utils/standings';

interface ResultsRunnerProps {
  season: Season;
  matches: Match[];
  divisions: Division[];
  teamLookup: TeamLookupIndex;
}

export const ResultsRunner: React.FC<ResultsRunnerProps> = ({
  season,
  matches,
  divisions,
  teamLookup,
}) => {
  const divisionMap = useMemo(
    () => new Map(divisions.map((d) => [d.id, d])),
    [divisions]
  );

  const { label, recentMatches } = useMemo(() => {
    const seasonFinal = matches.filter(
      (m) =>
        m.seasonId === season.id &&
        m.status === 'final' &&
        m.homeScore !== null &&
        m.awayScore !== null
    );

    if (seasonFinal.length === 0) {
      return { label: 'Recent Results', recentMatches: [] as Match[] };
    }

    const playoffFinal = seasonFinal.filter((m) => m.stage === 'playoff');
    if (playoffFinal.length > 0) {
      return {
        label: 'Playoff Results',
        recentMatches: [...playoffFinal].sort(compareMatchesChronological),
      };
    }

    const maxGw = Math.max(...seasonFinal.map((m) => m.gameweek || 0));
    const gwMatches = seasonFinal
      .filter((m) => m.gameweek === maxGw)
      .sort(compareMatchesChronological);

    return {
      label: maxGw > 0 ? `Game Week ${maxGw} Results` : 'Latest Results',
      recentMatches: gwMatches,
    };
  }, [matches, season.id]);

  if (recentMatches.length === 0) return null;

  return (
    <section
      aria-label="Recent match results"
      className="bg-[#0F1E36] border-b-4 border-[#10B981] text-white"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
        <div className="flex items-stretch gap-3">
          {/* Left Anchor Card */}
          <div className="hidden sm:flex flex-col justify-between shrink-0 w-40 pr-3 border-r border-[#263E66]">
            <div>
              <span className="block text-[10px] font-black uppercase tracking-wider text-[#34D399]">
                {season.name}
              </span>
              <span className="block text-sm font-black text-white mt-0.5 leading-snug">
                {label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigateTo(PAGE_TO_HASH.schedule)}
              className="mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162947] hover:bg-[#1E3A63] border border-[#2B4570] text-xs font-extrabold text-white transition-colors cursor-pointer"
            >
              <span>Full Schedule</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {/* Horizontally Scrollable Score Cards */}
          <div className="flex-1 overflow-x-auto dark-scroll pb-1">
            <div className="flex items-stretch gap-2.5">
              {recentMatches.map((m) => {
                const div = divisionMap.get(m.divisionId);
                const isDivA =
                  div?.tier === 1 || (div?.name || '').toLowerCase().includes('a');
                const hasPk = m.homePk !== null && m.awayPk !== null;
                const homeWon =
                  m.homeScore! > m.awayScore! ||
                  (m.homeScore === m.awayScore && hasPk && m.homePk! > m.awayPk!);
                const awayWon =
                  m.awayScore! > m.homeScore! ||
                  (m.homeScore === m.awayScore && hasPk && m.awayPk! > m.homePk!);

                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => navigateTo(PAGE_TO_HASH.schedule)}
                    className="shrink-0 w-[196px] text-left bg-[#162947] hover:bg-[#1C3357] border border-[#2B4570] hover:border-[#34D399] rounded-xl px-3 py-2.5 transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold mb-2">
                      <span
                        className={isDivA ? 'text-[#34D399]' : 'text-[#93C5FD]'}
                      >
                        {isDivA ? 'Div A' : 'Div B'}
                      </span>
                      <span className="text-[#94A3B8] truncate">
                        {formatMatchDayHeader(m.date).split(',')[0]}
                      </span>
                      <span className="text-[#CBD5E1] uppercase">
                        {hasPk ? 'PK' : 'FT'}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-white/25"
                            style={{
                              backgroundColor: resolveTeamColor(
                                teamLookup,
                                m.homeTeam,
                                m.seasonId
                              ),
                            }}
                          />
                          <span
                            className={`truncate ${
                              homeWon ? 'font-bold text-white' : 'font-medium text-[#94A3B8]'
                            }`}
                          >
                            {m.homeTeam}
                          </span>
                        </span>
                        <span
                          className={`tabular-nums px-1.5 py-0.5 rounded text-xs min-w-[24px] text-center ${
                            homeWon
                              ? 'bg-[#059669] text-white font-extrabold'
                              : 'bg-[#0B1628] text-[#CBD5E1] font-bold'
                          }`}
                        >
                          {m.homeScore}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0 border border-white/25"
                            style={{
                              backgroundColor: resolveTeamColor(
                                teamLookup,
                                m.awayTeam,
                                m.seasonId
                              ),
                            }}
                          />
                          <span
                            className={`truncate ${
                              awayWon ? 'font-bold text-white' : 'font-medium text-[#94A3B8]'
                            }`}
                          >
                            {m.awayTeam}
                          </span>
                        </span>
                        <span
                          className={`tabular-nums px-1.5 py-0.5 rounded text-xs min-w-[24px] text-center ${
                            awayWon
                              ? 'bg-[#059669] text-white font-extrabold'
                              : 'bg-[#0B1628] text-[#CBD5E1] font-bold'
                          }`}
                        >
                          {m.awayScore}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
