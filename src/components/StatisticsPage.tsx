import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Flame,
  Gauge,
  HeartCrack,
  HelpCircle,
  Search,
  Shield,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { Honor, LeagueDatabase, Match, Season } from '../types/league';
import { compareMatchesChronological, formatShortDate } from '../utils/dateTime';
import {
  BASE_ELO,
  buildDivisionEloRankings,
  DivisionEloRankingRow,
  LeagueEloData,
} from '../utils/elo';
import {
  formatHonorRecipient,
  formatRankBadge,
  getHonorRank,
  groupDivisionAwardRaces,
  isGenericGoalkeeperLabel,
  isPrimaryHonor,
} from '../utils/honors';
import { navigateTo, teamHash } from '../utils/router';
import {
  getSeasonsNewestFirst,
  normalizeName,
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from '../utils/standings';

interface StatisticsPageProps {
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
  eloData: LeagueEloData;
}

type DivisionFilter = 'all' | 'A' | 'B';
type SortColumn =
  | 'teamName'
  | 'gp'
  | 'winPct'
  | 'gf'
  | 'gpg'
  | 'ga'
  | 'gapg'
  | 'totPg'
  | 'gd'
  | 'cleanSheets'
  | 'bestWinStreak'
  | 'elo'
  | 'peakElo'
  | 'eloDelta'
  | 'avgOppElo';

interface ClubStatRow {
  key: string;
  teamId: string | null;
  teamName: string;
  color: string;
  divisionTag: 'A' | 'B' | 'Both';
  gp: number;
  wins: number;
  draws: number;
  losses: number;
  forfeits: number;
  gf: number;
  ga: number;
  gd: number;
  gpg: number;
  gapg: number;
  totPg: number;
  winPct: number;
  cleanSheets: number;
  bestWinStreak: number;
  curWinStreak: number;
  curUnbeatenStreak: number;
  curUnbeatenWins: number;
  curUnbeatenDraws: number;
  oneGoalWins: number;
  oneGoalLosses: number;
  elo: number;
  eloDelta: number;
  peakElo: number;
  peakSeason: string;
  avgOppElo: number | null;
}

interface DivisionHonorsCard {
  divisionId: string;
  divisionName: string;
  tier: number;
  champion: Honor | null;
  goldenBoot: Honor | null;
  goldenBootRunnersUp: Honor[];
  goldenBootTiedRanks: Set<number>;
  goldenGlove: Honor | null;
  goldenGloveRunnersUp: Honor[];
  goldenGloveTiedRanks: Set<number>;
}

interface SeasonHonorsGroup {
  seasonId: string;
  seasonName: string;
  isActive: boolean;
  divisions: DivisionHonorsCard[];
}

const ALL_TIME_PAGE_SIZE = 10;

function formatCleanStat(detail: string): string | null {
  if (!detail) return null;
  const trimmed = detail.trim();
  if (!trimmed || /^\?\s*/.test(trimmed) || trimmed.includes('(?)')) return null;
  return trimmed;
}

function formatCompactStat(detail: string): string | null {
  const clean = formatCleanStat(detail);
  if (!clean) return null;
  return clean.replace(/\s*Goals Against$/i, ' GA').replace(/\s*Goals Allowed$/i, ' GA');
}

export const StatisticsPage: React.FC<StatisticsPageProps> = ({
  db,
  currentSeason,
  teamLookup,
  eloData,
}) => {
  const seasons = useMemo(
    () => getSeasonsNewestFirst(db.seasons).filter((s) => s.status !== 'no_data'),
    [db.seasons]
  );

  const defaultSeasonId = currentSeason?.id || seasons[0]?.id || 'all';
  const [selectedScope, setSelectedScope] = useState<string>(defaultSeasonId);
  const [divFilter, setDivFilter] = useState<DivisionFilter>(
    defaultSeasonId === 'all' ? 'all' : 'A'
  );
  const [openHelp, setOpenHelp] = useState<string | null>(null);
  const [tableQuery, setTableQuery] = useState('');
  const [sortCol, setSortCol] = useState<SortColumn>('winPct');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [tablePage, setTablePage] = useState<number>(1);
  const [hoveredDot, setHoveredDot] = useState<string | null>(null);
  const [hoveredTrendSeason, setHoveredTrendSeason] = useState<string | null>(null);
  const [scrollToHonorsPending, setScrollToHonorsPending] = useState(false);
  const winnersScrollerRef = useRef<HTMLDivElement | null>(null);
  const honorsSectionRef = useRef<HTMLElement | null>(null);

  const isAllTime = selectedScope === 'all';
  const selectedSeason = useMemo(() => {
    if (isAllTime) return null;
    return seasons.find((s) => s.id === selectedScope) || currentSeason || seasons[0] || null;
  }, [isAllTime, seasons, selectedScope, currentSeason]);

  const isCurrentSeason = Boolean(
    !isAllTime && selectedSeason && currentSeason && selectedSeason.id === currentSeason.id
  );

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

  const isDivAId = (divisionId: string): boolean => {
    const div = divMap.get(divisionId);
    return div?.tier === 1 || (div?.name || '').toLowerCase().includes('a');
  };

  const availableSeasonDivTags = useMemo<Array<'A' | 'B'>>(() => {
    if (isAllTime || !selectedSeason) return ['A', 'B'];
    const divs = db.divisions
      .filter((d) => d.seasonId === selectedSeason.id)
      .sort((a, b) => a.tier - b.tier);
    const tags: Array<'A' | 'B'> = [];
    for (const d of divs) {
      const tag: 'A' | 'B' = isDivAId(d.id) ? 'A' : 'B';
      if (!tags.includes(tag)) tags.push(tag);
    }
    return tags.length > 0 ? tags : ['A', 'B'];
  }, [isAllTime, selectedSeason, db.divisions, divMap]);

  useEffect(() => {
    setTablePage(1);
  }, [selectedScope, divFilter, tableQuery, sortCol, sortAsc]);

  // Keep division filter valid when switching between All-Time and individual seasons
  useEffect(() => {
    if (!isAllTime) {
      if (divFilter === 'all' || !availableSeasonDivTags.includes(divFilter)) {
        setDivFilter(availableSeasonDivTags[0] || 'A');
      }
      if (sortCol === 'peakElo') {
        setSortCol('winPct');
        setSortAsc(false);
      }
    } else if (sortCol === 'eloDelta' || sortCol === 'avgOppElo') {
      setSortCol('winPct');
      setSortAsc(false);
    }
  }, [isAllTime, availableSeasonDivTags, divFilter, sortCol]);

  useEffect(() => {
    if (scrollToHonorsPending && isAllTime && honorsSectionRef.current) {
      honorsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setScrollToHonorsPending(false);
    }
  }, [scrollToHonorsPending, isAllTime]);

  const handleScopeChange = (nextScope: string) => {
    setSelectedScope(nextScope);
    if (nextScope === 'all') {
      setDivFilter('all');
    } else {
      const nextDivs = db.divisions
        .filter((d) => d.seasonId === nextScope)
        .sort((a, b) => a.tier - b.tier);
      const nextTags: Array<'A' | 'B'> = [];
      for (const d of nextDivs) {
        const t: 'A' | 'B' = isDivAId(d.id) ? 'A' : 'B';
        if (!nextTags.includes(t)) nextTags.push(t);
      }
      if (divFilter === 'all' || (nextTags.length > 0 && !nextTags.includes(divFilter))) {
        setDivFilter(nextTags[0] || 'A');
      }
    }
  };

  const handleJumpToHallOfFame = () => {
    setSelectedScope('all');
    setDivFilter('all');
    setScrollToHonorsPending(true);
  };

  const analytics = useMemo(() => {
    const finalMatches = db.matches
      .filter((m) => {
        if (m.status !== 'final' || m.homeScore === null || m.awayScore === null) {
          return false;
        }
        if (!isAllTime && selectedSeason && m.seasonId !== selectedSeason.id) {
          return false;
        }
        if (divFilter === 'A' && !isDivAId(m.divisionId)) return false;
        if (divFilter === 'B' && isDivAId(m.divisionId)) return false;
        return true;
      })
      .sort(compareMatchesChronological);

    let totalGoals = 0;
    let totalCleanSheets = 0;
    let pkShootouts = 0;
    let drawsCount = 0;
    let oneGoalGames = 0;
    let twoGoalGames = 0;
    let threeFourGames = 0;
    let blowoutGames = 0;
    let lowScoringGames = 0;
    let midScoringGames = 0;
    let tenPlusGoalGames = 0;
    let scoredMatchCount = 0;
    let divAMatches = 0;
    let divAGoals = 0;
    let divBMatches = 0;
    let divBGoals = 0;

    let biggestMarginMatch: Match | null = null;
    let biggestMargin = -1;
    let singleTeamHigh: {
      team: string;
      goals: number;
      opponent: string;
      score: string;
      season: string;
    } | null = null;

    const gwGoalsMap = new Map<
      string,
      { seasonName: string; gw: number; goals: number; matches: number }
    >();

    const clubMap = new Map<string, ClubStatRow>();
    const clubDivSeen = new Map<string, Set<'A' | 'B'>>();

    const getOrCreate = (rawName: string, seasonId: string, divisionId: string): ClubStatRow => {
      const tid = resolveTeamId(teamLookup, rawName);
      const canonicalName = tid ? teamLookup.byId.get(tid)?.name || rawName : rawName;
      const key = tid || normalizeName(rawName);
      const dTag: 'A' | 'B' = isDivAId(divisionId) ? 'A' : 'B';

      if (!clubDivSeen.has(key)) clubDivSeen.set(key, new Set());
      clubDivSeen.get(key)!.add(dTag);

      let entry = clubMap.get(key);
      if (!entry) {
        const eloProf = eloData.byTeamKey.get(key);
        const seasonSnap =
          !isAllTime && selectedSeason
            ? eloData.bySeasonDivTeam.get(`${selectedSeason.id}::${divisionId}::${key}`)
            : undefined;

        entry = {
          key,
          teamId: tid,
          teamName: canonicalName,
          color: resolveTeamColor(teamLookup, canonicalName, seasonId),
          divisionTag: dTag,
          gp: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          forfeits: 0,
          gf: 0,
          ga: 0,
          gd: 0,
          gpg: 0,
          gapg: 0,
          totPg: 0,
          winPct: 0,
          cleanSheets: 0,
          bestWinStreak: 0,
          curWinStreak: 0,
          curUnbeatenStreak: 0,
          curUnbeatenWins: 0,
          curUnbeatenDraws: 0,
          oneGoalWins: 0,
          oneGoalLosses: 0,
          elo: seasonSnap?.endElo ?? eloProf?.currentElo ?? BASE_ELO,
          eloDelta: seasonSnap?.delta ?? 0,
          peakElo: eloProf?.peakElo ?? BASE_ELO,
          peakSeason: eloProf?.peakSeasonName || '',
          avgOppElo: seasonSnap?.avgOppElo ?? null,
        };
        clubMap.set(key, entry);
      }
      return entry;
    };

    for (const m of finalMatches) {
      const home = getOrCreate(m.homeTeam, m.seasonId, m.divisionId);
      const away = getOrCreate(m.awayTeam, m.seasonId, m.divisionId);

      if (m.forfeit === 'home') home.forfeits += 1;
      else if (m.forfeit === 'away') away.forfeits += 1;
      else if (m.forfeit === 'both') {
        home.forfeits += 1;
        away.forfeits += 1;
      }

      if (m.forfeit === 'both') {
        home.gp += 1;
        away.gp += 1;
        home.losses += 1;
        away.losses += 1;
        home.curWinStreak = 0;
        away.curWinStreak = 0;
        home.curUnbeatenStreak = 0;
        away.curUnbeatenStreak = 0;
        home.curUnbeatenWins = 0;
        away.curUnbeatenWins = 0;
        home.curUnbeatenDraws = 0;
        away.curUnbeatenDraws = 0;
        continue;
      }

      const hs = m.homeScore!;
      const as = m.awayScore!;
      const margin = Math.abs(hs - as);
      const combined = hs + as;
      scoredMatchCount += 1;
      totalGoals += combined;
      if (combined <= 4) lowScoringGames += 1;
      else if (combined <= 9) midScoringGames += 1;
      else tenPlusGoalGames += 1;
      if (m.homePk !== null && m.awayPk !== null) pkShootouts += 1;

      if (hs === 0) totalCleanSheets += 1;
      if (as === 0) totalCleanSheets += 1;
      if (margin === 0) drawsCount += 1;
      else if (margin === 1) oneGoalGames += 1;
      else if (margin === 2) twoGoalGames += 1;
      else if (margin <= 4) threeFourGames += 1;
      else blowoutGames += 1;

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
        existing.goals += combined;
        existing.matches += 1;
        gwGoalsMap.set(gwKey, existing);
      }

      if (isDivAId(m.divisionId)) {
        divAMatches += 1;
        divAGoals += combined;
      } else {
        divBMatches += 1;
        divBGoals += combined;
      }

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
        home.curUnbeatenStreak += 1;
        home.curUnbeatenWins += 1;
        if (home.curWinStreak > home.bestWinStreak) home.bestWinStreak = home.curWinStreak;
        away.curWinStreak = 0;
        away.curUnbeatenStreak = 0;
        away.curUnbeatenWins = 0;
        away.curUnbeatenDraws = 0;
        if (margin === 1) {
          home.oneGoalWins += 1;
          away.oneGoalLosses += 1;
        }
      } else if (as > hs) {
        away.wins += 1;
        home.losses += 1;
        away.curWinStreak += 1;
        away.curUnbeatenStreak += 1;
        away.curUnbeatenWins += 1;
        if (away.curWinStreak > away.bestWinStreak) away.bestWinStreak = away.curWinStreak;
        home.curWinStreak = 0;
        home.curUnbeatenStreak = 0;
        home.curUnbeatenWins = 0;
        home.curUnbeatenDraws = 0;
        if (margin === 1) {
          away.oneGoalWins += 1;
          home.oneGoalLosses += 1;
        }
      } else {
        home.draws += 1;
        away.draws += 1;
        home.curWinStreak = 0;
        away.curWinStreak = 0;
        home.curUnbeatenStreak += 1;
        home.curUnbeatenDraws += 1;
        away.curUnbeatenStreak += 1;
        away.curUnbeatenDraws += 1;
      }
    }

    const clubs = Array.from(clubMap.values()).map((c) => {
      const seen = clubDivSeen.get(c.key);
      const divisionTag: 'A' | 'B' | 'Both' =
        seen && seen.size > 1 ? 'Both' : seen?.has('A') ? 'A' : 'B';
      return {
        ...c,
        divisionTag,
        gd: c.gf - c.ga,
        gpg: c.gp > 0 ? c.gf / c.gp : 0,
        gapg: c.gp > 0 ? c.ga / c.gp : 0,
        totPg: c.gp > 0 ? (c.gf + c.ga) / c.gp : 0,
        winPct: c.gp > 0 ? ((c.wins + c.draws * 0.5) / c.gp) * 100 : 0,
      };
    });

    const minGp = isAllTime ? 5 : 2;
    const qualifiedClubs = clubs.filter((c) => c.gp >= minGp);
    const qualPool = qualifiedClubs.length > 0 ? qualifiedClubs : clubs;

    const longestWinStreak =
      [...clubs].sort((a, b) => b.bestWinStreak - a.bestWinStreak || b.wins - a.wins)[0] || null;
    const highestScoringGw =
      Array.from(gwGoalsMap.values()).sort((a, b) => b.goals - a.goals)[0] || null;

    const clutchKing =
      [...clubs]
        .filter((c) => c.oneGoalWins + c.oneGoalLosses >= (isAllTime ? 3 : 2))
        .sort((a, b) => {
          const pctA = a.oneGoalWins / (a.oneGoalWins + a.oneGoalLosses);
          const pctB = b.oneGoalWins / (b.oneGoalWins + b.oneGoalLosses);
          if (pctB !== pctA) return pctB - pctA;
          return b.oneGoalWins - a.oneGoalWins;
        })[0] || null;

    const heartbreakLeader =
      [...clubs]
        .filter((c) => c.oneGoalLosses > 0)
        .sort((a, b) => b.oneGoalLosses - a.oneGoalLosses || a.oneGoalWins - b.oneGoalWins)[0] ||
      null;

    // Active Hot Streak (current active season only)
    const activeHotStreak = isCurrentSeason
      ? [...clubs]
          .filter((c) => c.curUnbeatenStreak >= 2)
          .sort(
            (a, b) =>
              b.curUnbeatenStreak - a.curUnbeatenStreak ||
              b.curWinStreak - a.curWinStreak ||
              b.winPct - a.winPct
          )[0] || null
      : null;

    // All-time division-filtered final matches (used for All-Time Season-by-Season Trends)
    const allDivFinalMatches = isAllTime
      ? db.matches
          .filter((m) => {
            if (m.status !== 'final' || m.homeScore === null || m.awayScore === null) return false;
            if (divFilter === 'A' && !isDivAId(m.divisionId)) return false;
            if (divFilter === 'B' && isDivAId(m.divisionId)) return false;
            return true;
          })
          .sort(compareMatchesChronological)
      : [];

    // Playoff Pedigree (strictly scoped to current filter, no All-Time fallback in single-season mode)
    const scopedPlayoffMatches = finalMatches.filter((m) => m.stage === 'playoff');

    const titleCountByKey = new Map<string, number>();
    for (const h of db.honors) {
      if (h.awardType !== 'division_winner' || !isPrimaryHonor(h)) continue;
      if (!isAllTime && selectedSeason && h.seasonId !== selectedSeason.id) {
        continue;
      }
      if (divFilter === 'A' && !isDivAId(h.divisionId)) continue;
      if (divFilter === 'B' && isDivAId(h.divisionId)) continue;
      const raw = h.teamName || h.recipient;
      if (!raw) continue;
      const k = resolveTeamId(teamLookup, raw) || normalizeName(raw);
      titleCountByKey.set(k, (titleCountByKey.get(k) || 0) + 1);
    }

    const playoffMap = new Map<
      string,
      { key: string; teamId: string | null; teamName: string; wins: number; losses: number; gp: number; titles: number }
    >();
    const bumpPlayoff = (rawName: string, won: boolean) => {
      const tid = resolveTeamId(teamLookup, rawName);
      const canonicalName = tid ? teamLookup.byId.get(tid)?.name || rawName : rawName;
      const k = tid || normalizeName(rawName);
      const cur = playoffMap.get(k) || {
        key: k,
        teamId: tid,
        teamName: canonicalName,
        wins: 0,
        losses: 0,
        gp: 0,
        titles: titleCountByKey.get(k) || 0,
      };
      cur.gp += 1;
      if (won) cur.wins += 1;
      else cur.losses += 1;
      playoffMap.set(k, cur);
    };

    for (const m of scopedPlayoffMatches) {
      const hs = m.homeScore!;
      const as = m.awayScore!;
      if (hs > as) {
        bumpPlayoff(m.homeTeam, true);
        bumpPlayoff(m.awayTeam, false);
      } else if (as > hs) {
        bumpPlayoff(m.awayTeam, true);
        bumpPlayoff(m.homeTeam, false);
      } else if (m.homePk !== null && m.awayPk !== null && m.homePk !== m.awayPk) {
        const homeWonPk = m.homePk > m.awayPk;
        bumpPlayoff(m.homeTeam, homeWonPk);
        bumpPlayoff(m.awayTeam, !homeWonPk);
      }
    }
    const playoffEntries = Array.from(playoffMap.values());
    const minPlayoffGp = isAllTime ? 3 : 2;
    const playoffQualified = playoffEntries.filter((p) => p.gp >= minPlayoffGp);
    const playoffPool = playoffQualified.length > 0 ? playoffQualified : playoffEntries;
    const playoffPedigree =
      [...playoffPool].sort((a, b) => {
        const pctA = a.gp > 0 ? a.wins / a.gp : 0;
        const pctB = b.gp > 0 ? b.wins / b.gp : 0;
        if (pctB !== pctA) return pctB - pctA;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.titles - a.titles;
      })[0] || null;

    // Biggest Rivalry (strictly scoped; requires at least 2 meetings)
    const buildRivalryList = (sourceMatches: Match[]) => {
      const pairMap = new Map<
        string,
        {
          keyA: string;
          teamAId: string | null;
          teamAName: string;
          keyB: string;
          teamBId: string | null;
          teamBName: string;
          meetings: number;
          aWins: number;
          bWins: number;
          draws: number;
          totalGoals: number;
        }
      >();
      for (const m of sourceMatches) {
        const hTid = resolveTeamId(teamLookup, m.homeTeam);
        const hName = hTid ? teamLookup.byId.get(hTid)?.name || m.homeTeam : m.homeTeam;
        const hKey = hTid || normalizeName(m.homeTeam);
        const aTid = resolveTeamId(teamLookup, m.awayTeam);
        const aName = aTid ? teamLookup.byId.get(aTid)?.name || m.awayTeam : m.awayTeam;
        const aKey = aTid || normalizeName(m.awayTeam);
        if (hKey === aKey) continue;

        const homeFirst = hKey < aKey;
        const keyA = homeFirst ? hKey : aKey;
        const keyB = homeFirst ? aKey : hKey;
        const pairKey = `${keyA}::${keyB}`;
        const cur = pairMap.get(pairKey) || {
          keyA,
          teamAId: homeFirst ? hTid : aTid,
          teamAName: homeFirst ? hName : aName,
          keyB,
          teamBId: homeFirst ? aTid : hTid,
          teamBName: homeFirst ? aName : hName,
          meetings: 0,
          aWins: 0,
          bWins: 0,
          draws: 0,
          totalGoals: 0,
        };
        const hs = m.homeScore!;
        const as = m.awayScore!;
        cur.meetings += 1;
        cur.totalGoals += hs + as;
        if (hs === as) {
          cur.draws += 1;
        } else if ((homeFirst && hs > as) || (!homeFirst && as > hs)) {
          cur.aWins += 1;
        } else {
          cur.bWins += 1;
        }
        pairMap.set(pairKey, cur);
      }
      return Array.from(pairMap.values()).sort(
        (a, b) => b.meetings - a.meetings || b.totalGoals - a.totalGoals
      );
    };

    const scopedRivalries = buildRivalryList(finalMatches);
    const biggestRivalry =
      scopedRivalries[0] && scopedRivalries[0].meetings >= 2 ? scopedRivalries[0] : null;

    // Season-by-Season League Trends (All-Time view only)
    const seasonBuckets = new Map<
      string,
      {
        seasonId: string;
        seasonName: string;
        matches: number;
        goals: number;
        blowouts: number;
        closeGames: number;
      }
    >();
    for (const m of allDivFinalMatches) {
      const sName = seasonNameMap.get(m.seasonId) || m.seasonId;
      const cur = seasonBuckets.get(m.seasonId) || {
        seasonId: m.seasonId,
        seasonName: sName,
        matches: 0,
        goals: 0,
        blowouts: 0,
        closeGames: 0,
      };
      const hs = m.homeScore!;
      const as = m.awayScore!;
      const diff = Math.abs(hs - as);
      cur.matches += 1;
      cur.goals += hs + as;
      if (diff >= 5) cur.blowouts += 1;
      if (diff === 1 || diff === 2) cur.closeGames += 1;
      seasonBuckets.set(m.seasonId, cur);
    }
    const seasonTrends = Array.from(seasonBuckets.values())
      .filter((s) => s.matches > 0)
      .sort((a, b) => (seasonOrderMap.get(a.seasonId) ?? 0) - (seasonOrderMap.get(b.seasonId) ?? 0))
      .map((s) => ({
        ...s,
        goalsPerMatch: s.goals / s.matches,
        blowoutPct: (s.blowouts / s.matches) * 100,
        closePct: (s.closeGames / s.matches) * 100,
      }));

    // Toughest Schedule (highest average pre-match opponent Elo)
    let toughestSchedule: {
      teamId: string | null;
      teamName: string;
      avgOppElo: number;
      matches: number;
      record: string;
    } | null = null;
    if (!isAllTime) {
      const best = [...clubs]
        .filter((c) => c.avgOppElo !== null && c.gp >= 2)
        .sort((a, b) => (b.avgOppElo ?? 0) - (a.avgOppElo ?? 0))[0];
      if (best && best.avgOppElo !== null) {
        toughestSchedule = {
          teamId: best.teamId,
          teamName: best.teamName,
          avgOppElo: best.avgOppElo,
          matches: best.gp,
          record: `${best.wins}-${best.draws}-${best.losses}`,
        };
      }
    } else {
      const careerSos: Array<{
        teamId: string | null;
        teamName: string;
        avgOppElo: number;
        matches: number;
        record: string;
      }> = [];
      for (const c of clubs) {
        const prof = eloData.byTeamKey.get(c.key);
        if (!prof) continue;
        const pts = prof.history.filter((pt) => {
          if (divFilter === 'A' && !isDivAId(pt.divisionId)) return false;
          if (divFilter === 'B' && isDivAId(pt.divisionId)) return false;
          return true;
        });
        if (pts.length < 5) continue;
        const avg = Math.round(pts.reduce((s, p) => s + p.oppEloBefore, 0) / pts.length);
        careerSos.push({
          teamId: c.teamId,
          teamName: c.teamName,
          avgOppElo: avg,
          matches: pts.length,
          record: `${c.wins}-${c.draws}-${c.losses}`,
        });
      }
      toughestSchedule = careerSos.sort((a, b) => b.avgOppElo - a.avgOppElo)[0] || null;
    }

    // Table Rank vs. Elo Rank Spotlight (Single-Season view only, for selectedSeason)
    const tableVsEloRows: Array<DivisionEloRankingRow & { divisionName: string }> = [];
    if (!isAllTime && selectedSeason) {
      const seasonDivs = db.divisions.filter((d) => {
        if (d.seasonId !== selectedSeason.id) return false;
        if (divFilter === 'A' && !isDivAId(d.id)) return false;
        if (divFilter === 'B' && isDivAId(d.id)) return false;
        return true;
      });
      for (const d of seasonDivs) {
        const rows = buildDivisionEloRankings(db, teamLookup, d, eloData);
        for (const r of rows) {
          if (r.gp >= 2) {
            tableVsEloRows.push({ ...r, divisionName: d.name });
          }
        }
      }
    }
    const overperformer =
      [...tableVsEloRows]
        .filter((r) => r.rankDiff < 0)
        .sort((a, b) => a.rankDiff - b.rankDiff || a.standingsRank - b.standingsRank)[0] || null;
    const underratedClub =
      [...tableVsEloRows]
        .filter((r) => r.rankDiff > 0)
        .sort((a, b) => b.rankDiff - a.rankDiff || b.currentElo - a.currentElo)[0] || null;

    const mostEntertaining = [...qualPool].sort((a, b) => b.totPg - a.totPg)[0] || null;
    const brickWall =
      [...qualPool].sort((a, b) => a.gapg - b.gapg || b.cleanSheets - a.cleanSheets)[0] || null;
    const shutoutLeader =
      [...clubs].sort((a, b) => b.cleanSheets - a.cleanSheets || a.gapg - b.gapg)[0] || null;
    const topAttack =
      [...qualPool].sort((a, b) => b.gpg - a.gpg || b.gf - a.gf)[0] || null;
    const bestGoalDiff =
      [...clubs].sort((a, b) => b.gd - a.gd || b.gf - a.gf)[0] || null;
    const highestWinPct =
      [...qualPool].sort((a, b) => b.winPct - a.winPct || b.wins - a.wins)[0] || null;

    const allScopedUpsets = eloData.allUpsets.filter((u) => {
      if (!isAllTime && selectedSeason && u.seasonId !== selectedSeason.id) return false;
      if (divFilter === 'A' && !isDivAId(u.divisionId)) return false;
      if (divFilter === 'B' && isDivAId(u.divisionId)) return false;
      return true;
    });

    const upsetCounts = new Map<
      string,
      { name: string; id: string | null; count: number; maxGap: number }
    >();
    for (const u of allScopedUpsets) {
      const k = u.winnerId || normalizeName(u.winnerName);
      const cur = upsetCounts.get(k) || {
        name: u.winnerName,
        id: u.winnerId,
        count: 0,
        maxGap: 0,
      };
      cur.count += 1;
      if (u.eloGap > cur.maxGap) cur.maxGap = u.eloGap;
      upsetCounts.set(k, cur);
    }
    const giantKiller =
      Array.from(upsetCounts.values()).sort(
        (a, b) => b.count - a.count || b.maxGap - a.maxGap
      )[0] || null;
    const biggestUpset = allScopedUpsets[0] || null;

    const biggestClimber = !isAllTime
      ? [...clubs].filter((c) => c.gp > 0).sort((a, b) => b.eloDelta - a.eloDelta)[0] || null
      : [...clubs].sort((a, b) => b.peakElo - a.peakElo)[0] || null;

    const highScoring = [...finalMatches]
      .filter((m) => m.forfeit !== 'both')
      .sort((a, b) => b.homeScore! + b.awayScore! - (a.homeScore! + a.awayScore!))
      .slice(0, 8);

    // Honors archive (respects division filter)
    const seasonStatusMap = new Map(db.seasons.map((s) => [s.id, s.status]));
    const rawDivisionHonors = new Map<string, Map<string, Honor[]>>();
    for (const h of db.honors) {
      if (!h.seasonId || !h.divisionId) continue;
      if (divFilter === 'A' && !isDivAId(h.divisionId)) continue;
      if (divFilter === 'B' && isDivAId(h.divisionId)) continue;
      if (!rawDivisionHonors.has(h.seasonId)) {
        rawDivisionHonors.set(h.seasonId, new Map());
      }
      const byDiv = rawDivisionHonors.get(h.seasonId)!;
      const list = byDiv.get(h.divisionId) ?? [];
      list.push(h);
      byDiv.set(h.divisionId, list);
    }

    const honorsBySeason: SeasonHonorsGroup[] = Array.from(rawDivisionHonors.entries())
      .map(([seasonId, byDiv]) => {
        const divisions: DivisionHonorsCard[] = Array.from(byDiv.entries())
          .map(([divisionId, divList]) => {
            const div = divMap.get(divisionId);
            const races = groupDivisionAwardRaces(divList);
            const champRace = races.find((r) => r.awardType === 'division_winner');
            const bootRace = races.find((r) => r.awardType === 'golden_boot');
            const gloveRace = races.find((r) => r.awardType === 'golden_glove');
            return {
              divisionId,
              divisionName: div?.name || divisionId,
              tier: div?.tier ?? (divisionId.toLowerCase().endsWith('-a') ? 1 : 2),
              champion: champRace ? champRace.winner : null,
              goldenBoot: bootRace ? bootRace.winner : null,
              goldenBootRunnersUp: bootRace ? bootRace.runnersUp : [],
              goldenBootTiedRanks: bootRace ? bootRace.tiedRanks : new Set<number>(),
              goldenGlove: gloveRace ? gloveRace.winner : null,
              goldenGloveRunnersUp: gloveRace ? gloveRace.runnersUp : [],
              goldenGloveTiedRanks: gloveRace ? gloveRace.tiedRanks : new Set<number>(),
            };
          })
          .sort((a, b) => a.tier - b.tier);

        return {
          seasonId,
          seasonName: seasonNameMap.get(seasonId) || seasonId,
          isActive: seasonStatusMap.get(seasonId) === 'active',
          divisions,
        };
      })
      .sort(
        (a, b) =>
          (seasonOrderMap.get(b.seasonId) ?? 0) - (seasonOrderMap.get(a.seasonId) ?? 0)
      );

    const selectedSeasonHonors: DivisionHonorsCard[] =
      !isAllTime && selectedSeason
        ? honorsBySeason
            .find((g) => g.seasonId === selectedSeason.id)
            ?.divisions.filter((d) =>
              Boolean(
                d.champion?.recipient.trim() ||
                  d.goldenBoot?.recipient.trim() ||
                  d.goldenBoot?.teamName.trim() ||
                  d.goldenGlove?.recipient.trim() ||
                  d.goldenGlove?.teamName.trim()
              )
            ) || []
        : [];

    const matchCount = finalMatches.length;
    const marginBuckets = [
      { label: 'Draw (0)', count: drawsCount, color: '#64748B' },
      { label: '1-Goal', count: oneGoalGames, color: '#059669' },
      { label: '2-Goal', count: twoGoalGames, color: '#10B981' },
      { label: '3-4 Goals', count: threeFourGames, color: '#D97706' },
      { label: '5+ Blowout', count: blowoutGames, color: '#E11D48' },
    ];

    return {
      matchCount,
      scoredMatchCount,
      totalGoals,
      goalsPerMatch: scoredMatchCount > 0 ? totalGoals / scoredMatchCount : 0,
      totalCleanSheets,
      pkShootouts,
      oneGoalGames,
      twoGoalGames,
      blowoutGames,
      lowScoringGames,
      midScoringGames,
      tenPlusGoalGames,
      drawsCount,
      divAGpg: divAMatches > 0 ? divAGoals / divAMatches : 0,
      divBGpg: divBMatches > 0 ? divBGoals / divBMatches : 0,
      clubs,
      qualifiedClubs,
      minGp,
      longestWinStreak,
      singleTeamHigh,
      biggestMarginMatch,
      biggestMargin,
      highestScoringGw,
      clutchKing,
      heartbreakLeader,
      activeHotStreak,
      playoffPedigree,
      biggestRivalry,
      topAttack,
      bestGoalDiff,
      highestWinPct,
      seasonTrends,
      toughestSchedule,
      overperformer,
      underratedClub,
      mostEntertaining,
      brickWall,
      shutoutLeader,
      giantKiller,
      biggestUpset,
      biggestClimber,
      highScoring,
      scopedUpsets: allScopedUpsets.slice(0, 8),
      marginBuckets,
      honorsBySeason,
      selectedSeasonHonors,
    };
  }, [
    db,
    isAllTime,
    isCurrentSeason,
    selectedSeason,
    divFilter,
    teamLookup,
    eloData,
    seasonNameMap,
    seasonOrderMap,
    divMap,
  ]);

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortAsc(!sortAsc);
    } else {
      setSortCol(col);
      setSortAsc(col === 'teamName' || col === 'gapg' || col === 'ga');
    }
  };

  const sortedClubs = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    const list = analytics.clubs.filter((c) =>
      q ? c.teamName.toLowerCase().includes(q) : true
    );
    return list.sort((a, b) => {
      let diff = 0;
      if (sortCol === 'teamName') diff = a.teamName.localeCompare(b.teamName);
      else if (sortCol === 'gp') diff = a.gp - b.gp;
      else if (sortCol === 'winPct') diff = a.winPct - b.winPct;
      else if (sortCol === 'gf') diff = a.gf - b.gf;
      else if (sortCol === 'gpg') diff = a.gpg - b.gpg;
      else if (sortCol === 'ga') diff = a.ga - b.ga;
      else if (sortCol === 'gapg') diff = a.gapg - b.gapg;
      else if (sortCol === 'totPg') diff = a.totPg - b.totPg;
      else if (sortCol === 'gd') diff = a.gd - b.gd;
      else if (sortCol === 'cleanSheets') diff = a.cleanSheets - b.cleanSheets;
      else if (sortCol === 'bestWinStreak') diff = a.bestWinStreak - b.bestWinStreak;
      else if (sortCol === 'elo') diff = a.elo - b.elo;
      else if (sortCol === 'peakElo') diff = a.peakElo - b.peakElo;
      else if (sortCol === 'eloDelta') diff = a.eloDelta - b.eloDelta;
      else if (sortCol === 'avgOppElo') diff = (a.avgOppElo ?? 0) - (b.avgOppElo ?? 0);

      if (diff !== 0) return sortAsc ? diff : -diff;
      return b.gd - a.gd || b.gf - a.gf;
    });
  }, [analytics.clubs, tableQuery, sortCol, sortAsc]);

  // Paginate All-Time to 10/page; individual seasons show all clubs
  const isPaginated = isAllTime && sortedClubs.length > ALL_TIME_PAGE_SIZE;
  const totalTablePages = isPaginated ? Math.ceil(sortedClubs.length / ALL_TIME_PAGE_SIZE) : 1;
  const safeTablePage = Math.min(tablePage, totalTablePages);
  const visibleClubs = isPaginated
    ? sortedClubs.slice(
        (safeTablePage - 1) * ALL_TIME_PAGE_SIZE,
        safeTablePage * ALL_TIME_PAGE_SIZE
      )
    : sortedClubs;
  const rankOffset = isPaginated ? (safeTablePage - 1) * ALL_TIME_PAGE_SIZE : 0;

  const scatterGeom = useMemo(() => {
    const pts = analytics.qualifiedClubs.length >= 2 ? analytics.qualifiedClubs : analytics.clubs;
    if (pts.length < 2) return null;
    const W = 580;
    const H = 300;
    const pL = 48;
    const pR = 20;
    const pT = 22;
    const pB = 38;
    const pW = W - pL - pR;
    const pH = H - pT - pB;

    const avgGpg = pts.reduce((s, p) => s + p.gpg, 0) / pts.length;
    const avgGapg = pts.reduce((s, p) => s + p.gapg, 0) / pts.length;

    const minX = Math.max(0, Math.min(...pts.map((p) => p.gpg)) - 0.5);
    const maxX = Math.max(...pts.map((p) => p.gpg)) + 0.6;
    const minY = Math.max(0, Math.min(...pts.map((p) => p.gapg)) - 0.5);
    const maxY = Math.max(...pts.map((p) => p.gapg)) + 0.6;

    const sx = (v: number) => pL + ((v - minX) / Math.max(0.5, maxX - minX)) * pW;
    const sy = (v: number) => pT + ((v - minY) / Math.max(0.5, maxY - minY)) * pH;

    return { W, H, pL, pR, pT, pB, pW, pH, avgGpg, avgGapg, sx, sy, pts };
  }, [analytics.qualifiedClubs, analytics.clubs]);

  const hoveredClub = useMemo(
    () => (hoveredDot ? analytics.clubs.find((c) => c.key === hoveredDot) || null : null),
    [hoveredDot, analytics.clubs]
  );

  const trendGeom = useMemo(() => {
    const pts = analytics.seasonTrends;
    if (pts.length < 2) return null;
    const W = 860;
    const H = 220;
    const pL = 48;
    const pR = 48;
    const pT = 22;
    const pB = 40;
    const pW = W - pL - pR;
    const pH = H - pT - pB;

    const minG = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.goalsPerMatch)) - 0.8));
    const maxG = Math.ceil(Math.max(...pts.map((p) => p.goalsPerMatch)) + 0.8);
    const maxB = Math.max(30, Math.ceil((Math.max(...pts.map((p) => p.blowoutPct)) + 6) / 10) * 10);

    const sx = (idx: number) => pL + (idx / Math.max(1, pts.length - 1)) * pW;
    const syGoals = (v: number) => pT + pH - ((v - minG) / Math.max(1, maxG - minG)) * pH;
    const syBlowout = (v: number) => pT + pH - (v / Math.max(10, maxB)) * pH;

    const goalsPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(i).toFixed(1)} ${syGoals(p.goalsPerMatch).toFixed(1)}`)
      .join(' ');
    const blowoutPath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${sx(i).toFixed(1)} ${syBlowout(p.blowoutPct).toFixed(1)}`)
      .join(' ');

    return { W, H, pL, pR, pT, pB, pW, pH, minG, maxG, maxB, sx, syGoals, syBlowout, goalsPath, blowoutPath, pts };
  }, [analytics.seasonTrends]);

  const hoveredTrend = useMemo(
    () =>
      hoveredTrendSeason
        ? analytics.seasonTrends.find((s) => s.seasonId === hoveredTrendSeason) || null
        : null,
    [hoveredTrendSeason, analytics.seasonTrends]
  );

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) return <ArrowUpDown className="w-3 h-3 opacity-40 inline ml-0.5" />;
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 text-[#34D399] inline ml-0.5" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#34D399] inline ml-0.5" />
    );
  };

  const scrollWinners = (dir: -1 | 1) => {
    if (!winnersScrollerRef.current) return;
    winnersScrollerRef.current.scrollBy({ left: dir * 390, behavior: 'smooth' });
  };

  const closePct =
    analytics.scoredMatchCount > 0
      ? Math.round(((analytics.oneGoalGames + analytics.twoGoalGames) / analytics.scoredMatchCount) * 100)
      : 0;
  const oneGoalPct =
    analytics.scoredMatchCount > 0
      ? Math.round((analytics.oneGoalGames / analytics.scoredMatchCount) * 100)
      : 0;
  const blowoutPct =
    analytics.scoredMatchCount > 0
      ? Math.round((analytics.blowoutGames / analytics.scoredMatchCount) * 100)
      : 0;
  const tenPlusPct =
    analytics.scoredMatchCount > 0
      ? Math.round((analytics.tenPlusGoalGames / analytics.scoredMatchCount) * 100)
      : 0;
  const lowScoringPct =
    analytics.scoredMatchCount > 0
      ? Math.round((analytics.lowScoringGames / analytics.scoredMatchCount) * 100)
      : 0;
  const highScoringPct = tenPlusPct;
  const midScoringPct =
    analytics.scoredMatchCount > 0
      ? Math.max(0, 100 - lowScoringPct - highScoringPct)
      : 0;

  const pulseMetrics = [
    {
      label: 'Matches',
      value: analytics.matchCount.toLocaleString(),
      sub: `${analytics.pkShootouts} PK shootouts`,
      help: 'Total completed matches in this view, including postseason penalty shootouts.',
    },
    {
      label: 'Total Goals',
      value: analytics.totalGoals.toLocaleString(),
      sub: `${analytics.goalsPerMatch.toFixed(2)} / match`,
      help: 'Combined goals scored by both teams across all final matches.',
    },
    {
      label: 'Clean Sheets',
      value: analytics.totalCleanSheets.toLocaleString(),
      sub: 'Shutouts',
      help: 'Number of times a club held their opponent to 0 goals in a match.',
    },
    {
      label: '1-Goal Games',
      value: analytics.oneGoalGames.toLocaleString(),
      sub: `${oneGoalPct}% of matches`,
      help: 'Matches decided by a margin of exactly 1 goal (tightest finishes).',
    },
    {
      label: '5+ Blowouts',
      value: analytics.blowoutGames.toLocaleString(),
      sub: `${blowoutPct}% of matches`,
      help: 'Matches decided by 5 or more goals.',
    },
    isAllTime && divFilter === 'all'
      ? {
          label: 'Div A vs B',
          value: `${analytics.divAGpg.toFixed(1)} vs ${analytics.divBGpg.toFixed(1)}`,
          sub: 'Goals / match',
          help: 'Average combined goals per match in Division A compared to Division B.',
        }
      : {
          label: '10+ Goal Games',
          value: analytics.tenPlusGoalGames.toLocaleString(),
          sub: `${tenPlusPct}% of matches`,
          help: 'Matches with 10 or more combined goals scored by both clubs.',
        },
  ];

  const scopeLabel = isAllTime
    ? 'All-Time'
    : selectedSeason?.name || currentSeason?.name || 'Current Season';

  const divisionFilterOptions: ReadonlyArray<readonly [DivisionFilter, string]> = isAllTime
    ? [
        ['all', 'All Divs'],
        ['A', 'Div A'],
        ['B', 'Div B'],
      ]
    : availableSeasonDivTags.map((tag) => [tag, `Div ${tag}`] as const);

  // Order dropdown: Current Season first, then All-Time, then past seasons newest-first
  const dropdownSeasons = useMemo(() => {
    const cur = currentSeason
      ? seasons.find((s) => s.id === currentSeason.id) || null
      : null;
    const rest = seasons.filter((s) => s.id !== cur?.id);
    return { cur, rest };
  }, [seasons, currentSeason]);

  return (
    <div className="space-y-7">
      {/* CHAPTER 1: HIGH-LEVEL LEAGUE PULSE */}
      <section className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] border-b-4 border-b-[#10B981] p-4 sm:p-5 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              League Stats
            </h1>
            <p className="text-xs text-[#94A3B8]">
              {isAllTime
                ? 'Complete all-time BG Futsal statistical almanac across every recorded season'
                : `${scopeLabel} (Division ${divFilter}) overview, records, club metrics, parity, and Elo`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="stats-scope-select"
              aria-label="Select Season or All-Time"
              value={selectedScope}
              onChange={(e) => handleScopeChange(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[#162947] border border-[#2B4570] text-xs sm:text-sm font-extrabold text-white focus:outline-none focus:border-[#10B981] cursor-pointer"
            >
              {dropdownSeasons.cur && (
                <option
                  value={dropdownSeasons.cur.id}
                  className="bg-[#0A1526] text-white"
                >
                  {dropdownSeasons.cur.name} (Current)
                </option>
              )}
              <option value="all" className="bg-[#0A1526] text-white">
                All-Time
              </option>
              {dropdownSeasons.rest.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0A1526] text-white">
                  {s.name}
                </option>
              ))}
            </select>

            <div className="inline-flex p-0.5 rounded-lg bg-[#12223C] border border-white/10">
              {divisionFilterOptions.map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDivFilter(val)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                    divFilter === val
                      ? val === 'A'
                        ? 'bg-[#059669] text-white'
                        : val === 'B'
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white text-[#0A1526]'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 6-Metric League Pulse Strip with Interactive ? Info Bubbles */}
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

      {/* SINGLE-SEASON HONORS (Shown near top for seasons with recorded awards) */}
      {!isAllTime && analytics.selectedSeasonHonors.length > 0 && (
        <section className="bg-[#0A1526] text-white border border-[#1E3252] rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 kinetic-gradient text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FCD34D]" />
              <h2 className="text-xs font-black uppercase tracking-wider">
                {scopeLabel} Season Honors (Division {divFilter})
              </h2>
            </div>
            <button
              type="button"
              onClick={handleJumpToHallOfFame}
              className="text-[11px] font-extrabold text-white/90 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              All-Time Hall of Fame
            </button>
          </div>

          <div className="p-4 space-y-3">
            {analytics.selectedSeasonHonors.map((divCard) => {
              const bootStat = divCard.goldenBoot
                ? formatCleanStat(divCard.goldenBoot.statDetail)
                : null;
              const gloveStat = divCard.goldenGlove
                ? formatCleanStat(divCard.goldenGlove.statDetail)
                : null;
              const isSelectedActive = selectedSeason?.status === 'active';
              return (
                <div
                  key={divCard.divisionId}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start"
                >
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-gradient-to-r from-[#F59E0B]/20 to-[#D97706]/10 border border-[#F59E0B]/40">
                    <div className="w-9 h-9 rounded-lg bg-[#F59E0B] text-[#0A1526] flex items-center justify-center shrink-0">
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-black uppercase tracking-wider text-[#FCD34D]">
                        Champion
                      </span>
                      <span className="block text-sm font-black text-white truncate">
                        {divCard.champion
                          ? divCard.champion.recipient
                          : isSelectedActive
                            ? 'TBD (Playoffs)'
                            : 'Not recorded'}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#12223C] border border-[#10B981]/30 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#059669]/25 text-[#34D399] flex items-center justify-center shrink-0">
                        <Award className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[10px] font-black uppercase tracking-wider text-[#34D399]">
                          Golden Boot
                        </span>
                        <span className="block text-sm font-extrabold text-white truncate">
                          {divCard.goldenBoot ? formatHonorRecipient(divCard.goldenBoot) : '-'}
                        </span>
                        {divCard.goldenBoot?.teamName && (
                          <span className="block text-[11px] font-semibold text-[#94A3B8] truncate">
                            {divCard.goldenBoot.teamName}
                          </span>
                        )}
                        {bootStat && (
                          <span className="block text-[10px] font-bold text-[#34D399] tabular-nums">
                            {bootStat}
                          </span>
                        )}
                      </div>
                    </div>

                    {divCard.goldenBootRunnersUp.length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-[#94A3B8]">
                          Runners-Up
                        </span>
                        {divCard.goldenBootRunnersUp.map((ru) => {
                          const r = getHonorRank(ru);
                          const stat = formatCompactStat(ru.statDetail);
                          return (
                            <div
                              key={ru.id}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[10px] font-black text-[#34D399] tabular-nums shrink-0">
                                  {formatRankBadge(r, divCard.goldenBootTiedRanks.has(r))}
                                </span>
                                <span className="font-bold text-white/90 truncate">
                                  {formatHonorRecipient(ru)}
                                  {ru.teamName ? ` (${ru.teamName})` : ''}
                                </span>
                              </div>
                              {stat && (
                                <span className="text-[10px] font-bold text-[#94A3B8] tabular-nums shrink-0">
                                  {stat}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-[#12223C] border border-[#3B82F6]/30 space-y-2.5">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-[#2563EB]/25 text-[#93C5FD] flex items-center justify-center shrink-0">
                        <Shield className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="block text-[10px] font-black uppercase tracking-wider text-[#93C5FD]">
                          Golden Glove
                        </span>
                        <span className="block text-sm font-extrabold text-white truncate">
                          {divCard.goldenGlove ? formatHonorRecipient(divCard.goldenGlove) : '-'}
                        </span>
                        {divCard.goldenGlove?.teamName && (
                          <span className="block text-[11px] font-semibold text-[#94A3B8] truncate">
                            {divCard.goldenGlove.teamName}
                          </span>
                        )}
                        {gloveStat && (
                          <span className="block text-[10px] font-bold text-[#93C5FD] tabular-nums">
                            {gloveStat}
                          </span>
                        )}
                      </div>
                    </div>

                    {divCard.goldenGloveRunnersUp.length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1">
                        <span className="block text-[9px] font-black uppercase tracking-wider text-[#94A3B8]">
                          Runners-Up
                        </span>
                        {divCard.goldenGloveRunnersUp.map((ru) => {
                          const r = getHonorRank(ru);
                          const stat = formatCompactStat(ru.statDetail);
                          const label =
                            isGenericGoalkeeperLabel(ru.recipient) && ru.teamName
                              ? `${ru.teamName} (GK)`
                              : `${formatHonorRecipient(ru)}${ru.teamName ? ` (${ru.teamName})` : ''}`;
                          return (
                            <div
                              key={ru.id}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[10px] font-black text-[#93C5FD] tabular-nums shrink-0">
                                  {formatRankBadge(r, divCard.goldenGloveTiedRanks.has(r))}
                                </span>
                                <span className="font-bold text-white/90 truncate">
                                  {label}
                                </span>
                              </div>
                              {stat && (
                                <span className="text-[10px] font-bold text-[#94A3B8] tabular-nums shrink-0">
                                  {stat}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* CHAPTER 2: LEAGUE HEADLINES & SUPERLATIVES (High-level stories first) */}
      <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-2.5 bg-[#0F1E36] text-white flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider">
            League Superlatives &amp; Storylines
          </h2>
          <span className="text-[11px] font-bold text-[#94A3B8]">
            {scopeLabel}
            {!isAllTime ? ` · Div ${divFilter}` : divFilter !== 'all' ? ` · Div ${divFilter}` : ''}
          </span>
        </div>

        {/* Row 1: Classic Records */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border-b border-[#E2E8F0]">
          {analytics.longestWinStreak && (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
                <Flame className="w-3.5 h-3.5" />
                <span>Longest Win Streak</span>
              </div>
              <div className="text-lg font-black text-[#0A1526] tabular-nums">
                {analytics.longestWinStreak.bestWinStreak} Straight Wins
              </div>
              <div className="text-xs font-bold text-[#475569] truncate">
                {analytics.longestWinStreak.teamName}
              </div>
            </div>
          )}

          {analytics.singleTeamHigh && (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#1E40AF]">
                <Zap className="w-3.5 h-3.5" />
                <span>Single-Match Goal High</span>
              </div>
              <div className="text-lg font-black text-[#0A1526] tabular-nums">
                {analytics.singleTeamHigh.goals} Goals
              </div>
              <div className="text-xs font-bold text-[#475569] truncate">
                {analytics.singleTeamHigh.team} ({analytics.singleTeamHigh.score} vs{' '}
                {analytics.singleTeamHigh.opponent})
              </div>
            </div>
          )}

          {analytics.biggestMarginMatch && (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#E11D48]">
                <Target className="w-3.5 h-3.5" />
                <span>Biggest Margin</span>
              </div>
              <div className="text-lg font-black text-[#0A1526] tabular-nums">
                +{analytics.biggestMargin} Goals
              </div>
              <div className="text-xs font-bold text-[#475569] truncate">
                {analytics.biggestMarginMatch.homeTeam} {analytics.biggestMarginMatch.homeScore}-
                {analytics.biggestMarginMatch.awayScore} {analytics.biggestMarginMatch.awayTeam}
              </div>
            </div>
          )}

          {analytics.highestScoringGw && (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#B45309]">
                <Calendar className="w-3.5 h-3.5" />
                <span>Highest-Scoring Weekend</span>
              </div>
              <div className="text-lg font-black text-[#0A1526] tabular-nums">
                {analytics.highestScoringGw.goals} Goals
              </div>
              <div className="text-xs font-bold text-[#475569] truncate">
                {analytics.highestScoringGw.seasonName}, GW {analytics.highestScoringGw.gw} (
                {analytics.highestScoringGw.matches} gms)
              </div>
            </div>
          )}
        </div>

        {/* Row 2: Fun On-Court Stories */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] bg-[#F8FAFC]/60">
          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
              <Crosshair className="w-3.5 h-3.5" />
              <span>Clutch Kings (1-Goal Gms)</span>
            </div>
            {analytics.clutchKing ? (
              <>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {analytics.clutchKing.oneGoalWins}-{analytics.clutchKing.oneGoalLosses} (
                  {Math.round(
                    (analytics.clutchKing.oneGoalWins /
                      (analytics.clutchKing.oneGoalWins + analytics.clutchKing.oneGoalLosses)) *
                      100
                  )}
                  %)
                </div>
                <div className="text-xs font-bold text-[#475569] truncate">
                  {analytics.clutchKing.teamName}
                </div>
              </>
            ) : (
              <div className="text-xs text-[#64748B]">Not enough 1-goal games yet</div>
            )}
          </div>

          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#1E40AF]">
              <Flame className="w-3.5 h-3.5" />
              <span>Most Entertaining</span>
            </div>
            {analytics.mostEntertaining ? (
              <>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {analytics.mostEntertaining.totPg.toFixed(1)} Goals / Gm
                </div>
                <div className="text-xs font-bold text-[#475569] truncate">
                  {analytics.mostEntertaining.teamName} (combined GF+GA)
                </div>
              </>
            ) : (
              <div className="text-xs text-[#64748B]">-</div>
            )}
          </div>

          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
              <Shield className="w-3.5 h-3.5" />
              <span>Brick Wall Defense</span>
            </div>
            {analytics.brickWall ? (
              <>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {analytics.brickWall.gapg.toFixed(2)} GA / Gm
                </div>
                <div className="text-xs font-bold text-[#475569] truncate">
                  {analytics.brickWall.teamName} ({analytics.brickWall.ga} allowed in{' '}
                  {analytics.brickWall.gp} GP)
                </div>
              </>
            ) : (
              <div className="text-xs text-[#64748B]">-</div>
            )}
          </div>

          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#1E40AF]">
              <Award className="w-3.5 h-3.5" />
              <span>Shutout Leader</span>
            </div>
            {analytics.shutoutLeader && analytics.shutoutLeader.cleanSheets > 0 ? (
              <>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {analytics.shutoutLeader.cleanSheets}{' '}
                  {analytics.shutoutLeader.cleanSheets === 1 ? 'Clean Sheet' : 'Clean Sheets'}
                </div>
                <div className="text-xs font-bold text-[#475569] truncate">
                  {analytics.shutoutLeader.teamName}
                </div>
              </>
            ) : (
              <div className="text-xs text-[#64748B]">No clean sheets yet</div>
            )}
          </div>
        </div>

        {/* Row 3: Fixed 4-Column Storylines, Streaks, Playoffs & Rivalries (Heartbreak aligned under Clutch Kings) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border-t border-[#E2E8F0]">
          {/* Col 1: Heartbreak Award (directly under Clutch Kings) */}
          <div className="p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#E11D48]">
              <HeartCrack className="w-3.5 h-3.5" />
              <span>Heartbreak Award</span>
            </div>
            {analytics.heartbreakLeader ? (
              <>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {analytics.heartbreakLeader.oneGoalLosses}{' '}
                  {analytics.heartbreakLeader.oneGoalLosses === 1
                    ? 'One-Goal Loss'
                    : 'One-Goal Losses'}
                </div>
                <div className="text-xs font-bold text-[#475569] truncate">
                  {analytics.heartbreakLeader.teamName} ({analytics.heartbreakLeader.oneGoalWins}-
                  {analytics.heartbreakLeader.oneGoalLosses} in 1-goal gms)
                </div>
              </>
            ) : (
              <div className="text-xs text-[#64748B]">No 1-goal losses recorded</div>
            )}
          </div>

          {/* Col 2: Active Hot Streak (Current Season) or Top Attack (Past / All-Time) */}
          {isCurrentSeason ? (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
                <Activity className="w-3.5 h-3.5" />
                <span>Active Hot Streak</span>
              </div>
              {analytics.activeHotStreak ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.activeHotStreak.curWinStreak ===
                    analytics.activeHotStreak.curUnbeatenStreak
                      ? `${analytics.activeHotStreak.curWinStreak} Straight Wins`
                      : `${analytics.activeHotStreak.curUnbeatenStreak} Unbeaten (${analytics.activeHotStreak.curUnbeatenWins}W-${analytics.activeHotStreak.curUnbeatenDraws}D)`}
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.activeHotStreak.teamName}
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">No active 2+ match streak</div>
              )}
            </div>
          ) : (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
                <Zap className="w-3.5 h-3.5" />
                <span>Top Attack (GF/G)</span>
              </div>
              {analytics.topAttack ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.topAttack.gpg.toFixed(2)} GF / Gm
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.topAttack.teamName} ({analytics.topAttack.gf} goals in{' '}
                    {analytics.topAttack.gp} GP)
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">-</div>
              )}
            </div>
          )}

          {/* Col 3: Playoff Pedigree (All-Time or when playoffs exist) or Best Goal Diff */}
          {isAllTime || analytics.playoffPedigree ? (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#B45309]">
                <Trophy className="w-3.5 h-3.5" />
                <span>Playoff Pedigree</span>
              </div>
              {analytics.playoffPedigree ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.playoffPedigree.wins}-{analytics.playoffPedigree.losses} (
                    {Math.round(
                      (analytics.playoffPedigree.wins /
                        Math.max(1, analytics.playoffPedigree.gp)) *
                        100
                    )}
                    %)
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.playoffPedigree.teamName}
                    {analytics.playoffPedigree.titles > 0
                      ? ` · ${analytics.playoffPedigree.titles} ${analytics.playoffPedigree.titles === 1 ? 'Title' : 'Titles'}`
                      : ''}
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">No playoff matches recorded</div>
              )}
            </div>
          ) : (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#B45309]">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Best Goal Diff</span>
              </div>
              {analytics.bestGoalDiff ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.bestGoalDiff.gd > 0
                      ? `+${analytics.bestGoalDiff.gd}`
                      : analytics.bestGoalDiff.gd}{' '}
                    GD
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.bestGoalDiff.teamName} ({analytics.bestGoalDiff.gf} GF /{' '}
                    {analytics.bestGoalDiff.ga} GA)
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">-</div>
              )}
            </div>
          )}

          {/* Col 4: Biggest Rivalry (All-Time or repeat matchups) or Highest Win % */}
          {isAllTime || analytics.biggestRivalry ? (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#1E40AF]">
                <Swords className="w-3.5 h-3.5" />
                <span>Biggest Rivalry</span>
              </div>
              {analytics.biggestRivalry ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.biggestRivalry.meetings} Meetings (
                    {analytics.biggestRivalry.totalGoals}G)
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.biggestRivalry.teamAName} {analytics.biggestRivalry.aWins}-
                    {analytics.biggestRivalry.draws}-{analytics.biggestRivalry.bWins}{' '}
                    {analytics.biggestRivalry.teamBName}
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">No repeat matchups yet</div>
              )}
            </div>
          ) : (
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#1E40AF]">
                <Award className="w-3.5 h-3.5" />
                <span>Highest Win %</span>
              </div>
              {analytics.highestWinPct ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.highestWinPct.winPct.toFixed(0)}% Win Rate
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.highestWinPct.teamName} ({analytics.highestWinPct.wins}-
                    {analytics.highestWinPct.draws}-{analytics.highestWinPct.losses})
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">-</div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* CHAPTER 3: MASTER SORTABLE CLUB LEADERBOARD (All clubs for current season; 10/page paginated for All-Time) */}
      <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3 bg-[#F4F7FB] border-b border-[#D5DFEC] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm sm:text-base font-black tracking-tight text-[#0A1526]">
              Club Statistical Leaderboard
            </h2>
            <p className="text-[11px] text-[#64748B]">
              Click any column header to sort ({sortedClubs.length} clubs
              {isPaginated ? `, showing ${rankOffset + 1}-${rankOffset + visibleClubs.length}` : ''}).
              Click any club to open its full profile.
            </p>
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={tableQuery}
              onChange={(e) => setTableQuery(e.target.value)}
              placeholder="Filter club..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0A1526] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#059669]"
            />
            {tableQuery && (
              <button
                type="button"
                onClick={() => setTableQuery('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0A1526] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto clean-scroll">
          <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead>
              <tr className="bg-[#0F1E36] text-[#CBD5E1] text-[10px] font-extrabold uppercase tracking-wider select-none whitespace-nowrap">
                <th className="py-2.5 pl-4 pr-2 w-10 text-center">#</th>
                <th
                  onClick={() => handleSort('teamName')}
                  className="py-2.5 px-2 min-w-[155px] cursor-pointer hover:text-white sticky left-0 z-20 bg-[#0F1E36] border-r border-[#1E3252] shadow-[2px_0_6px_-2px_rgba(0,0,0,0.3)]"
                >
                  Club {renderSortIcon('teamName')}
                </th>
                <th
                  onClick={() => handleSort('gp')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white"
                >
                  GP {renderSortIcon('gp')}
                </th>
                <th className="py-2.5 px-2 text-center hidden sm:table-cell">W-D-L</th>
                <th
                  onClick={() => handleSort('winPct')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white"
                >
                  Win% {renderSortIcon('winPct')}
                </th>
                <th
                  onClick={() => handleSort('gf')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white hidden xl:table-cell"
                  title="Total Goals Scored"
                >
                  GF {renderSortIcon('gf')}
                </th>
                <th
                  onClick={() => handleSort('gpg')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white"
                  title="Goals For Per Game"
                >
                  GF/G {renderSortIcon('gpg')}
                </th>
                <th
                  onClick={() => handleSort('ga')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white hidden xl:table-cell"
                  title="Total Goals Conceded"
                >
                  GA {renderSortIcon('ga')}
                </th>
                <th
                  onClick={() => handleSort('gapg')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white"
                  title="Goals Against Per Game"
                >
                  GA/G {renderSortIcon('gapg')}
                </th>
                <th
                  onClick={() => handleSort('totPg')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white hidden lg:table-cell"
                  title="Entertainment Index: Average combined goals per match"
                >
                  Tot/G {renderSortIcon('totPg')}
                </th>
                <th
                  onClick={() => handleSort('gd')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white"
                >
                  GD {renderSortIcon('gd')}
                </th>
                <th
                  onClick={() => handleSort('cleanSheets')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white hidden md:table-cell"
                  title="Clean Sheets"
                >
                  CS {renderSortIcon('cleanSheets')}
                </th>
                <th
                  onClick={() => handleSort('bestWinStreak')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white hidden xl:table-cell"
                  title="Longest Win Streak"
                >
                  Strk {renderSortIcon('bestWinStreak')}
                </th>
                <th
                  onClick={() => handleSort('elo')}
                  className="py-2.5 px-2 text-right cursor-pointer hover:text-white bg-[#162947]"
                  title="Rolling Elo Rating (Matchmaking and analytics only)"
                >
                  Elo {renderSortIcon('elo')}
                </th>
                {isAllTime && (
                  <th
                    onClick={() => handleSort('peakElo')}
                    className="py-2.5 pl-2 pr-4 text-right cursor-pointer hover:text-white bg-[#162947] hidden sm:table-cell"
                    title="Highest All-Time Elo Rating Reached"
                  >
                    Peak {renderSortIcon('peakElo')}
                  </th>
                )}
                {!isAllTime && (
                  <th
                    onClick={() => handleSort('eloDelta')}
                    className="py-2.5 px-2 text-right cursor-pointer hover:text-white bg-[#162947] hidden sm:table-cell"
                  >
                    Delta {renderSortIcon('eloDelta')}
                  </th>
                )}
                {!isAllTime && (
                  <th
                    onClick={() => handleSort('avgOppElo')}
                    className="py-2.5 pl-2 pr-4 text-right cursor-pointer hover:text-white bg-[#162947] hidden md:table-cell"
                    title="Strength of Schedule: Average Pre-Match Opponent Elo"
                  >
                    Opp Elo {renderSortIcon('avgOppElo')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {visibleClubs.map((c, idx) => (
                <tr
                  key={c.key}
                  className={`transition-colors hover:bg-[#F0FDF9] ${
                    idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'
                  }`}
                >
                  <td className="py-2 pl-4 pr-2 text-center font-bold text-[#64748B] tabular-nums">
                    {rankOffset + idx + 1}
                  </td>
                  <td
                    className={`py-2 px-2 sticky left-0 z-10 border-r border-[#E2E8F0] shadow-[2px_0_6px_-2px_rgba(10,21,38,0.08)] ${
                      idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#CBD5E1]"
                        style={{ backgroundColor: c.color }}
                      />
                      <button
                        type="button"
                        disabled={!c.teamId}
                        onClick={() => c.teamId && navigateTo(teamHash(c.teamId))}
                        className={`font-extrabold text-[#0A1526] truncate text-left ${
                          c.teamId ? 'hover:text-[#059669] cursor-pointer' : ''
                        }`}
                      >
                        {c.teamName}
                      </button>
                      {divFilter === 'all' && (
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded shrink-0 ${
                            c.divisionTag === 'A'
                              ? 'bg-[#ECFDF5] text-[#065F46]'
                              : c.divisionTag === 'B'
                                ? 'bg-[#EFF6FF] text-[#1E40AF]'
                                : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {c.divisionTag === 'Both' ? 'A/B' : `Div ${c.divisionTag}`}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-[#475569] tabular-nums">
                    {c.gp}
                  </td>
                  <td className="py-2 px-2 text-center font-semibold text-[#475569] tabular-nums hidden sm:table-cell whitespace-nowrap">
                    {c.wins}-{c.draws}-{c.losses}
                  </td>
                  <td className="py-2 px-2 text-right font-extrabold text-[#0A1526] tabular-nums">
                    {c.winPct.toFixed(0)}%
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-[#475569] tabular-nums hidden xl:table-cell">
                    {c.gf}
                  </td>
                  <td className="py-2 px-2 text-right font-bold text-[#059669] tabular-nums">
                    {c.gpg.toFixed(2)}
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-[#475569] tabular-nums hidden xl:table-cell">
                    {c.ga}
                  </td>
                  <td className="py-2 px-2 text-right font-bold text-[#475569] tabular-nums">
                    {c.gapg.toFixed(2)}
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-[#1E40AF] tabular-nums hidden lg:table-cell">
                    {c.totPg.toFixed(1)}
                  </td>
                  <td
                    className={`py-2 px-2 text-right font-extrabold tabular-nums ${
                      c.gd > 0
                        ? 'text-[#059669]'
                        : c.gd < 0
                          ? 'text-[#E11D48]'
                          : 'text-[#64748B]'
                    }`}
                  >
                    {c.gd > 0 ? `+${c.gd}` : c.gd}
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-[#475569] tabular-nums hidden md:table-cell">
                    {c.cleanSheets}
                  </td>
                  <td className="py-2 px-2 text-right font-semibold text-[#475569] tabular-nums hidden xl:table-cell">
                    {c.bestWinStreak}W
                  </td>
                  <td className="py-2 px-2 text-right font-black text-[#0A1526] tabular-nums bg-[#F4F7FB]/80">
                    {c.elo}
                  </td>
                  {isAllTime && (
                    <td className="py-2 pl-2 pr-4 text-right font-bold text-[#059669] tabular-nums bg-[#F4F7FB]/80 hidden sm:table-cell">
                      {c.peakElo}
                    </td>
                  )}
                  {!isAllTime && (
                    <td className="py-2 px-2 text-right font-extrabold tabular-nums bg-[#F4F7FB]/80 hidden sm:table-cell">
                      <span
                        className={
                          c.eloDelta > 0
                            ? 'text-[#059669]'
                            : c.eloDelta < 0
                              ? 'text-[#E11D48]'
                              : 'text-[#64748B]'
                        }
                      >
                        {c.eloDelta > 0 ? `+${c.eloDelta}` : c.eloDelta}
                      </span>
                    </td>
                  )}
                  {!isAllTime && (
                    <td className="py-2 pl-2 pr-4 text-right font-semibold text-[#475569] tabular-nums bg-[#F4F7FB]/80 hidden md:table-cell">
                      {c.avgOppElo ?? '-'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* All-Time Pagination Footer (10 per page) */}
        {isPaginated && (
          <div className="px-4 py-3 bg-[#F4F7FB] border-t border-[#D5DFEC] flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={safeTablePage <= 1}
              onClick={() => setTablePage((p) => Math.max(1, p - 1))}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors ${
                safeTablePage <= 1
                  ? 'bg-white/60 border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                  : 'bg-white border-[#CBD5E1] text-[#0A1526] hover:border-[#059669] cursor-pointer'
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <span className="text-xs font-extrabold text-[#475569] tabular-nums">
              Page {safeTablePage} of {totalTablePages} ({sortedClubs.length} all-time clubs)
            </span>

            <button
              type="button"
              disabled={safeTablePage >= totalTablePages}
              onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-colors ${
                safeTablePage >= totalTablePages
                  ? 'bg-white/60 border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                  : 'bg-white border-[#CBD5E1] text-[#0A1526] hover:border-[#059669] cursor-pointer'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* CHAPTER 4: VISUAL STYLE & PARITY DEEP DIVE */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {scatterGeom && (
          <div className="lg:col-span-7 bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm flex flex-col">
            <div className="px-4 py-3 bg-[#0F1E36] text-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider">
                  Attack vs. Defense Efficiency Quadrant
                </h2>
                <p className="text-[11px] text-[#94A3B8]">
                  Click any dot to open club profile
                </p>
              </div>
              {hoveredClub ? (
                <span className="text-xs font-extrabold text-[#34D399] tabular-nums">
                  {hoveredClub.teamName}: {hoveredClub.gpg.toFixed(2)} GF/G ·{' '}
                  {hoveredClub.gapg.toFixed(2)} GA/G ({hoveredClub.wins}-{hoveredClub.draws}-
                  {hoveredClub.losses})
                </span>
              ) : (
                <span className="text-[11px] text-[#94A3B8] tabular-nums">
                  Avg: {scatterGeom.avgGpg.toFixed(2)} GF/G · {scatterGeom.avgGapg.toFixed(2)} GA/G
                </span>
              )}
            </div>

            <div className="p-3 sm:p-4 flex-1 flex items-center">
              <svg
                viewBox={`0 0 ${scatterGeom.W} ${scatterGeom.H}`}
                className="w-full h-auto"
              >
                <rect
                  x={scatterGeom.pL}
                  y={scatterGeom.pT}
                  width={scatterGeom.pW}
                  height={scatterGeom.pH}
                  fill="#F8FAFC"
                  rx="6"
                />

                <text x={scatterGeom.pL + 8} y={scatterGeom.pT + 14} fontSize="9.5" fontWeight="800" fill="#64748B">
                  LOCKDOWN
                </text>
                <text x={scatterGeom.W - scatterGeom.pR - 8} y={scatterGeom.pT + 14} textAnchor="end" fontSize="9.5" fontWeight="800" fill="#059669">
                  DOMINANT
                </text>
                <text x={scatterGeom.pL + 8} y={scatterGeom.pT + scatterGeom.pH - 8} fontSize="9.5" fontWeight="800" fill="#94A3B8">
                  REBUILDING
                </text>
                <text x={scatterGeom.W - scatterGeom.pR - 8} y={scatterGeom.pT + scatterGeom.pH - 8} textAnchor="end" fontSize="9.5" fontWeight="800" fill="#1E40AF">
                  HIGH-FLYING
                </text>

                <line
                  x1={scatterGeom.sx(scatterGeom.avgGpg)}
                  y1={scatterGeom.pT}
                  x2={scatterGeom.sx(scatterGeom.avgGpg)}
                  y2={scatterGeom.pT + scatterGeom.pH}
                  stroke="#94A3B8"
                  strokeDasharray="4,4"
                  strokeWidth="1.2"
                />
                <line
                  x1={scatterGeom.pL}
                  y1={scatterGeom.sy(scatterGeom.avgGapg)}
                  x2={scatterGeom.W - scatterGeom.pR}
                  y2={scatterGeom.sy(scatterGeom.avgGapg)}
                  stroke="#94A3B8"
                  strokeDasharray="4,4"
                  strokeWidth="1.2"
                />

                <text
                  x={scatterGeom.pL + scatterGeom.pW / 2}
                  y={scatterGeom.H - 7}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#475569"
                >
                  Goals Scored / Match (Higher Attack →)
                </text>
                <text
                  x="14"
                  y={scatterGeom.pT + scatterGeom.pH / 2}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#475569"
                  transform={`rotate(-90 14 ${scatterGeom.pT + scatterGeom.pH / 2})`}
                >
                  Goals Allowed / Match (Better Up)
                </text>

                {scatterGeom.pts.map((c) => {
                  const cx = scatterGeom.sx(c.gpg);
                  const cy = scatterGeom.sy(c.gapg);
                  const isHovered = hoveredDot === c.key;
                  return (
                    <g
                      key={c.key}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredDot(c.key)}
                      onMouseLeave={() => setHoveredDot(null)}
                      onClick={() => c.teamId && navigateTo(teamHash(c.teamId))}
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHovered ? 8 : 5.5}
                        fill={c.color}
                        fillOpacity={isHovered ? 1 : 0.9}
                        stroke="#0A1526"
                        strokeOpacity={isHovered ? 0.85 : 0.45}
                        strokeWidth="1.5"
                      />
                      {(isHovered || scatterGeom.pts.length <= 20) && (
                        <text
                          x={cx + 8}
                          y={cy + 3.5}
                          fontSize="9.5"
                          fontWeight={isHovered ? '800' : '600'}
                          fill={isHovered ? '#0A1526' : '#475569'}
                        >
                          {c.teamName.length > 13 ? `${c.teamName.slice(0, 12)}...` : c.teamName}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        <div className="lg:col-span-5 bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm flex flex-col justify-between">
          <div className="px-4 py-3 bg-[#0F1E36] text-white flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider">
              League Parity &amp; Score Splits
            </h2>
            <span className="text-[11px] font-bold text-[#94A3B8] tabular-nums">
              {tenPlusPct}% are 10+ goal games
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-5 flex-1 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-[#0A1526]">Margin of Victory</span>
                <span className="font-bold text-[#059669] tabular-nums">
                  {closePct}% close · {blowoutPct}% blowouts
                </span>
              </div>

              <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#F1F5F9]">
                {analytics.marginBuckets.map((b) => {
                  const pct = analytics.matchCount > 0 ? (b.count / analytics.matchCount) * 100 : 0;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={b.label}
                      style={{ width: `${pct}%`, backgroundColor: b.color }}
                      title={`${b.label}: ${b.count} matches (${Math.round(pct)}%)`}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-xs tabular-nums">
                {analytics.marginBuckets.map((b) => {
                  const pct =
                    analytics.matchCount > 0 ? Math.round((b.count / analytics.matchCount) * 100) : 0;
                  return (
                    <div
                      key={b.label}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <span className="flex items-center gap-1.5 font-bold text-[#334155]">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: b.color }}
                        />
                        <span>{b.label}</span>
                      </span>
                      <span className="font-black text-[#0A1526]">
                        {pct}% <span className="font-semibold text-[#64748B]">({b.count})</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-[#0A1526]">Match Scoring Tiers</span>
                <span className="text-[11px] font-bold text-[#64748B] tabular-nums">
                  Avg {analytics.goalsPerMatch.toFixed(2)} goals / match
                </span>
              </div>

              <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#F1F5F9]">
                <div
                  style={{ width: `${lowScoringPct}%` }}
                  className="bg-[#64748B]"
                  title={`0-4 goals: ${analytics.lowScoringGames} matches (${lowScoringPct}%)`}
                />
                <div
                  style={{ width: `${midScoringPct}%` }}
                  className="bg-[#2563EB]"
                  title={`5-9 goals: ${analytics.midScoringGames} matches (${midScoringPct}%)`}
                />
                <div
                  style={{ width: `${highScoringPct}%` }}
                  className="bg-[#059669]"
                  title={`10+ goals: ${analytics.tenPlusGoalGames} matches (${highScoringPct}%)`}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold tabular-nums">
                <span className="text-[#475569]">
                  0-4G {lowScoringPct}% <span className="font-semibold text-[#64748B]">({analytics.lowScoringGames})</span>
                </span>
                <span className="text-[#2563EB]">
                  5-9G {midScoringPct}% <span className="font-semibold text-[#64748B]">({analytics.midScoringGames})</span>
                </span>
                <span className="text-[#059669]">
                  10+G {highScoringPct}% <span className="font-semibold text-[#64748B]">({analytics.tenPlusGoalGames})</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SEASON-BY-SEASON LEAGUE TREND CHART (All-Time view only) */}
      {isAllTime && trendGeom && (
        <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 py-3 bg-[#0F1E36] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-black uppercase tracking-wider">
                Season-by-Season League Trends ({divFilter === 'all' ? 'All Divisions' : `Division ${divFilter}`})
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Scoring pace (Goals / Match) vs. parity (5+ Goal Blowout %) across recorded seasons
              </p>
            </div>
            {hoveredTrend ? (
              <span className="text-xs font-extrabold text-[#34D399] tabular-nums">
                {hoveredTrend.seasonName}: {hoveredTrend.goalsPerMatch.toFixed(2)} G/Gm ·{' '}
                {Math.round(hoveredTrend.blowoutPct)}% Blowouts ·{' '}
                {Math.round(hoveredTrend.closePct)}% Close ({hoveredTrend.matches} gms)
              </span>
            ) : (
              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#34D399]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                  Goals / Match
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#FDA4AF]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E11D48]" />
                  5+ Blowout %
                </span>
              </div>
            )}
          </div>

          <div className="p-4 overflow-x-auto clean-scroll">
            <svg
              viewBox={`0 0 ${trendGeom.W} ${trendGeom.H}`}
              className="w-full min-w-[540px] h-auto"
            >
              {/* Horizontal gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = trendGeom.pT + trendGeom.pH * (1 - frac);
                const gVal = trendGeom.minG + frac * (trendGeom.maxG - trendGeom.minG);
                const bVal = frac * trendGeom.maxB;
                return (
                  <g key={frac}>
                    <line
                      x1={trendGeom.pL}
                      y1={y}
                      x2={trendGeom.W - trendGeom.pR}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                      strokeDasharray={frac === 0 ? undefined : '3,3'}
                    />
                    <text
                      x={trendGeom.pL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#059669"
                    >
                      {gVal.toFixed(1)}
                    </text>
                    <text
                      x={trendGeom.W - trendGeom.pR + 8}
                      y={y + 3.5}
                      textAnchor="start"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#E11D48"
                    >
                      {Math.round(bVal)}%
                    </text>
                  </g>
                );
              })}

              {/* Goals/Match line */}
              <path
                d={trendGeom.goalsPath}
                fill="none"
                stroke="#059669"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Blowout % line */}
              <path
                d={trendGeom.blowoutPath}
                fill="none"
                stroke="#E11D48"
                strokeWidth="2"
                strokeDasharray="5,4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Season nodes & labels */}
              {trendGeom.pts.map((pt, idx) => {
                const cx = trendGeom.sx(idx);
                const cyG = trendGeom.syGoals(pt.goalsPerMatch);
                const cyB = trendGeom.syBlowout(pt.blowoutPct);
                const isHov = hoveredTrendSeason === pt.seasonId;
                const isCur = currentSeason?.id === pt.seasonId;
                const shortLabel = pt.seasonName
                  .replace(/^20(\d{2})\s+/, "'$1 ")
                  .replace(/Winter/i, 'Win')
                  .replace(/Spring/i, 'Spr')
                  .replace(/Summer/i, 'Sum')
                  .replace(/Autumn/i, 'Fall');
                return (
                  <g
                    key={pt.seasonId}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredTrendSeason(pt.seasonId)}
                    onMouseLeave={() => setHoveredTrendSeason(null)}
                  >
                    {isHov && (
                      <line
                        x1={cx}
                        y1={trendGeom.pT}
                        x2={cx}
                        y2={trendGeom.pT + trendGeom.pH}
                        stroke="#94A3B8"
                        strokeWidth="1"
                        strokeDasharray="2,2"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cyG}
                      r={isHov ? 6 : isCur ? 5 : 4}
                      fill="#059669"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={cx}
                      cy={cyB}
                      r={isHov ? 5.5 : isCur ? 4.5 : 3.5}
                      fill="#E11D48"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                    <text
                      x={cx}
                      y={trendGeom.H - 12}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={isHov || isCur ? '800' : '600'}
                      fill={isHov || isCur ? '#0A1526' : '#64748B'}
                    >
                      {shortLabel}
                    </text>
                    {/* Invisible vertical hover target for easy mouseover */}
                    <rect
                      x={cx - 22}
                      y={trendGeom.pT}
                      width={44}
                      height={trendGeom.pH + 24}
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      )}

      {/* CHAPTER 5: MATCH DRAMATICS & ELO UPSETS */}
      <section className="space-y-4">
        <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-[#0F1E36] text-white flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider">
              Elo Insights, Schedule Strength &amp; Match Ledgers
            </h2>
            <span className="text-[11px] text-[#94A3B8]">
              Elo is for matchmaking and analytics only. Playoffs use official match results.
            </span>
          </div>

          {/* Row 1: Fixed 4-Column Elo Core Insights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#B45309]">
                <Swords className="w-3.5 h-3.5" />
                <span>Giant Killer (Most Upsets)</span>
              </div>
              {analytics.giantKiller ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.giantKiller.count}{' '}
                    {analytics.giantKiller.count === 1 ? 'Upset' : 'Upsets'}
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.giantKiller.name} (up to -{analytics.giantKiller.maxGap} Elo)
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">No Elo upsets yet</div>
              )}
            </div>

            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>
                  {!isAllTime ? 'Biggest Elo Climber' : 'Highest All-Time Peak Elo'}
                </span>
              </div>
              {analytics.biggestClimber ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {!isAllTime
                      ? `${analytics.biggestClimber.eloDelta >= 0 ? '+' : ''}${analytics.biggestClimber.eloDelta} Elo`
                      : `${analytics.biggestClimber.peakElo} Peak`}
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.biggestClimber.teamName}{' '}
                    {isAllTime && analytics.biggestClimber.peakSeason
                      ? `(${analytics.biggestClimber.peakSeason})`
                      : `(${isCurrentSeason ? 'Now' : 'End'} ${analytics.biggestClimber.elo})`}
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">-</div>
              )}
            </div>

            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#1E40AF]">
                <Gauge className="w-3.5 h-3.5" />
                <span>{isAllTime ? 'Career Toughest Schedule' : 'Toughest Schedule'}</span>
              </div>
              {analytics.toughestSchedule ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    {analytics.toughestSchedule.avgOppElo} Opp Elo
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    <button
                      type="button"
                      disabled={!analytics.toughestSchedule.teamId}
                      onClick={() =>
                        analytics.toughestSchedule?.teamId &&
                        navigateTo(teamHash(analytics.toughestSchedule.teamId))
                      }
                      className="hover:text-[#059669] cursor-pointer text-left"
                    >
                      {analytics.toughestSchedule.teamName}
                    </button>{' '}
                    ({analytics.toughestSchedule.record})
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">Not enough matches yet</div>
              )}
            </div>

            <div className="p-4 space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#E11D48]">
                <Zap className="w-3.5 h-3.5" />
                <span>Biggest Single Upset</span>
              </div>
              {analytics.biggestUpset ? (
                <>
                  <div className="text-lg font-black text-[#0A1526] tabular-nums">
                    -{analytics.biggestUpset.eloGap} Elo Gap
                  </div>
                  <div className="text-xs font-bold text-[#475569] truncate">
                    {analytics.biggestUpset.winnerName} {analytics.biggestUpset.score} vs{' '}
                    {analytics.biggestUpset.loserName}
                  </div>
                </>
              ) : (
                <div className="text-xs text-[#64748B]">No Elo upsets yet</div>
              )}
            </div>
          </div>

          {/* Row 2 (Single-Season Only): 2-Column Aligned Table vs. Elo Spotlight */}
          {!isAllTime && (
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] border-t border-[#E2E8F0] bg-[#F8FAFC]/60">
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>Overperforming Table</span>
                  </div>
                  {analytics.overperformer ? (
                    <div className="text-sm font-black text-[#0A1526] truncate">
                      <button
                        type="button"
                        disabled={!analytics.overperformer.teamId}
                        onClick={() =>
                          analytics.overperformer?.teamId &&
                          navigateTo(teamHash(analytics.overperformer.teamId))
                        }
                        className="hover:text-[#059669] cursor-pointer text-left"
                      >
                        {analytics.overperformer.teamName}
                      </button>{' '}
                      <span className="font-semibold text-[#64748B]">
                        (#{analytics.overperformer.standingsRank} Table vs #
                        {analytics.overperformer.eloRank} Elo)
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs text-[#64748B]">Standings aligned with Elo</div>
                  )}
                </div>
                {analytics.overperformer && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#D1FAE5] text-[#065F46] font-black text-xs tabular-nums shrink-0">
                    +{Math.abs(analytics.overperformer.rankDiff)} Spots
                  </span>
                )}
              </div>

              <div className="p-4 flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#B45309]">
                    <Shield className="w-3.5 h-3.5" />
                    <span>Underrated Contender</span>
                  </div>
                  {analytics.underratedClub ? (
                    <div className="text-sm font-black text-[#0A1526] truncate">
                      <button
                        type="button"
                        disabled={!analytics.underratedClub.teamId}
                        onClick={() =>
                          analytics.underratedClub?.teamId &&
                          navigateTo(teamHash(analytics.underratedClub.teamId))
                        }
                        className="hover:text-[#059669] cursor-pointer text-left"
                      >
                        {analytics.underratedClub.teamName}
                      </button>{' '}
                      <span className="font-semibold text-[#64748B]">
                        (#{analytics.underratedClub.standingsRank} Table vs #
                        {analytics.underratedClub.eloRank} Elo)
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs text-[#64748B]">Standings aligned with Elo</div>
                  )}
                </div>
                {analytics.underratedClub && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-[#B45309] font-black text-xs tabular-nums shrink-0">
                    {analytics.underratedClub.currentElo} Elo
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-[#0F1E36] text-white flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-[#34D399]" />
                <span>Highest-Scoring Matches</span>
              </h3>
              <span className="text-[10px] font-bold text-[#94A3B8]">
                Top {analytics.highScoring.length}
              </span>
            </div>
            <div className="overflow-x-auto clean-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <tbody className="divide-y divide-[#F1F5F9]">
                  {analytics.highScoring.map((m, idx) => (
                    <tr key={m.id} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                      <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                        <span className="block font-bold text-[#475569]">
                          {isAllTime
                            ? seasonNameMap.get(m.seasonId) || m.seasonId
                            : m.stage === 'playoff'
                              ? m.round || 'Playoff'
                              : `GW ${m.gameweek}`}
                        </span>
                        <span className="block text-[10px] text-[#64748B] tabular-nums">
                          {formatShortDate(m.date)}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-[#0A1526]">
                        {m.homeTeam}
                      </td>
                      <td className="py-2.5 px-1.5 text-center">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-[#0A1526] text-white font-black tabular-nums min-w-[54px]">
                          {m.homeScore}-{m.awayScore}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-left font-extrabold text-[#0A1526]">
                        {m.awayTeam}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right font-black text-[#1E40AF] tabular-nums whitespace-nowrap">
                        {m.homeScore! + m.awayScore!}G
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-[#0F1E36] text-white flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>Biggest Elo Upsets</span>
              </h3>
              <span className="text-[10px] font-bold text-[#94A3B8]">Pre-match win odds</span>
            </div>
            {analytics.scopedUpsets.length === 0 ? (
              <div className="p-6 text-xs text-[#64748B] text-center">
                No major Elo upsets recorded in this filter.
              </div>
            ) : (
              <div className="overflow-x-auto clean-scroll">
                <table className="w-full text-left border-collapse text-xs">
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {analytics.scopedUpsets.map((u, idx) => (
                      <tr key={u.matchId} className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}>
                        <td className="py-2.5 pl-4 pr-2 whitespace-nowrap">
                          <span className="block font-bold text-[#475569]">
                            {isAllTime ? `${u.seasonName} · ` : ''}GW {u.gameweek}
                          </span>
                          <span className="block text-[10px] text-[#64748B]">{u.divisionName}</span>
                        </td>
                        <td className="py-2.5 px-2">
                          <div>
                            <button
                              type="button"
                              disabled={!u.winnerId}
                              onClick={() => u.winnerId && navigateTo(teamHash(u.winnerId))}
                              className="font-black text-[#0A1526] hover:text-[#059669] cursor-pointer"
                            >
                              {u.winnerName}
                            </button>{' '}
                            <span className="text-[#64748B]">def.</span>{' '}
                            <button
                              type="button"
                              disabled={!u.loserId}
                              onClick={() => u.loserId && navigateTo(teamHash(u.loserId))}
                              className="font-bold text-[#475569] hover:text-[#0A1526] cursor-pointer"
                            >
                              {u.loserName}
                            </button>
                          </div>
                          <div className="text-[10px] text-[#64748B] tabular-nums">
                            Elo {u.winnerEloBefore} beat {u.loserEloBefore} (-{u.eloGap})
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-[#0A1526] text-white font-black tabular-nums">
                            {u.score}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right font-black text-[#B45309] tabular-nums whitespace-nowrap">
                          {u.winProbPct}% odds
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ACTIVE SEASON FOOTER LINK TO ALL-TIME HALL OF FAME */}
      {!isAllTime && analytics.selectedSeasonHonors.length === 0 && (
        <section className="bg-[#0A1526] text-white border border-[#1E3252] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/20 border border-[#F59E0B]/40 text-[#FCD34D] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                Season Winners &amp; League Honors
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {scopeLabel} awards are still to be decided. Switch to All-Time to browse past champions, Golden Boots, and Golden Gloves.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleJumpToHallOfFame}
            className="px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-extrabold transition-colors cursor-pointer shrink-0"
          >
            View All-Time Hall of Fame
          </button>
        </section>
      )}

      {/* CHAPTER 6: LEAGUE HALL OF FAME (ALL-TIME SEASON WINNERS ARCHIVE) */}
      {isAllTime && analytics.honorsBySeason.length > 0 && (
        <section ref={honorsSectionRef} className="space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D97706]" />
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-[#0A1526]">
                  Season Winners &amp; League Honors
                </h2>
                <p className="text-xs text-[#64748B]">
                  {divFilter === 'all'
                    ? 'Most recent first. Scroll right to browse league history.'
                    : `Division ${divFilter} winners, most recent first. Scroll right to browse history.`}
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
            {analytics.honorsBySeason.map((group) => (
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
                    const totalRunnersUp =
                      divCard.goldenBootRunnersUp.length + divCard.goldenGloveRunnersUp.length;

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

                        <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B]/20 to-[#D97706]/10 border border-[#F59E0B]/40">
                          <div className="w-8 h-8 rounded-lg bg-[#F59E0B] text-[#0A1526] flex items-center justify-center shrink-0">
                            <Trophy className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="block text-[10px] font-black uppercase tracking-wider text-[#FCD34D]">
                              Champion
                            </span>
                            <span className="block text-sm font-black text-white truncate">
                              {divCard.champion
                                ? divCard.champion.recipient
                                : group.isActive
                                  ? 'TBD (Playoffs)'
                                  : 'Not recorded'}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl bg-[#0A1526]/80 border border-[#10B981]/30">
                            <div className="flex items-center gap-1 text-[10px] font-black uppercase text-[#34D399]">
                              <Award className="w-3 h-3" />
                              <span>Golden Boot</span>
                            </div>
                            <div className="text-xs font-extrabold text-white truncate mt-0.5">
                              {divCard.goldenBoot ? formatHonorRecipient(divCard.goldenBoot) : '-'}
                            </div>
                            {divCard.goldenBoot?.teamName && (
                              <div className="text-[10px] font-semibold text-[#94A3B8] truncate">
                                {divCard.goldenBoot.teamName}
                              </div>
                            )}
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
                              {divCard.goldenGlove ? formatHonorRecipient(divCard.goldenGlove) : '-'}
                            </div>
                            {divCard.goldenGlove?.teamName && (
                              <div className="text-[10px] font-semibold text-[#94A3B8] truncate">
                                {divCard.goldenGlove.teamName}
                              </div>
                            )}
                            {gloveStat && (
                              <div className="text-[10px] font-bold text-[#93C5FD] tabular-nums">
                                {gloveStat}
                              </div>
                            )}
                          </div>
                        </div>

                        {totalRunnersUp > 0 && (
                          <details className="rounded-lg bg-[#0A1526]/70 border border-white/10 px-2.5 py-2 text-xs group">
                            <summary className="cursor-pointer select-none list-none flex items-center justify-between text-[11px] font-extrabold text-[#CBD5E1] hover:text-white">
                              <span>
                                Runners-Up &amp; Honorable Mention ({totalRunnersUp})
                              </span>
                              <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] transition-transform group-open:rotate-90" />
                            </summary>

                            <div className="mt-2 pt-2 border-t border-white/10 space-y-2">
                              {divCard.goldenBootRunnersUp.length > 0 && (
                                <div className="space-y-1">
                                  <span className="block text-[9px] font-black uppercase tracking-wider text-[#34D399]">
                                    Golden Boot Race
                                  </span>
                                  {divCard.goldenBootRunnersUp.map((ru) => {
                                    const r = getHonorRank(ru);
                                    const stat = formatCompactStat(ru.statDetail);
                                    return (
                                      <div
                                        key={ru.id}
                                        className="flex items-center justify-between gap-2 text-[11px]"
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className="text-[10px] font-black text-[#34D399] tabular-nums shrink-0">
                                            {formatRankBadge(r, divCard.goldenBootTiedRanks.has(r))}
                                          </span>
                                          <span className="font-bold text-white/90 truncate">
                                            {formatHonorRecipient(ru)}
                                            {ru.teamName ? ` (${ru.teamName})` : ''}
                                          </span>
                                        </div>
                                        {stat && (
                                          <span className="text-[10px] font-bold text-[#94A3B8] tabular-nums shrink-0">
                                            {stat}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {divCard.goldenGloveRunnersUp.length > 0 && (
                                <div className="space-y-1">
                                  <span className="block text-[9px] font-black uppercase tracking-wider text-[#93C5FD]">
                                    Golden Glove Race
                                  </span>
                                  {divCard.goldenGloveRunnersUp.map((ru) => {
                                    const r = getHonorRank(ru);
                                    const stat = formatCompactStat(ru.statDetail);
                                    const label =
                                      isGenericGoalkeeperLabel(ru.recipient) && ru.teamName
                                        ? `${ru.teamName} (GK)`
                                        : `${formatHonorRecipient(ru)}${ru.teamName ? ` (${ru.teamName})` : ''}`;
                                    return (
                                      <div
                                        key={ru.id}
                                        className="flex items-center justify-between gap-2 text-[11px]"
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span className="text-[10px] font-black text-[#93C5FD] tabular-nums shrink-0">
                                            {formatRankBadge(r, divCard.goldenGloveTiedRanks.has(r))}
                                          </span>
                                          <span className="font-bold text-white/90 truncate">
                                            {label}
                                          </span>
                                        </div>
                                        {stat && (
                                          <span className="text-[10px] font-bold text-[#94A3B8] tabular-nums shrink-0">
                                            {stat}
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </details>
                        )}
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
