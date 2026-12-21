import React, { useMemo, useState } from 'react';
import { ArrowRight, Calendar, ChevronDown, ChevronUp, Megaphone, Minus, X } from 'lucide-react';
import { LEAGUE_LOGOS, LEAGUE_PHOTOS, MediaPhoto } from '../data/mediaAssets';
import { LeagueDatabase, Match, NewsItem, Season } from '../types/league';
import {
  compareMatchesChronological,
  formatKickoffTime,
  formatMatchDayHeader,
  formatShortDate,
} from '../utils/dateTime';
import { areAwardsFinalized, buildBracketModel } from '../utils/playoffs';
import { navigateTo, PAGE_TO_HASH, teamHash } from '../utils/router';
import {
  computeDivisionStandings,
  computeRankTrajectory,
  normalizeName,
  TeamLookupIndex,
} from '../utils/standings';
import { ActivePostseasonDivision, HomePlayoffCard } from './HomePlayoffCard';
import { ResultsRunner } from './ResultsRunner';

interface HomeViewProps {
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
  onOpenStory: (story: NewsItem) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  db,
  currentSeason,
  teamLookup,
  onOpenStory,
}) => {
  const [lightboxPhoto, setLightboxPhoto] = useState<MediaPhoto | null>(null);

  const sortedNews = useMemo(
    () => [...db.news].reverse().sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [db.news]
  );

  const pinnedNews = useMemo(
    () => sortedNews.find((n) => n.pinned) || null,
    [sortedNews]
  );

  const leadStory = useMemo(() => {
    if (sortedNews.length === 0) return null;
    return sortedNews.find((n) => n.id !== pinnedNews?.id) || sortedNews[0];
  }, [sortedNews, pinnedNews]);

  const secondaryStories = useMemo(
    () =>
      sortedNews
        .filter((n) => n.id !== leadStory?.id && n.id !== pinnedNews?.id)
        .slice(0, 4),
    [sortedNews, leadStory, pinnedNews]
  );

  const divisionMap = useMemo(
    () => new Map(db.divisions.map((d) => [d.id, d])),
    [db.divisions]
  );

  const currentDivisions = useMemo(() => {
    if (!currentSeason) return [];
    return db.divisions
      .filter((d) => d.seasonId === currentSeason.id)
      .sort((a, b) => a.tier - b.tier);
  }, [db.divisions, currentSeason]);

  const divisionTables = useMemo(() => {
    return currentDivisions.map((div) => {
      const rows = computeDivisionStandings(db, teamLookup, div);
      const trajectory = computeRankTrajectory(db, teamLookup, div);
      const rankChangeByTeam = new Map<string, number>();
      if (trajectory.gameweeks.length >= 2) {
        for (const s of trajectory.series) {
          if (s.ranks.length < 2) continue;
          const prevRank = s.ranks[s.ranks.length - 2].rank;
          const lastRank = s.ranks[s.ranks.length - 1].rank;
          rankChangeByTeam.set(normalizeName(s.teamName), prevRank - lastRank);
        }
      }
      return {
        division: div,
        rows,
        rankChangeByTeam,
        previousGameweek:
          trajectory.gameweeks.length >= 2
            ? trajectory.gameweeks[trajectory.gameweeks.length - 2]
            : undefined,
        latestGameweek:
          trajectory.gameweeks.length >= 2
            ? trajectory.gameweeks[trajectory.gameweeks.length - 1]
            : undefined,
      };
    });
  }, [db, teamLookup, currentDivisions]);

  const postseasonDivisions = useMemo<ActivePostseasonDivision[]>(() => {
    const entries: ActivePostseasonDivision[] = [];
    for (const { division, rows } of divisionTables) {
      const divMatches = db.matches.filter((m) => m.divisionId === division.id);
      const bracket = buildBracketModel(division, divMatches, rows);
      if (!bracket.isPostseasonUnderway) continue;
      const divHonors = db.honors.filter((h) => h.divisionId === division.id);
      const championHonor = areAwardsFinalized(divHonors)
        ? divHonors.find((h) => h.awardType === 'division_winner') || null
        : null;
      entries.push({
        division,
        bracket,
        championName: championHonor?.recipient || null,
      });
    }
    return entries;
  }, [db.matches, db.honors, divisionTables]);

  const upcomingWidget = useMemo(() => {
    if (!currentSeason) {
      return {
        heading: 'Upcoming Matches',
        subheading: '',
        groups: [] as { date: string; label: string; matches: Match[] }[],
        isUpcoming: true,
      };
    }
    const seasonMatches = db.matches.filter((m) => m.seasonId === currentSeason.id);
    const scheduled = seasonMatches
      .filter((m) => m.status === 'scheduled')
      .sort(compareMatchesChronological);

    let targetMatches: Match[] = [];
    let subheading = '';
    let isUpcoming = true;

    if (scheduled.length > 0) {
      const nextMatch = scheduled[0];
      if (nextMatch.stage === 'playoff') {
        targetMatches = scheduled.filter((m) => m.stage === 'playoff');
        subheading = 'Postseason Playoffs';
      } else {
        targetMatches = scheduled.filter(
          (m) => m.stage === 'regular' && m.gameweek === nextMatch.gameweek
        );
        subheading = `Game Week ${nextMatch.gameweek}`;
      }
    } else {
      isUpcoming = false;
      const finals = seasonMatches
        .filter((m) => m.status === 'final')
        .sort(compareMatchesChronological);
      if (finals.length > 0) {
        const latestGw = Math.max(...finals.map((m) => m.gameweek || 0));
        targetMatches = finals.filter((m) => m.gameweek === latestGw);
        subheading = latestGw > 0 ? `Game Week ${latestGw}` : currentSeason.name;
      }
    }

    const groups: { date: string; label: string; matches: Match[] }[] = [];
    const byDate = new Map<string, { date: string; label: string; matches: Match[] }>();
    for (const m of targetMatches) {
      const key = m.date || 'tbd';
      let g = byDate.get(key);
      if (!g) {
        g = { date: key, label: formatMatchDayHeader(m.date), matches: [] };
        byDate.set(key, g);
        groups.push(g);
      }
      g.matches.push(m);
    }

    return {
      heading: isUpcoming ? 'Upcoming Matches' : 'Latest Game Week',
      subheading,
      groups,
      isUpcoming,
    };
  }, [db.matches, currentSeason]);

  const highlightPhotos = useMemo(() => LEAGUE_PHOTOS.slice(0, 3), []);

  if (!currentSeason) return null;

  return (
    <div className="space-y-0">
      {/* 1. HIGH-PUNCH PINNED NOTICE BANNER */}
      {pinnedNews && (
        <div className="bg-[#0A1526] text-white border-b border-[#1E3252]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3">
            {/* Mobile compact stacked layout */}
            <button
              type="button"
              onClick={() => onOpenStory(pinnedNews)}
              className="sm:hidden w-full text-left space-y-1.5 cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#10B981] text-[#04121D] text-[10px] font-black uppercase tracking-wider shrink-0">
                  <Megaphone className="w-3 h-3" />
                  <span>League Notice</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#34D399] group-hover:text-white shrink-0">
                  <span>Read</span>
                  <ArrowRight className="w-3 h-3" />
                </span>
              </div>
              <p className="text-[13px] font-extrabold leading-snug text-white line-clamp-2">
                {pinnedNews.title}
              </p>
            </button>

            {/* Desktop single-row broadcast layout */}
            <div className="hidden sm:flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#10B981] text-[#04121D] text-[11px] font-black uppercase tracking-wider shrink-0">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>League Notice</span>
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold leading-snug truncate">
                    {pinnedNews.title}
                  </p>
                  {pinnedNews.summary && (
                    <p className="text-xs text-[#CBD5E1] truncate hidden md:block">
                      {pinnedNews.summary}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenStory(pinnedNews)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#0A1526] hover:bg-[#D1FAE5] text-xs font-extrabold transition-colors shrink-0 cursor-pointer"
              >
                <span>Read Announcement</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. TOP DARK BROADCAST RESULTS RUNNER */}
      <ResultsRunner
        season={currentSeason}
        matches={db.matches}
        divisions={db.divisions}
        teamLookup={teamLookup}
      />

      {/* 3. MAIN 2/3 + 1/3 GRID
          Mobile order: Hero -> Upcoming Matches & Season Standings -> Latest Stories -> Matchday Atmosphere
          Desktop layout: Left 2/3 (Hero, Latest Stories, Matchday Atmosphere) | Right 1/3 (Upcoming Matches, Season Standings) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 1) HERO LEAD STORY */}
          {leadStory && (
            <article
              onClick={() => onOpenStory(leadStory)}
              className="order-1 lg:col-span-8 lg:col-start-1 lg:row-start-1 group bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md hover:border-[#059669] transition-all cursor-pointer"
            >
              <div className="relative aspect-[16/9] bg-[#0A1526] overflow-hidden">
                {leadStory.imageUrl ? (
                  <img
                    src={leadStory.imageUrl}
                    alt={leadStory.title}
                    className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#0A1526] via-[#102542] to-[#063326] flex items-center justify-center pb-14 sm:pb-16">
                    <img
                      src={LEAGUE_LOGOS.whiteSquare}
                      alt="BG Futsal"
                      className="w-32 h-32 sm:w-44 sm:h-44 object-contain opacity-90 drop-shadow-xl group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#06281E]/95 via-[#0B1F3A]/65 to-[#0A1526]/15" />
                <div className="absolute bottom-0 inset-x-0 p-5 sm:p-7 text-white space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span className="px-2.5 py-0.5 rounded-md bg-[#10B981] text-[#04121D] uppercase tracking-wider text-[11px] font-black">
                      {leadStory.category}
                    </span>
                    <span className="text-[#CBD5E1] tabular-nums">
                      {formatShortDate(leadStory.date)}
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-3xl font-black tracking-tight leading-tight group-hover:text-[#6EE7B7] transition-colors">
                    {leadStory.title}
                  </h1>
                  {leadStory.summary && (
                    <p className="text-xs sm:text-sm text-[#E2E8F0] line-clamp-2 max-w-2xl">
                      {leadStory.summary}
                    </p>
                  )}
                </div>
              </div>
            </article>
          )}

          {/* 2) RIGHT SIDEBAR (Mobile: 2nd, right below Hero) */}
          <aside className="order-2 lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-3 space-y-6">
            {/* Swap Upcoming Matches / Latest Game Week with Playoffs Card during postseason */}
            {postseasonDivisions.length > 0 ? (
              <HomePlayoffCard
                currentSeason={currentSeason}
                postseasonDivisions={postseasonDivisions}
                teamLookup={teamLookup}
              />
            ) : (
            <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
              <div className="px-4 py-3.5 div-b-gradient text-white flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    {upcomingWidget.heading}
                  </h2>
                  {upcomingWidget.subheading && (
                    <span className="block text-[11px] font-semibold text-white/85">
                      {upcomingWidget.subheading}
                    </span>
                  )}
                </div>
                <Calendar className="w-4 h-4 text-white/85 shrink-0" />
              </div>

              <div className="px-3.5 py-2 bg-white border-b border-[#E2E8F0] flex items-center justify-between text-[11px] font-bold text-[#475569]">
                <div className="flex items-center gap-3.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-3 rounded-full bg-[#059669]" />
                    <span>Division A</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-3 rounded-full bg-[#1E40AF]" />
                    <span>Division B</span>
                  </span>
                </div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                  All times CT
                </span>
              </div>

              {upcomingWidget.groups.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#64748B]">
                  No fixtures posted yet for this season.
                </div>
              ) : (
                <div className="divide-y divide-[#E2E8F0]">
                  {upcomingWidget.groups.map((group) => (
                    <div key={group.date}>
                      <div className="px-3.5 py-1.5 bg-[#F4F7FB] text-[11px] font-extrabold uppercase tracking-wider text-[#334155]">
                        {group.label}
                      </div>
                      <div className="divide-y divide-[#F1F5F9]">
                        {group.matches.map((m) => {
                          const div = divisionMap.get(m.divisionId);
                          const isDivA =
                            div?.tier === 1 || (div?.name || '').toLowerCase().includes('a');
                          const isFinal =
                            m.status === 'final' &&
                            m.homeScore !== null &&
                            m.awayScore !== null;
                          return (
                            <div
                              key={m.id}
                              className="px-3.5 py-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs hover:bg-[#F8FAFC] transition-colors"
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <span
                                  title={div?.name || 'Division'}
                                  className={`w-1.5 h-3.5 rounded-full shrink-0 ${
                                    isDivA ? 'bg-[#059669]' : 'bg-[#1E40AF]'
                                  }`}
                                />
                                <span className="font-bold text-[#0A1526] truncate">
                                  {m.homeTeam}
                                </span>
                              </span>

                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-black tabular-nums shrink-0 text-center min-w-[66px] ${
                                  isFinal
                                    ? 'bg-[#0A1526] text-white'
                                    : 'bg-[#EEF2F6] text-[#0A1526]'
                                }`}
                              >
                                {isFinal
                                  ? `${m.homeScore} - ${m.awayScore}`
                                  : formatKickoffTime(m.time)}
                              </span>

                              <span className="font-bold text-[#0A1526] truncate text-right">
                                {m.awayTeam}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-3 bg-[#F4F7FB] border-t border-[#E2E8F0]">
                <a
                  href={PAGE_TO_HASH.schedule}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(PAGE_TO_HASH.schedule);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0A1526] hover:bg-[#162947] text-white text-xs font-extrabold transition-colors"
                >
                  <span>Fixtures &amp; Standings</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </section>
            )}

            {/* Season Standings Card */}
            <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
              <div className="px-4 py-3.5 kinetic-gradient text-white flex items-center justify-between gap-2">
                <h2 className="text-sm font-black uppercase tracking-wider">
                  {currentSeason.name} Standings
                </h2>
                <a
                  href={PAGE_TO_HASH.schedule}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(PAGE_TO_HASH.schedule);
                  }}
                  className="text-[11px] font-extrabold text-[#A7F3D0] hover:text-white transition-colors"
                >
                  Full Table
                </a>
              </div>

              <div className="divide-y divide-[#D5DFEC]">
                {divisionTables.map(
                  ({ division, rows, rankChangeByTeam, previousGameweek, latestGameweek }) => {
                    const isDivA =
                      division.tier === 1 || division.name.toLowerCase().includes('a');
                    const showRankChange = rankChangeByTeam.size > 0;
                    return (
                      <div key={division.id}>
                        <div
                          className={`px-3.5 py-2 flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-white ${
                            isDivA ? 'div-a-gradient' : 'div-b-gradient'
                          }`}
                        >
                          <span>{division.name}</span>
                          <span className="text-white/85 tabular-nums">
                            Top {division.playoffSpots} Playoffs
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-bold uppercase text-[#64748B]">
                                <th className="py-1.5 pl-3 pr-1">Team</th>
                                <th className="py-1.5 px-1 text-right">GP</th>
                                <th className="py-1.5 px-1 text-right">W</th>
                                <th className="py-1.5 px-1 text-right">D</th>
                                <th className="py-1.5 px-1 text-right">L</th>
                                <th className="py-1.5 px-1 text-right">GD</th>
                                <th className="py-1.5 pl-1 pr-3 text-right">P</th>
                              </tr>
                            </thead>
                            <tbody className="text-xs">
                              {rows.slice(0, 8).map((row, idx) => {
                                const isCutoff =
                                  idx + 1 === division.playoffSpots &&
                                  rows.length > division.playoffSpots;
                                const rankDelta = showRankChange
                                  ? rankChangeByTeam.get(normalizeName(row.teamName))
                                  : undefined;
                                return (
                                  <tr
                                    key={row.teamName}
                                    className={`hover:bg-[#F8FAFC] ${
                                      isCutoff
                                        ? isDivA
                                          ? 'border-b-2 border-b-[#059669]'
                                          : 'border-b-2 border-b-[#1E40AF]'
                                        : 'border-b border-[#F1F5F9]'
                                    }`}
                                  >
                                    <td className="py-1.5 pl-3 pr-1">
                                      <button
                                        type="button"
                                        onClick={() => navigateTo(teamHash(row.teamId))}
                                        className="inline-flex items-center gap-1.5 font-semibold text-[#1E40AF] hover:text-[#059669] hover:underline cursor-pointer text-left max-w-[148px]"
                                      >
                                        <span className="text-[10px] font-bold text-[#94A3B8] tabular-nums w-3.5 text-right shrink-0">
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
                                            className={`inline-flex items-center justify-center w-3.5 shrink-0 ${
                                              rankDelta > 0
                                                ? 'text-[#059669]'
                                                : rankDelta < 0
                                                  ? 'text-[#E11D48]'
                                                  : 'text-[#CBD5E1]'
                                            }`}
                                          >
                                            {rankDelta > 0 ? (
                                              <ChevronUp className="w-3.5 h-3.5 stroke-[2.75]" />
                                            ) : rankDelta < 0 ? (
                                              <ChevronDown className="w-3.5 h-3.5 stroke-[2.75]" />
                                            ) : (
                                              <Minus className="w-2.5 h-2.5 stroke-[2.25]" />
                                            )}
                                          </span>
                                        )}
                                        <span className="truncate">{row.teamName}</span>
                                      </button>
                                    </td>
                                    <td className="py-1.5 px-1 text-right text-[#475569] tabular-nums">
                                      {row.gp}
                                    </td>
                                    <td className="py-1.5 px-1 text-right text-[#0A1526] tabular-nums">
                                      {row.wins}
                                    </td>
                                    <td className="py-1.5 px-1 text-right text-[#475569] tabular-nums">
                                      {row.draws}
                                    </td>
                                    <td className="py-1.5 px-1 text-right text-[#475569] tabular-nums">
                                      {row.losses}
                                    </td>
                                    <td className="py-1.5 px-1 text-right font-semibold text-[#334155] tabular-nums">
                                      {row.gd > 0 ? `+${row.gd}` : row.gd}
                                    </td>
                                    <td className="py-1.5 pl-1 pr-3 text-right font-extrabold text-[#0A1526] tabular-nums">
                                      {row.points}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                        {rows.length > 8 && (
                          <button
                            type="button"
                            onClick={() => navigateTo(PAGE_TO_HASH.schedule)}
                            className="w-full py-2 text-[11px] font-bold text-[#475569] hover:text-[#059669] bg-[#F8FAFC] hover:bg-[#F1F5F9] border-t border-[#F1F5F9] transition-colors cursor-pointer"
                          >
                            View all {rows.length} {division.name} teams
                          </button>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </section>
          </aside>

          {/* 3) LATEST STORIES (Mobile: 3rd, after Standings) */}
          {secondaryStories.length > 0 && (
            <section className="order-3 lg:col-span-8 lg:col-start-1 lg:row-start-2 bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
              <div className="px-5 py-3.5 kinetic-gradient text-white flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider">
                  Latest Stories
                </h2>
                <a
                  href={PAGE_TO_HASH.news}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(PAGE_TO_HASH.news);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#A7F3D0] hover:text-white transition-colors"
                >
                  <span>All News</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="divide-y divide-[#EEF2F6]">
                {secondaryStories.map((story) => {
                  const catLower = story.category.toLowerCase();
                  const barColor = catLower.includes('recap')
                    ? 'border-l-[#059669]'
                    : catLower.includes('reg')
                      ? 'border-l-[#1E40AF]'
                      : 'border-l-[#D97706]';
                  const badgeColor = catLower.includes('recap')
                    ? 'bg-[#D1FAE5] text-[#065F46]'
                    : catLower.includes('reg')
                      ? 'bg-[#DBEAFE] text-[#1E3A8A]'
                      : 'bg-[#FEF3C7] text-[#92400E]';
                  return (
                    <button
                      key={story.id}
                      type="button"
                      onClick={() => onOpenStory(story)}
                      className={`w-full text-left px-5 py-4 border-l-4 ${barColor} hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-4 group cursor-pointer`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 text-[11px] font-bold">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${badgeColor}`}>
                            {story.category}
                          </span>
                          <span className="text-[#64748B] tabular-nums">
                            {formatShortDate(story.date)}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#0A1526] group-hover:text-[#059669] transition-colors leading-snug">
                          {story.title}
                        </h3>
                        {story.summary && (
                          <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                            {story.summary}
                          </p>
                        )}
                      </div>
                      {story.imageUrl ? (
                        <img
                          src={story.imageUrl}
                          alt={story.title}
                          loading="lazy"
                          className="w-20 h-14 sm:w-24 sm:h-16 rounded-xl object-cover shrink-0 border border-[#E2E8F0] bg-[#0F1E36]"
                        />
                      ) : (
                        <span className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F4F7FB] text-[#475569] group-hover:bg-[#059669] group-hover:text-white transition-colors shrink-0">
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4) MATCHDAY ATMOSPHERE (Mobile: 4th, after Latest Stories) */}
          <section className="order-4 lg:col-span-8 lg:col-start-1 lg:row-start-3 bg-[#0A1526] text-white border border-[#1E3252] rounded-2xl overflow-hidden shadow-lg">
            <div className="px-5 py-3.5 bg-[#0F1E36] border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                  Inside F.O. Moxley Gym
                </h2>
                <span className="block text-[11px] font-semibold text-[#94A3B8]">
                  Matchday Atmosphere
                </span>
              </div>
              <a
                href={PAGE_TO_HASH.news}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(PAGE_TO_HASH.news);
                }}
                className="text-xs font-extrabold text-[#34D399] hover:text-white inline-flex items-center gap-1 transition-colors"
              >
                <span>Full Gallery</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {highlightPhotos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxPhoto(photo)}
                  className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-white/10 hover:border-[#10B981] transition-all cursor-pointer text-left"
                >
                  <img
                    src={photo.src}
                    alt={photo.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-106 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#060D1A]/95 via-[#060D1A]/25 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-3">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-[#34D399]">
                      {photo.categoryLabel}
                    </span>
                    <h3 className="text-xs sm:text-sm font-extrabold text-white leading-snug">
                      {photo.title}
                    </h3>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Lightbox for Matchday Highlight Photos */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0]">
              <div>
                <h3 className="text-sm font-extrabold text-[#0A1526]">{lightboxPhoto.title}</h3>
                <p className="text-xs text-[#64748B]">{lightboxPhoto.location}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#0A1526] max-h-[70vh] flex items-center justify-center">
              <img
                src={lightboxPhoto.src}
                alt={lightboxPhoto.title}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            <div className="px-5 py-3.5 text-xs text-[#475569] leading-relaxed">
              {lightboxPhoto.caption}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
