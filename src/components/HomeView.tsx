import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Megaphone,
  Minus,
  Star,
  X,
} from 'lucide-react';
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
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from '../utils/standings';
import { ActivePostseasonDivision, HomePlayoffCard } from './HomePlayoffCard';
import { ResultsRunner } from './ResultsRunner';

interface HomeViewProps {
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
  starredTeam?: string | null;
  onOpenStory: (story: NewsItem) => void;
}

function cleanInlineMarkdown(text: string): string {
  return (text || '').replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1').trim();
}

export const HomeView: React.FC<HomeViewProps> = ({
  db,
  currentSeason,
  teamLookup,
  starredTeam,
  onOpenStory,
}) => {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [activeStandingsDivId, setActiveStandingsDivId] = useState<string>('');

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

  const starredTeamWidget = useMemo(() => {
    if (!starredTeam || !currentSeason) return null;
    const norm = normalizeName(starredTeam);
    const tid = resolveTeamId(teamLookup, starredTeam);
    const seasonMatches = db.matches
      .filter(
        (m) =>
          m.seasonId === currentSeason.id &&
          (normalizeName(m.homeTeam) === norm || normalizeName(m.awayTeam) === norm)
      )
      .sort(compareMatchesChronological);

    const nextScheduled = seasonMatches.find((m) => m.status === 'scheduled') || null;
    const latestFinal =
      [...seasonMatches].reverse().find((m) => m.status === 'final' && m.homeScore !== null && m.awayScore !== null) ||
      null;
    const match = nextScheduled || latestFinal;
    if (!match) return { teamName: starredTeam, teamId: tid, match: null, isNext: false };
    return {
      teamName: starredTeam,
      teamId: tid,
      match,
      isNext: Boolean(nextScheduled),
    };
  }, [starredTeam, currentSeason, db.matches, teamLookup]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      else if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % highlightPhotos.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) =>
          i === null ? null : (i - 1 + highlightPhotos.length) % highlightPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, highlightPhotos.length]);

  const lightboxPhoto: MediaPhoto | null =
    lightboxIndex !== null ? highlightPhotos[lightboxIndex] || null : null;

  if (!currentSeason) return null;

  const pinnedTitle = pinnedNews ? cleanInlineMarkdown(pinnedNews.title) : '';
  const pinnedSummary = pinnedNews ? cleanInlineMarkdown(pinnedNews.summary) : '';

  const activeDivisionTable =
    divisionTables.find((t) => t.division.id === activeStandingsDivId) ||
    divisionTables[0] ||
    null;

  return (
    <div className="space-y-0">
      {/* 1. PINNED NOTICE BANNER (Warm amber accent without harsh clash) */}
      {pinnedNews && (
        <div className="bg-[#FEF3C7] text-[#0A1526] border-b border-[#F59E0B]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5">
            {/* Mobile compact stacked layout */}
            <button
              type="button"
              onClick={() => onOpenStory(pinnedNews)}
              className="sm:hidden w-full text-left space-y-1 cursor-pointer group"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#B45309] text-white text-xs font-semibold shrink-0">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>League Notice</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#92400E] group-hover:underline shrink-0">
                  <span>Read</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-sm font-bold leading-snug text-[#0A1526] line-clamp-2">
                {pinnedTitle}
              </p>
            </button>

            {/* Desktop single-row layout */}
            <div className="hidden sm:flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#B45309] text-white text-xs font-semibold shrink-0">
                  <Megaphone className="w-3.5 h-3.5" />
                  <span>League Notice</span>
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-snug text-[#0A1526] truncate">
                    {pinnedTitle}
                  </p>
                  {pinnedSummary && (
                    <p className="text-xs font-medium text-[#78350F] truncate hidden md:block">
                      {pinnedSummary}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenStory(pinnedNews)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0A1526] text-white hover:bg-[#1E293B] text-xs font-semibold transition-colors shrink-0 cursor-pointer"
              >
                <span>Read Notice</span>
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

      {/* 3. MAIN 2/3 + 1/3 GRID */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-7 space-y-6">
        {/* Optional Starred Team Next-Match Bar */}
        {starredTeamWidget && (
          <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D97706] text-white text-xs font-semibold shrink-0">
                <Star className="w-3 h-3 fill-current" />
                <span>My Team</span>
              </span>
              <span className="font-bold text-[#0A1526]">{starredTeamWidget.teamName}</span>
              {starredTeamWidget.match && (
                <span className="text-[#475569] font-medium tabular-nums">
                  {starredTeamWidget.isNext ? 'Next:' : 'Last:'}{' '}
                  {normalizeName(starredTeamWidget.match.homeTeam) ===
                  normalizeName(starredTeamWidget.teamName)
                    ? `vs ${starredTeamWidget.match.awayTeam || 'TBD'}`
                    : `@ ${starredTeamWidget.match.homeTeam || 'TBD'}`}
                  {' · '}
                  {starredTeamWidget.isNext
                    ? `${formatMatchDayHeader(starredTeamWidget.match.date)}${
                        starredTeamWidget.match.time
                          ? ` at ${formatKickoffTime(starredTeamWidget.match.time)}`
                          : ''
                      }`
                    : `${starredTeamWidget.match.homeScore}-${starredTeamWidget.match.awayScore} Final`}
                </span>
              )}
            </div>
            {starredTeamWidget.teamId && (
              <button
                type="button"
                onClick={() => navigateTo(teamHash(starredTeamWidget.teamId!))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] hover:text-[#0A1526] cursor-pointer shrink-0"
              >
                <span>Team Profile</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* 1) HERO LEAD STORY */}
          {leadStory && (
            <article
              role="button"
              tabIndex={0}
              onClick={() => onOpenStory(leadStory)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenStory(leadStory);
                }
              }}
              className="order-1 lg:col-span-8 lg:col-start-1 lg:row-start-1 group bg-[#072B21] border border-[#065F46] rounded-xl overflow-hidden hover:border-[#10B981] transition-colors cursor-pointer"
            >
              <div
                className={`relative bg-[#072B21] overflow-hidden ${
                  leadStory.imageUrl ? 'aspect-[16/9]' : 'min-h-[250px] sm:min-h-[290px]'
                }`}
              >
                {leadStory.imageUrl ? (
                  <img
                    src={leadStory.imageUrl}
                    alt={leadStory.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                ) : (
                  <div className="absolute inset-0 bg-[#072B21]">
                    {/* Authentic geometric futsal court markings SVG */}
                    <svg
                      className="absolute inset-0 w-full h-full opacity-[0.14] pointer-events-none"
                      viewBox="0 0 800 340"
                      preserveAspectRatio="xMaxYMid slice"
                      fill="none"
                      stroke="white"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <line x1="560" y1="0" x2="560" y2="340" />
                      <circle cx="560" cy="170" r="78" />
                      <circle cx="560" cy="170" r="4" fill="white" />
                      <path d="M 800 65 A 105 105 0 0 0 800 275" />
                      <rect x="0" y="16" width="784" height="308" strokeOpacity="0.5" />
                    </svg>
                    {/* Subtle BG Futsal crest watermark */}
                    <div className="absolute inset-0 flex items-center justify-end pr-6 sm:pr-12 pointer-events-none">
                      <img
                        src={LEAGUE_LOGOS.whiteSquare}
                        alt=""
                        aria-hidden="true"
                        className="w-28 h-28 sm:w-40 sm:h-40 object-contain opacity-20 group-hover:opacity-25 transition-opacity duration-300"
                      />
                    </div>
                  </div>
                )}
                <div
                  className={`absolute inset-0 pointer-events-none ${
                    leadStory.imageUrl
                      ? 'bg-gradient-to-t from-[#061E18]/95 via-[#0A1526]/60 to-[#0A1526]/10'
                      : 'bg-gradient-to-r from-[#061E18]/95 via-[#072B21]/75 to-transparent'
                  }`}
                />
                <div className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-8 text-white space-y-3 min-h-[250px] sm:min-h-[290px]">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="px-2.5 py-0.5 rounded bg-[#10B981] text-[#041D15] font-bold">
                      {leadStory.category}
                    </span>
                    <span className="text-[#A7F3D0] font-medium tabular-nums">
                      {formatShortDate(leadStory.date)}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight group-hover:text-[#6EE7B7] transition-colors max-w-2xl">
                    {leadStory.title}
                  </h1>
                  {leadStory.summary && (
                    <p className="text-sm sm:text-base text-[#E2E8F0] line-clamp-2 max-w-[60ch] leading-relaxed">
                      {leadStory.summary}
                    </p>
                  )}
                </div>
              </div>
            </article>
          )}

          {/* 2) RIGHT SIDEBAR */}
          <aside className="order-2 lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-6 items-start">
            {/* Swap Upcoming Matches / Latest Game Week with Playoffs Card during postseason */}
            {postseasonDivisions.length > 0 ? (
              <HomePlayoffCard
                currentSeason={currentSeason}
                postseasonDivisions={postseasonDivisions}
                teamLookup={teamLookup}
              />
            ) : (
            <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-4 py-3.5 bg-[#1E3A8A] text-white flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold">
                    {upcomingWidget.heading}
                  </h2>
                  {upcomingWidget.subheading && (
                    <span className="block text-xs font-medium text-[#BFDBFE]">
                      {upcomingWidget.subheading} · All times CT
                    </span>
                  )}
                </div>
                <Calendar className="w-4 h-4 text-[#BFDBFE] shrink-0" />
              </div>

              <div className="px-4 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-4 text-xs font-medium text-[#475569]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#059669]" />
                  <span>Division A</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                  <span>Division B</span>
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
                      <div className="px-4 py-1.5 bg-[#F8FAFC] text-xs font-semibold text-[#334155]">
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
                              className={`px-3.5 py-2.5 border-l-[3px] ${
                                isDivA ? 'border-l-[#059669]' : 'border-l-[#2563EB]'
                              } grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs hover:bg-[#F8FAFC] transition-colors`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0 ring-1 ring-black/10"
                                  style={{
                                    backgroundColor: resolveTeamColor(
                                      teamLookup,
                                      m.homeTeam,
                                      m.seasonId
                                    ),
                                  }}
                                />
                                <span className="font-semibold text-[#0A1526] truncate">
                                  {m.homeTeam}
                                </span>
                              </span>

                              <span
                                className={`px-2 py-0.5 rounded text-xs font-bold tabular-nums shrink-0 text-center min-w-[66px] ${
                                  isFinal
                                    ? 'bg-[#0A1526] text-white'
                                    : 'bg-[#F1F5F9] text-[#0A1526]'
                                }`}
                              >
                                {isFinal
                                  ? `${m.homeScore} - ${m.awayScore}`
                                  : formatKickoffTime(m.time)}
                              </span>

                              <span className="inline-flex items-center justify-end gap-1.5 min-w-0">
                                <span className="font-semibold text-[#0A1526] truncate text-right">
                                  {m.awayTeam}
                                </span>
                                <span
                                  className="w-2 h-2 rounded-full shrink-0 ring-1 ring-black/10"
                                  style={{
                                    backgroundColor: resolveTeamColor(
                                      teamLookup,
                                      m.awayTeam,
                                      m.seasonId
                                    ),
                                  }}
                                />
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-3 bg-[#F8FAFC] border-t border-[#E2E8F0]">
                <a
                  href={PAGE_TO_HASH.schedule}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(PAGE_TO_HASH.schedule);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#0A1526] hover:bg-[#152845] text-white text-xs font-semibold transition-colors"
                >
                  <span>Schedule &amp; Standings</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </section>
            )}

            {/* Tabbed Season Standings Card */}
            {activeDivisionTable && (() => {
              const {
                division,
                rows,
                rankChangeByTeam,
                previousGameweek,
                latestGameweek,
              } = activeDivisionTable;
              const isDivA =
                division.tier === 1 || division.name.toLowerCase().includes('a');
              const showRankChange = rankChangeByTeam.size > 0;

              return (
                <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div
                    className={`px-4 py-3.5 text-white flex items-center justify-between gap-2 transition-colors ${
                      isDivA ? 'bg-[#065F46]' : 'bg-[#1E3A8A]'
                    }`}
                  >
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold truncate">
                        {currentSeason.name} Standings
                      </h2>
                      <span
                        className={`block text-xs tabular-nums ${
                          isDivA ? 'text-[#A7F3D0]' : 'text-[#BFDBFE]'
                        }`}
                      >
                        {rows.length > 0 && rows.length <= division.playoffSpots
                          ? `All ${rows.length} qualify for playoffs`
                          : `Top ${division.playoffSpots} qualify for playoffs`}
                      </span>
                    </div>

                    {divisionTables.length > 1 && (
                      <div
                        className="inline-flex rounded-lg bg-black/25 p-0.5 border border-white/15 shrink-0"
                        role="tablist"
                        aria-label="Select division standings"
                      >
                        {divisionTables.map((dt) => {
                          const selected = dt.division.id === division.id;
                          const dtIsA =
                            dt.division.tier === 1 ||
                            dt.division.name.toLowerCase().includes('a');
                          return (
                            <button
                              key={dt.division.id}
                              type="button"
                              role="tab"
                              aria-selected={selected}
                              onClick={() => setActiveStandingsDivId(dt.division.id)}
                              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                                selected
                                  ? dtIsA
                                    ? 'bg-white text-[#065F46]'
                                    : 'bg-white text-[#1E3A8A]'
                                  : 'text-white/80 hover:text-white'
                              }`}
                            >
                              {dtIsA ? 'Div A' : 'Div B'}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#64748B]">
                          <th className="py-2 pl-3.5 pr-1">Team</th>
                          <th className="py-2 px-1 text-right">GP</th>
                          <th className="py-2 px-1 text-right">W</th>
                          <th className="py-2 px-1 text-right">D</th>
                          <th className="py-2 px-1 text-right">L</th>
                          <th className="py-2 px-1 text-right">GD</th>
                          <th className="py-2 pl-1 pr-3.5 text-right text-[#0A1526]">PTS</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs sm:text-sm">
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
                              className={`transition-colors ${
                                idx === 0
                                  ? isDivA
                                    ? 'bg-[#ECFDF5]/60'
                                    : 'bg-[#EFF6FF]/60'
                                  : 'hover:bg-[#F8FAFC]'
                              } ${
                                isCutoff
                                  ? isDivA
                                    ? 'border-b-2 border-b-[#059669]'
                                    : 'border-b-2 border-b-[#2563EB]'
                                  : 'border-b border-[#F1F5F9]'
                              }`}
                            >
                              <td className="py-2 pl-3.5 pr-1">
                                <button
                                  type="button"
                                  onClick={() => navigateTo(teamHash(row.teamId))}
                                  className="inline-flex items-center gap-1.5 font-semibold text-[#0A1526] hover:text-[#059669] hover:underline cursor-pointer text-left max-w-[162px]"
                                >
                                  <span
                                    className={`text-xs font-bold tabular-nums w-4 text-right shrink-0 ${
                                      idx === 0
                                        ? isDivA
                                          ? 'text-[#059669]'
                                          : 'text-[#2563EB]'
                                        : 'text-[#64748B]'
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
                                      className={`inline-flex items-center justify-center w-3.5 shrink-0 ${
                                        rankDelta > 0
                                          ? 'text-[#059669]'
                                          : rankDelta < 0
                                            ? 'text-[#E11D48]'
                                            : 'text-[#CBD5E1]'
                                      }`}
                                    >
                                      {rankDelta > 0 ? (
                                        <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" />
                                      ) : rankDelta < 0 ? (
                                        <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />
                                      ) : (
                                        <Minus className="w-2.5 h-2.5 stroke-[2.25]" />
                                      )}
                                    </span>
                                  )}
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0 ring-1 ring-black/10"
                                    style={{
                                      backgroundColor: resolveTeamColor(
                                        teamLookup,
                                        row.teamName,
                                        currentSeason.id
                                      ),
                                    }}
                                  />
                                  <span className="truncate">{row.teamName}</span>
                                </button>
                              </td>
                              <td className="py-2 px-1 text-right text-xs text-[#64748B] tabular-nums">
                                {row.gp}
                              </td>
                              <td className="py-2 px-1 text-right text-xs text-[#0A1526] tabular-nums">
                                {row.wins}
                              </td>
                              <td className="py-2 px-1 text-right text-xs text-[#64748B] tabular-nums">
                                {row.draws}
                              </td>
                              <td className="py-2 px-1 text-right text-xs text-[#64748B] tabular-nums">
                                {row.losses}
                              </td>
                              <td className="py-2 px-1 text-right text-xs font-medium text-[#334155] tabular-nums">
                                {row.gd > 0 ? `+${row.gd}` : row.gd}
                              </td>
                              <td className="py-2 pl-1 pr-3.5 text-right text-sm font-bold text-[#0A1526] tabular-nums">
                                {row.points}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                    <span className="text-[#64748B] tabular-nums">
                      {rows.length} teams
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        navigateTo(
                          `${PAGE_TO_HASH.schedule}?season=${encodeURIComponent(
                            currentSeason.id
                          )}&div=${encodeURIComponent(division.id)}`
                        )
                      }
                      className={`font-semibold hover:underline cursor-pointer ${
                        isDivA ? 'text-[#059669]' : 'text-[#2563EB]'
                      }`}
                    >
                      {rows.length > 8
                        ? `View all ${rows.length} teams`
                        : 'Full Table & Form'}
                    </button>
                  </div>
                </section>
              );
            })()}
          </aside>

          {/* 3) LATEST STORIES */}
          {secondaryStories.length > 0 && (
            <section className="order-3 lg:col-span-8 lg:col-start-1 lg:row-start-2 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#0A1526] text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-1.5 h-4 rounded-full bg-[#10B981]" aria-hidden="true" />
                  <h2 className="text-sm font-bold">
                    Latest Stories
                  </h2>
                </div>
                <a
                  href={PAGE_TO_HASH.news}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(PAGE_TO_HASH.news);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#6EE7B7] hover:text-white transition-colors"
                >
                  <span>All News</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="divide-y divide-[#E2E8F0]">
                {secondaryStories.map((story) => {
                  const catLower = story.category.toLowerCase();
                  const barColor = catLower.includes('recap')
                    ? 'border-l-[#059669]'
                    : catLower.includes('reg')
                      ? 'border-l-[#2563EB]'
                      : 'border-l-[#D97706]';
                  const badgeColor = catLower.includes('recap')
                    ? 'bg-[#ECFDF5] text-[#065F46]'
                    : catLower.includes('reg')
                      ? 'bg-[#EFF6FF] text-[#1E3A8A]'
                      : 'bg-[#FEF3C7] text-[#92400E]';
                  return (
                    <button
                      key={story.id}
                      type="button"
                      onClick={() => onOpenStory(story)}
                      className={`w-full text-left px-5 py-4 border-l-[3px] ${barColor} hover:bg-[#F8FAFC] transition-colors flex items-center justify-between gap-4 group cursor-pointer`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`px-2 py-0.5 rounded text-xs font-semibold ${badgeColor}`}>
                            {story.category}
                          </span>
                          <span className="text-[#64748B] tabular-nums">
                            {formatShortDate(story.date)}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#0A1526] group-hover:text-[#059669] transition-colors leading-snug">
                          {story.title}
                        </h3>
                        {story.summary && (
                          <p className="text-sm text-[#475569] line-clamp-2 leading-relaxed max-w-[65ch]">
                            {story.summary}
                          </p>
                        )}
                      </div>
                      {story.imageUrl ? (
                        <img
                          src={story.imageUrl}
                          alt={story.title}
                          loading="lazy"
                          className="w-20 h-14 sm:w-24 sm:h-16 rounded-lg object-cover shrink-0 border border-[#E2E8F0] bg-[#0F1E36]"
                        />
                      ) : (
                        <span className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F1F5F9] text-[#475569] group-hover:bg-[#059669] group-hover:text-white transition-colors shrink-0">
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4) MATCHDAY ATMOSPHERE */}
          <section className="order-4 lg:col-span-8 lg:col-start-1 lg:row-start-3 bg-[#0A1526] text-white border border-[#1E3252] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#0F1E36] border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Inside F.O. Moxley Gym
                </h2>
                <span className="block text-xs text-[#94A3B8]">
                  Matchday Atmosphere
                </span>
              </div>
              <a
                href={PAGE_TO_HASH.news}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(PAGE_TO_HASH.news);
                }}
                className="text-xs font-semibold text-[#34D399] hover:text-white inline-flex items-center gap-1 transition-colors"
              >
                <span>Full Gallery</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {highlightPhotos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="group relative aspect-[4/3] rounded-lg overflow-hidden border border-white/10 hover:border-[#10B981] transition-colors cursor-pointer text-left"
                >
                  <img
                    src={photo.src}
                    alt={photo.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#060D1A]/95 via-[#060D1A]/25 to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-3">
                    <span className="block text-xs font-semibold text-[#34D399]">
                      {photo.categoryLabel}
                    </span>
                    <h3 className="text-sm font-bold text-white leading-snug">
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
      {lightboxPhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.title}
        >
          <div
            className="bg-white rounded-xl max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#0A1526] truncate">{lightboxPhoto.title}</h3>
                <p className="text-xs text-[#64748B] truncate">{lightboxPhoto.location}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) =>
                      i === null ? null : (i - 1 + highlightPhotos.length) % highlightPhotos.length
                    )
                  }
                  aria-label="Previous photo"
                  className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-[#64748B] tabular-nums whitespace-nowrap">
                  {lightboxIndex + 1} / {highlightPhotos.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) =>
                      i === null ? null : (i + 1) % highlightPhotos.length
                    )
                  }
                  aria-label="Next photo"
                  className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Close photo"
                  className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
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
