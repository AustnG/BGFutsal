import React, { useMemo, useRef } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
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
  const scrollerRef = useRef<HTMLDivElement | null>(null);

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

  const scrollByCards = (dir: -1 | 1) => {
    scrollerRef.current?.scrollBy({ left: dir * 420, behavior: 'smooth' });
  };

  return (
    <section
      aria-label="Recent match results"
      className="bg-[#0F1E36] border-b border-[#1E3252] text-white"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 space-y-2 sm:space-y-0">
        {/* Mobile Compact Context Bar */}
        <div className="flex sm:hidden items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-semibold text-[#34D399] shrink-0">
              {season.name}
            </span>
            <span className="text-[#475569]">·</span>
            <span className="text-xs font-semibold text-white truncate">{label}</span>
          </div>
          <button
            type="button"
            onClick={() => navigateTo(PAGE_TO_HASH.schedule)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#34D399] hover:text-white shrink-0 cursor-pointer"
          >
            <span>Full Schedule</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-stretch gap-3">
          {/* Desktop Left Anchor Card */}
          <div className="hidden sm:flex flex-col justify-between shrink-0 w-44 pr-3 border-r border-[#243B61]">
            <div>
              <span className="block text-xs font-semibold text-[#34D399]">
                {season.name}
              </span>
              <span className="block text-sm font-bold text-white mt-0.5 leading-snug">
                {label}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigateTo(PAGE_TO_HASH.schedule)}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#152845] hover:bg-[#1C3459] border border-[#243B61] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Schedule</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByCards(-1)}
                aria-label="Scroll results left"
                className="p-1.5 rounded-lg bg-[#152845] hover:bg-[#1C3459] border border-[#243B61] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByCards(1)}
                aria-label="Scroll results right"
                className="p-1.5 rounded-lg bg-[#152845] hover:bg-[#1C3459] border border-[#243B61] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Horizontally Scrollable Score Cards with subtle right fade */}
          <div className="relative flex-1 min-w-0">
            <div ref={scrollerRef} className="overflow-x-auto dark-scroll pb-1">
              <div className="flex items-stretch gap-2.5 pr-6">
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
                  const winPill = isDivA
                    ? 'bg-[#059669] text-white font-bold'
                    : 'bg-[#2563EB] text-white font-bold';
                  const targetHash = `${PAGE_TO_HASH.schedule}?season=${encodeURIComponent(
                    m.seasonId
                  )}&div=${encodeURIComponent(m.divisionId)}${
                    m.stage === 'playoff'
                      ? '&gw=playoffs'
                      : m.gameweek
                        ? `&gw=${m.gameweek}`
                        : ''
                  }`;

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => navigateTo(targetHash)}
                      className={`shrink-0 w-[204px] text-left bg-[#152845] hover:bg-[#1B3358] border border-[#243B61] border-l-[3px] ${
                        isDivA ? 'border-l-[#10B981]' : 'border-l-[#3B82F6]'
                      } rounded-lg px-3 py-2 transition-colors cursor-pointer`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span
                          className={`font-semibold ${
                            isDivA ? 'text-[#34D399]' : 'text-[#60A5FA]'
                          }`}
                        >
                          {isDivA ? 'Div A' : 'Div B'}
                        </span>
                        <span className="text-[#94A3B8] truncate tabular-nums">
                          {formatMatchDayHeader(m.date).split(',')[0]} · {hasPk ? 'PK' : 'FT'}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/25"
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
                                homeWon ? 'font-semibold text-white' : 'font-normal text-[#CBD5E1]'
                              }`}
                            >
                              {m.homeTeam}
                            </span>
                          </span>
                          <span
                            className={`tabular-nums px-1.5 py-0.5 rounded text-xs min-w-[24px] text-center ${
                              homeWon
                                ? winPill
                                : 'bg-[#0B1628] text-[#CBD5E1] font-semibold'
                            }`}
                          >
                            {m.homeScore}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/25"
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
                                awayWon ? 'font-semibold text-white' : 'font-normal text-[#CBD5E1]'
                              }`}
                            >
                              {m.awayTeam}
                            </span>
                          </span>
                          <span
                            className={`tabular-nums px-1.5 py-0.5 rounded text-xs min-w-[24px] text-center ${
                              awayWon
                                ? winPill
                                : 'bg-[#0B1628] text-[#CBD5E1] font-semibold'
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
            <div
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#0F1E36] to-transparent"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
