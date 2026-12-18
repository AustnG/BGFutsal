import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flame,
  HelpCircle,
  Shield,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { Honor, LeagueDatabase, Match, Season } from '../types/league';
import { compareMatchesChronological, formatShortDate } from '../utils/dateTime';
import { navigateTo, teamHash } from '../utils/router';
import {
  normalizeName,
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from '../utils/standings';

interface StatisticsPageProps {
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
}

interface TeamAgg {
  key: string;
  teamId: string | null;
  teamName: string;
  color: string;
  gp: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  gd: number;
  gpg: number;
  gapg: number;
  winPct: number;
  cleanSheets: number;
  bestWinStreak: number;
  curWinStreak: number;
}

interface DivisionHonorsCard {
  divisionId: string;
  divisionName: string;
  tier: number;
  champion: Honor | null;
  goldenBoot: Honor | null;
  goldenGlove: Honor | null;
}

interface SeasonHonorsGroup {
  seasonId: string;
  seasonName: string;
  divisions: DivisionHonorsCard[];
}

function formatCleanStat(detail: string): string | null {
  if (!detail) return null;
  const trimmed = detail.trim();
  if (!trimmed || /^\?\s*/.test(trimmed) || trimmed.includes('(?)')) return null;
  return trimmed;
}

export const StatisticsPage: React.FC<StatisticsPageProps> = ({
  db,
  currentSeason,
  teamLookup,
}) => {
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [openHelp, setOpenHelp] = useState<string | null>(null);
  const winnersScrollerRef = useRef<HTMLDivElement | null>(null);

  const seasonNameMap = useMemo(
    () => new Map(db.seasons.map((s) => [s.id, s.name])),
    [db.seasons]
  );
  const seasonOrderMap = useMemo(
    () => new Map(db.seasons.map((s, idx) => [s.id, idx])),
    [db.seasons]
  );
  const divMap = useMemo(
    () => new Map(db.divisions.map((d) => [d.id, d])),
    [db.divisions]
  );

  const stats = useMemo(() => {
    const finalMatches = db.matches
      .filter(
        (m) =>
          m.status === 'final' &&
          m.homeScore !== null &&
          m.awayScore !== null &&
          (scope === 'all' || (currentSeason && m.seasonId === currentSeason.id))
      )
      .sort(compareMatchesChronological);

    let totalGoals = 0;
    let totalCleanSheets = 0;
    let oneGoalGames = 0;
    let blowoutGames = 0;
    let pkShootouts = 0;
    let divAMatches = 0;
    let divAGoals = 0;
    let divBMatches = 0;
    let divBGoals = 0;

    let biggestMarginMatch: Match | null = null;
    let biggestMargin = -1;

    let singleTeamHigh: { team: string; goals: number; opponent: string; score: string; season: string } | null =
      null;

    const gwGoalsMap = new Map<string, { seasonName: string; gw: number; goals: number; matches: number }>();

    const aggMap = new Map<string, TeamAgg>();

    const getOrCreate = (rawName: string, seasonId: string): TeamAgg => {
      const tid = resolveTeamId(teamLookup, rawName);
      const canonicalName = tid ? teamLookup.byId.get(tid)?.name || rawName : rawName;
      const key = tid || normalizeName(rawName);
      let entry = aggMap.get(key);
      if (!entry) {
        entry = {
          key,
          teamId: tid,
          teamName: canonicalName,
          color: resolveTeamColor(teamLookup, canonicalName, seasonId),
          gp: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          gf: 0,
          ga: 0,
          gd: 0,
          gpg: 0,
          gapg: 0,
          winPct: 0,
          cleanSheets: 0,
          bestWinStreak: 0,
          curWinStreak: 0,
        };
        aggMap.set(key, entry);
      }
      return entry;
    };

    for (const m of finalMatches) {
      const hs = m.homeScore!;
      const as = m.awayScore!;
      const margin = Math.abs(hs - as);
      totalGoals += hs + as;
      if (hs === 0) totalCleanSheets += 1;
      if (as === 0) totalCleanSheets += 1;
      if (margin === 1) oneGoalGames += 1;
      if (margin >= 5) blowoutGames += 1;
      if (m.homePk !== null && m.awayPk !== null) pkShootouts += 1;

      if (margin > biggestMargin) {
        biggestMargin = margin;
        biggestMarginMatch = m;
      }

      const seasonLabel = seasonNameMap.get(m.seasonId) || m.seasonId;
      if (!singleTeamHigh || hs > singleTeamHigh.goals) {
        singleTeamHigh = {
          team: m.homeTeam,
          goals: hs,
          opponent: m.awayTeam,
          score: `${hs}-${as}`,
          season: seasonLabel,
        };
      }
      if (!singleTeamHigh || as > singleTeamHigh.goals) {
        singleTeamHigh = {
          team: m.awayTeam,
          goals: as,
          opponent: m.homeTeam,
          score: `${as}-${hs}`,
          season: seasonLabel,
        };
      }

      if (m.stage === 'regular' && m.gameweek > 0) {
        const gwKey = `${m.seasonId}:${m.gameweek}`;
        const existing = gwGoalsMap.get(gwKey) || {
          seasonName: seasonLabel,
          gw: m.gameweek,
          goals: 0,
          matches: 0,
        };
        existing.goals += hs + as;
        existing.matches += 1;
        gwGoalsMap.set(gwKey, existing);
      }

      const div = divMap.get(m.divisionId);
      const isDivA = div?.tier === 1 || (div?.name || '').toLowerCase().includes('a');
      if (isDivA) {
        divAMatches += 1;
        divAGoals += hs + as;
      } else {
        divBMatches += 1;
        divBGoals += hs + as;
      }

      const home = getOrCreate(m.homeTeam, m.seasonId);
      const away = getOrCreate(m.awayTeam, m.seasonId);

      home.gp += 1;
      away.gp += 1;
      home.gf += hs;
      home.ga += as;
      away.gf += as;
      away.ga += hs;
      if (as === 0) home.cleanSheets += 1;
      if (hs === 0) away.cleanSheets += 1;

      if (hs > as) {
        home.wins += 1;
        away.losses += 1;
        home.curWinStreak += 1;
        away.curWinStreak = 0;
      } else if (as > hs) {
        away.wins += 1;
        home.losses += 1;
        away.curWinStreak += 1;
        home.curWinStreak = 0;
      } else {
        home.draws += 1;
        away.draws += 1;
        home.curWinStreak = 0;
        away.curWinStreak = 0;
      }

      if (home.curWinStreak > home.bestWinStreak) home.bestWinStreak = home.curWinStreak;
      if (away.curWinStreak > away.bestWinStreak) away.bestWinStreak = away.curWinStreak;
    }

    const teams = Array.from(aggMap.values()).map((t) => ({
      ...t,
      gd: t.gf - t.ga,
      gpg: t.gp > 0 ? t.gf / t.gp : 0,
      gapg: t.gp > 0 ? t.ga / t.gp : 0,
      winPct: t.gp > 0 ? ((t.wins + t.draws * 0.5) / t.gp) * 100 : 0,
    }));

    const minGames = scope === 'current' ? 3 : 10;
    const qualified = teams.filter((t) => t.gp >= minGames);

    const topOffense = [...teams].sort((a, b) => b.gf - a.gf || b.gpg - a.gpg).slice(0, 5);
    const topGpg = [...qualified].sort((a, b) => b.gpg - a.gpg || b.gf - a.gf).slice(0, 5);
    const bestDefense = [...qualified]
      .sort((a, b) => a.gapg - b.gapg || b.cleanSheets - a.cleanSheets)
      .slice(0, 5);
    const bestGd = [...teams].sort((a, b) => b.gd - a.gd || b.gf - a.gf).slice(0, 5);
    const bestWinPct = [...qualified]
      .sort((a, b) => b.winPct - a.winPct || b.wins - a.wins)
      .slice(0, 5);
    const mostCleanSheets = [...teams]
      .sort((a, b) => b.cleanSheets - a.cleanSheets || a.gapg - b.gapg)
      .slice(0, 5);

    const longestWinStreak = [...teams].sort((a, b) => b.bestWinStreak - a.bestWinStreak)[0] || null;
    const highestScoringGw =
      Array.from(gwGoalsMap.values()).sort((a, b) => b.goals - a.goals)[0] || null;

    const highScoring = [...finalMatches]
      .sort((a, b) => b.homeScore! + b.awayScore! - (a.homeScore! + a.awayScore!))
      .slice(0, 6);

    const seasonGroupsMap = new Map<string, Map<string, DivisionHonorsCard>>();
    for (const h of db.honors) {
      if (!h.seasonId || !h.divisionId) continue;
      if (!seasonGroupsMap.has(h.seasonId)) {
        seasonGroupsMap.set(h.seasonId, new Map());
      }
      const divCards = seasonGroupsMap.get(h.seasonId)!;
      if (!divCards.has(h.divisionId)) {
        const div = divMap.get(h.divisionId);
        divCards.set(h.divisionId, {
          divisionId: h.divisionId,
          divisionName: div?.name || h.divisionId,
          tier: div?.tier ?? (h.divisionId.toLowerCase().endsWith('-a') ? 1 : 2),
          champion: null,
          goldenBoot: null,
          goldenGlove: null,
        });
      }
      const card = divCards.get(h.divisionId)!;
      if (h.awardType === 'division_winner') card.champion = h;
      else if (h.awardType === 'golden_boot') card.goldenBoot = h;
      else if (h.awardType === 'golden_glove') card.goldenGlove = h;
    }

    const honorsBySeason: SeasonHonorsGroup[] = Array.from(seasonGroupsMap.entries())
      .map(([seasonId, divCards]) => ({
        seasonId,
        seasonName: seasonNameMap.get(seasonId) || seasonId,
        divisions: Array.from(divCards.values()).sort((a, b) => a.tier - b.tier),
      }))
      .sort(
        (a, b) =>
          (seasonOrderMap.get(b.seasonId) ?? 0) - (seasonOrderMap.get(a.seasonId) ?? 0)
      );

    return {
      matchCount: finalMatches.length,
      totalGoals,
      goalsPerMatch: finalMatches.length > 0 ? totalGoals / finalMatches.length : 0,
      totalCleanSheets,
      oneGoalGames,
      blowoutGames,
      pkShootouts,
      divAGpg: divAMatches > 0 ? divAGoals / divAMatches : 0,
      divBGpg: divBMatches > 0 ? divBGoals / divBMatches : 0,
      biggestMarginMatch,
      biggestMargin,
      singleTeamHigh,
      highestScoringGw,
      minGames,
      topOffense,
      topGpg,
      bestDefense,
      bestGd,
      bestWinPct,
      mostCleanSheets,
      longestWinStreak,
      highScoring,
      honorsBySeason,
    };
  }, [db.matches, db.honors, scope, currentSeason, teamLookup, seasonNameMap, seasonOrderMap, divMap]);

  const scrollWinners = (dir: -1 | 1) => {
    if (!winnersScrollerRef.current) return;
    winnersScrollerRef.current.scrollBy({ left: dir * 390, behavior: 'smooth' });
  };

  const renderMiniBoard = (
    title: string,
    sub: string,
    accent: 'emerald' | 'blue',
    rows: TeamAgg[],
    valFn: (t: TeamAgg) => string,
    subFn: (t: TeamAgg) => string
  ) => (
    <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
      <div
        className={`px-3.5 py-2.5 text-white flex items-center justify-between gap-2 ${
          accent === 'emerald' ? 'div-a-gradient' : 'div-b-gradient'
        }`}
      >
        <h3 className="text-xs font-black uppercase tracking-wider">{title}</h3>
        <span className="text-[10px] font-bold text-white/85">{sub}</span>
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {rows.map((t, idx) => (
          <div
            key={t.key}
            className={`px-3.5 py-2 flex items-center justify-between gap-2 ${
              idx === 0 ? 'bg-[#F4F7FB]' : 'bg-white'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-4 text-[11px] font-black tabular-nums ${
                  idx === 0
                    ? accent === 'emerald'
                      ? 'text-[#059669]'
                      : 'text-[#1E40AF]'
                    : 'text-[#94A3B8]'
                }`}
              >
                {idx + 1}
              </span>
              <span
                className="w-2 h-2 rounded-full shrink-0 border border-[#CBD5E1]"
                style={{ backgroundColor: t.color }}
              />
              <button
                type="button"
                disabled={!t.teamId}
                onClick={() => t.teamId && navigateTo(teamHash(t.teamId))}
                className={`text-xs truncate text-left ${
                  idx === 0 ? 'font-black text-[#0A1526]' : 'font-bold text-[#334155]'
                } ${t.teamId ? 'hover:text-[#059669] cursor-pointer' : ''}`}
              >
                {t.teamName}
              </button>
            </div>
            <div className="text-right shrink-0 tabular-nums leading-tight">
              <span className="block text-xs font-black text-[#0A1526]">{valFn(t)}</span>
              <span className="block text-[10px] text-[#64748B]">{subFn(t)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const pulseMetrics = [
    {
      label: 'Matches',
      value: stats.matchCount.toLocaleString(),
      sub: `${stats.pkShootouts} PK shootouts`,
      help: 'Total completed matches in this view, including postseason penalty shootouts.',
    },
    {
      label: 'Total Goals',
      value: stats.totalGoals.toLocaleString(),
      sub: `${stats.goalsPerMatch.toFixed(2)} / match`,
      help: 'Combined goals scored by both teams across all final matches.',
    },
    {
      label: 'Clean Sheets',
      value: stats.totalCleanSheets.toLocaleString(),
      sub: 'Shutouts',
      help: 'Number of times a team held their opponent to 0 goals in a match.',
    },
    {
      label: '1-Goal Games',
      value: stats.oneGoalGames.toLocaleString(),
      sub: `${Math.round((stats.oneGoalGames / (stats.matchCount || 1)) * 100)}% of matches`,
      help: 'Matches decided by a margin of exactly 1 goal (tightest finishes).',
    },
    {
      label: '5+ Blowouts',
      value: stats.blowoutGames.toLocaleString(),
      sub: `${Math.round((stats.blowoutGames / (stats.matchCount || 1)) * 100)}% of matches`,
      help: 'Matches won by 5 or more goals.',
    },
    {
      label: 'Div A vs B',
      value: `${stats.divAGpg.toFixed(1)} vs ${stats.divBGpg.toFixed(1)}`,
      sub: 'Goals / match',
      help: 'Average combined goals per match in Division A compared to Division B.',
    },
  ];

  return (
    <div className="space-y-7">
      {/* 1. DRAMATIC STAT-DENSE HEADER & LEAGUE PULSE (with Help Bubbles) */}
      <section className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] border-b-4 border-b-[#10B981] p-4 sm:p-5 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              League Statistics
            </h1>
            <p className="text-xs text-[#94A3B8]">
              {scope === 'current'
                ? `${currentSeason?.name || 'Current Season'} scoring, streaks, and records`
                : 'Complete BG Futsal almanac across every recorded season'}
            </p>
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-[#12223C] border border-white/10">
            <button
              type="button"
              onClick={() => setScope('current')}
              className={`px-3 py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                scope === 'current'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {currentSeason?.name || 'Current'}
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-white text-[#0A1526]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              All-Time
            </button>
          </div>
        </div>

        {/* 6-Metric Dense Pulse Strip with Interactive ? Info Bubbles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-3 border-t border-white/10">
          {pulseMetrics.map((m) => {
            const isOpen = openHelp === m.label;
            return (
              <div
                key={m.label}
                className="relative bg-[#12223C] border border-white/10 rounded-xl px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    {m.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenHelp(isOpen ? null : m.label)}
                    title={m.help}
                    aria-label={`Explain ${m.label}`}
                    className="text-[#64748B] hover:text-[#34D399] transition-colors cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="block text-base sm:text-lg font-black tabular-nums text-white mt-0.5">
                  {m.value}
                </span>
                <span className="block text-[10px] font-semibold text-[#34D399] tabular-nums">
                  {m.sub}
                </span>

                {isOpen && (
                  <div className="mt-2 pt-2 border-t border-white/10 text-[11px] leading-snug text-[#E2E8F0]">
                    {m.help}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. FOUR DISTINCT STORYTELLING RECORDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {stats.longestWinStreak && (
          <div className="bg-white border border-[#D5DFEC] border-t-4 border-t-[#059669] rounded-2xl p-4 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#059669]">
              <Flame className="w-3.5 h-3.5" />
              <span>Longest Win Streak</span>
            </div>
            <div className="text-2xl font-black text-[#0A1526] tabular-nums">
              {stats.longestWinStreak.bestWinStreak} Straight Wins
            </div>
            <div className="text-xs font-bold text-[#475569] truncate">
              {stats.longestWinStreak.teamName}
            </div>
          </div>
        )}

        {stats.singleTeamHigh && (
          <div className="bg-white border border-[#D5DFEC] border-t-4 border-t-[#1E40AF] rounded-2xl p-4 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#1E40AF]">
              <Zap className="w-3.5 h-3.5" />
              <span>Single-Match Goal High</span>
            </div>
            <div className="text-2xl font-black text-[#0A1526] tabular-nums">
              {stats.singleTeamHigh.goals} Goals
            </div>
            <div className="text-xs font-bold text-[#475569] truncate">
              {stats.singleTeamHigh.team} ({stats.singleTeamHigh.score} vs {stats.singleTeamHigh.opponent})
            </div>
          </div>
        )}

        {stats.biggestMarginMatch && (
          <div className="bg-white border border-[#D5DFEC] border-t-4 border-t-[#E11D48] rounded-2xl p-4 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#E11D48]">
              <Target className="w-3.5 h-3.5" />
              <span>Biggest Margin</span>
            </div>
            <div className="text-2xl font-black text-[#0A1526] tabular-nums">
              +{stats.biggestMargin} Goals
            </div>
            <div className="text-xs font-bold text-[#475569] truncate">
              {stats.biggestMarginMatch.homeTeam} {stats.biggestMarginMatch.homeScore}-
              {stats.biggestMarginMatch.awayScore} {stats.biggestMarginMatch.awayTeam}
            </div>
          </div>
        )}

        {stats.highestScoringGw && (
          <div className="bg-white border border-[#D5DFEC] border-t-4 border-t-[#D97706] rounded-2xl p-4 shadow-xs space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#B45309]">
              <Calendar className="w-3.5 h-3.5" />
              <span>Highest-Scoring Weekend</span>
            </div>
            <div className="text-2xl font-black text-[#0A1526] tabular-nums">
              {stats.highestScoringGw.goals} Goals
            </div>
            <div className="text-xs font-bold text-[#475569] truncate">
              {stats.highestScoringGw.seasonName}, GW {stats.highestScoringGw.gw} ({stats.highestScoringGw.matches} matches)
            </div>
          </div>
        )}
      </section>

      {/* 3. SIX DENSE LEADERBOARD COLUMNS */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {renderMiniBoard(
          'Best Offense',
          'Total GF',
          'emerald',
          stats.topOffense,
          (t) => `${t.gf} GF`,
          (t) => `${t.gp} GP`
        )}
        {renderMiniBoard(
          'Goals Per Game',
          `Min ${stats.minGames} GP`,
          'emerald',
          stats.topGpg,
          (t) => `${t.gpg.toFixed(2)}`,
          (t) => `${t.gf} in ${t.gp} GP`
        )}
        {renderMiniBoard(
          'Best Defense',
          `GA/G (Min ${stats.minGames})`,
          'blue',
          stats.bestDefense,
          (t) => `${t.gapg.toFixed(2)}`,
          (t) => `${t.ga} GA`
        )}
        {renderMiniBoard(
          'Goal Differential',
          'GF - GA',
          'blue',
          stats.bestGd,
          (t) => (t.gd > 0 ? `+${t.gd}` : String(t.gd)),
          (t) => `${t.gf}-${t.ga}`
        )}
        {renderMiniBoard(
          'Win Rate',
          `Min ${stats.minGames} GP`,
          'emerald',
          stats.bestWinPct,
          (t) => `${t.winPct.toFixed(1)}%`,
          (t) => `${t.wins}-${t.draws}-${t.losses}`
        )}
        {renderMiniBoard(
          'Clean Sheets',
          'Shutouts',
          'blue',
          stats.mostCleanSheets,
          (t) => `${t.cleanSheets} CS`,
          (t) => `${t.gapg.toFixed(2)} GA/G`
        )}
      </section>

      {/* 4. ALIGNED HIGHEST-SCORING MATCHES TABLE */}
      {stats.highScoring.length > 0 && (
        <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
          <div className="px-4 sm:px-5 py-3 bg-[#0F1E36] text-white flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider">
              Highest-Scoring Matches
            </h2>
            <span className="text-[11px] font-semibold text-[#94A3B8]">
              Sorted by combined goals
            </span>
          </div>

          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F4F7FB] text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  <th className="py-2.5 pl-4 pr-2 w-40 hidden sm:table-cell">Season / Date</th>
                  <th className="py-2.5 px-2 text-right">Home</th>
                  <th className="py-2.5 px-2 text-center w-24">Score</th>
                  <th className="py-2.5 px-2 text-left">Away</th>
                  <th className="py-2.5 pl-2 pr-4 text-right w-20">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs sm:text-sm">
                {stats.highScoring.map((m, idx) => (
                  <tr
                    key={m.id}
                    className={`${idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'} hover:bg-[#F0FDF9] transition-colors`}
                  >
                    <td className="py-2.5 pl-4 pr-2 hidden sm:table-cell">
                      <span className="block text-xs font-extrabold text-[#059669]">
                        {seasonNameMap.get(m.seasonId) || m.seasonId}
                      </span>
                      <span className="block text-[11px] text-[#64748B] tabular-nums">
                        {formatShortDate(m.date)}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-extrabold text-[#0A1526]">
                      {m.homeTeam}
                    </td>
                    <td className="py-2.5 px-2 text-center">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-[#0A1526] text-white font-black text-xs sm:text-sm tabular-nums min-w-[68px]">
                        {m.homeScore} - {m.awayScore}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-left font-extrabold text-[#0A1526]">
                      {m.awayTeam}
                    </td>
                    <td className="py-2.5 pl-2 pr-4 text-right font-black text-[#1E40AF] tabular-nums whitespace-nowrap">
                      {m.homeScore! + m.awayScore!} goals
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. SEASON WINNERS HORIZONTAL CAROUSEL (Upgraded Kinetic Styling) */}
      {stats.honorsBySeason.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D97706]" />
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-[#0A1526]">
                  Season Winners
                </h2>
                <p className="text-xs text-[#64748B]">
                  Most recent first. Scroll right to browse league history.
                </p>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollWinners(-1)}
                aria-label="Scroll newer seasons"
                className="p-2 rounded-xl bg-[#0A1526] text-white hover:bg-[#059669] transition-colors cursor-pointer shadow-xs"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollWinners(1)}
                aria-label="Scroll older seasons"
                className="p-2 rounded-xl bg-[#0A1526] text-white hover:bg-[#059669] transition-colors cursor-pointer shadow-xs"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={winnersScrollerRef}
            className="flex gap-4 overflow-x-auto clean-scroll pb-3 snap-x snap-mandatory items-stretch"
          >
            {stats.honorsBySeason.map((group) => (
              <div
                key={group.seasonId}
                className="snap-start shrink-0 w-[330px] sm:w-[400px] bg-[#0A1526] text-white border border-[#1E3252] rounded-2xl overflow-hidden shadow-lg flex flex-col"
              >
                <div className="px-4 py-3 kinetic-gradient text-white flex items-center justify-between">
                  <h3 className="text-sm sm:text-base font-black uppercase tracking-wider">
                    {group.seasonName}
                  </h3>
                  <span className="text-[11px] font-extrabold text-white/90 tabular-nums">
                    {group.divisions.length}{' '}
                    {group.divisions.length === 1 ? 'Division' : 'Divisions'}
                  </span>
                </div>

                <div className="p-3.5 space-y-3 flex-1">
                  {group.divisions.map((divCard) => {
                    const isDivA =
                      divCard.tier === 1 || divCard.divisionName.toLowerCase().includes('a');
                    const bootStat = divCard.goldenBoot
                      ? formatCleanStat(divCard.goldenBoot.statDetail)
                      : null;
                    const gloveStat = divCard.goldenGlove
                      ? formatCleanStat(divCard.goldenGlove.statDetail)
                      : null;

                    return (
                      <div
                        key={divCard.divisionId}
                        className="rounded-xl bg-[#12223C] border border-white/10 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider text-white ${
                              isDivA ? 'bg-[#059669]' : 'bg-[#1E40AF]'
                            }`}
                          >
                            {divCard.divisionName}
                          </span>
                        </div>

                        {/* Champion Banner on Top */}
                        <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B]/20 to-[#D97706]/10 border border-[#F59E0B]/40">
                          <div className="w-8 h-8 rounded-lg bg-[#F59E0B] text-[#0A1526] flex items-center justify-center shrink-0">
                            <Trophy className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-[10px] font-black uppercase tracking-wider text-[#FCD34D]">
                              Champion
                            </span>
                            <span className="block text-sm font-black text-white truncate">
                              {divCard.champion ? divCard.champion.recipient : 'Not recorded'}
                            </span>
                          </div>
                        </div>

                        {/* Golden Boot & Golden Glove Underneath */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl bg-[#0A1526]/80 border border-[#10B981]/30">
                            <div className="flex items-center gap-1 text-[10px] font-black uppercase text-[#34D399]">
                              <Award className="w-3 h-3" />
                              <span>Golden Boot</span>
                            </div>
                            <div className="text-xs font-extrabold text-white truncate mt-0.5">
                              {divCard.goldenBoot ? divCard.goldenBoot.recipient : '-'}
                            </div>
                            {bootStat && (
                              <div className="text-[10px] font-bold text-[#34D399] tabular-nums">
                                {bootStat}
                              </div>
                            )}
                          </div>

                          <div className="p-2.5 rounded-xl bg-[#0A1526]/80 border border-[#3B82F6]/30">
                            <div className="flex items-center gap-1 text-[10px] font-black uppercase text-[#93C5FD]">
                              <Shield className="w-3 h-3" />
                              <span>Golden Glove</span>
                            </div>
                            <div className="text-xs font-extrabold text-white truncate mt-0.5">
                              {divCard.goldenGlove ? divCard.goldenGlove.recipient : '-'}
                            </div>
                            {gloveStat && (
                              <div className="text-[10px] font-bold text-[#93C5FD] tabular-nums">
                                {gloveStat}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
