import {
  Division,
  FormResult,
  Honor,
  LeagueDatabase,
  Match,
  RankTrajectorySeries,
  Season,
  SeasonTeam,
  StandingRow,
  Team,
} from '../types/league';
import { compareMatchesChronological } from './dateTime';

const FALLBACK_COLORS = [
  '#059669',
  '#2563EB',
  '#0F172A',
  '#DC2626',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#BE123C',
  '#4F46E5',
  '#15803D',
];

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function hashColor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

export function getCurrentSeason(seasons: Season[]): Season | null {
  if (seasons.length === 0) return null;
  const current = seasons.find((s) => s.isCurrent) || seasons.find((s) => s.status === 'active');
  return current || seasons[seasons.length - 1];
}

export function getSeasonsNewestFirst(seasons: Season[]): Season[] {
  return [...seasons].reverse();
}

export interface TeamLookupIndex {
  byId: Map<string, Team>;
  idByName: Map<string, string>;
  colorByKey: Map<string, string>;
}

export function buildTeamLookup(db: LeagueDatabase): TeamLookupIndex {
  const byId = new Map<string, Team>();
  const idByName = new Map<string, string>();
  const colorByKey = new Map<string, string>();

  for (const t of db.teams) {
    byId.set(t.id, t);
    idByName.set(normalizeName(t.name), t.id);
    for (const former of t.formerNames) {
      const key = normalizeName(former);
      if (!idByName.has(key)) idByName.set(key, t.id);
    }
    if (t.defaultColor) {
      colorByKey.set(t.id, t.defaultColor);
      colorByKey.set(normalizeName(t.name), t.defaultColor);
    }
  }

  for (const st of db.seasonTeams) {
    if (st.teamId && st.teamName && !idByName.has(normalizeName(st.teamName))) {
      idByName.set(normalizeName(st.teamName), st.teamId);
    }
    if (st.color) {
      colorByKey.set(`${st.seasonId}:${normalizeName(st.teamName)}`, st.color);
      if (!colorByKey.has(normalizeName(st.teamName))) {
        colorByKey.set(normalizeName(st.teamName), st.color);
      }
      if (st.teamId && !colorByKey.has(st.teamId)) {
        colorByKey.set(st.teamId, st.color);
      }
    }
  }

  return { byId, idByName, colorByKey };
}

export function resolveTeamId(lookup: TeamLookupIndex, teamName: string): string | null {
  return lookup.idByName.get(normalizeName(teamName)) || null;
}

export function resolveTeamColor(
  lookup: TeamLookupIndex,
  teamName: string,
  seasonId?: string
): string {
  const key = normalizeName(teamName);
  if (seasonId) {
    const seasonal = lookup.colorByKey.get(`${seasonId}:${key}`);
    if (seasonal) return seasonal;
  }
  const byName = lookup.colorByKey.get(key);
  if (byName) return byName;
  const id = lookup.idByName.get(key);
  if (id && lookup.colorByKey.has(id)) {
    return lookup.colorByKey.get(id)!;
  }
  return hashColor(key);
}

export function hasExplicitTeamColor(
  lookup: TeamLookupIndex,
  teamName: string,
  seasonId?: string
): boolean {
  const key = normalizeName(teamName);
  if (seasonId && lookup.colorByKey.has(`${seasonId}:${key}`)) return true;
  if (lookup.colorByKey.has(key)) return true;
  const id = lookup.idByName.get(key);
  return Boolean(id && lookup.colorByKey.has(id));
}

/**
 * Standings rules:
 * - Regular-season final matches only
 * - 3 pts Win, 1 pt Draw, 0 pts Loss
 * - points_adjustment applied directly to team totals
 * - Tiebreakers: Points -> Goal Difference -> Goals For -> Alphabetical
 */
export function computeDivisionStandings(
  db: LeagueDatabase,
  lookup: TeamLookupIndex,
  division: Division,
  maxGameweek?: number
): StandingRow[] {
  const enrolled = db.seasonTeams.filter((st) => st.divisionId === division.id);
  const regMatches = db.matches
    .filter(
      (m) =>
        m.divisionId === division.id &&
        m.stage === 'regular' &&
        m.status === 'final' &&
        m.homeScore !== null &&
        m.awayScore !== null &&
        (maxGameweek === undefined || m.gameweek <= maxGameweek)
    )
    .sort(compareMatchesChronological);

  const rowMap = new Map<string, StandingRow>();

  const ensureRow = (teamName: string, enrollment?: SeasonTeam): StandingRow => {
    const key = normalizeName(teamName);
    const existing = rowMap.get(key);
    if (existing) return existing;

    const teamId = enrollment?.teamId || resolveTeamId(lookup, teamName) || key;
    const color =
      enrollment?.color || resolveTeamColor(lookup, teamName, division.seasonId);

    const row: StandingRow = {
      rank: 0,
      teamId,
      teamName: enrollment?.teamName || teamName,
      color,
      status: enrollment?.status || 'active',
      statusNote: enrollment?.statusNote || '',
      gp: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: enrollment?.pointsAdjustment || 0,
      pointsAdjustment: enrollment?.pointsAdjustment || 0,
      adjustmentReason: enrollment?.adjustmentReason || '',
      form: [],
      qualifiesForPlayoffs: false,
    };
    rowMap.set(key, row);
    return row;
  };

  for (const st of enrolled) {
    ensureRow(st.teamName, st);
  }

  for (const m of regMatches) {
    const home = ensureRow(m.homeTeam);
    const away = ensureRow(m.awayTeam);
    const hs = m.homeScore!;
    const as = m.awayScore!;

    home.gp += 1;
    away.gp += 1;

    if (m.forfeit === 'both') {
      home.losses += 1;
      away.losses += 1;
      home.form.push('L');
      away.form.push('L');
      continue;
    }

    home.gf += hs;
    home.ga += as;
    away.gf += as;
    away.ga += hs;

    if (hs > as) {
      home.wins += 1;
      home.points += 3;
      home.form.push('W');
      away.losses += 1;
      away.form.push('L');
    } else if (as > hs) {
      away.wins += 1;
      away.points += 3;
      away.form.push('W');
      home.losses += 1;
      home.form.push('L');
    } else {
      home.draws += 1;
      away.draws += 1;
      home.points += 1;
      away.points += 1;
      home.form.push('D');
      away.form.push('D');
    }
  }

  const rows = Array.from(rowMap.values()).map((r) => ({
    ...r,
    gd: r.gf - r.ga,
    form: r.form.slice(-5) as FormResult[],
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.teamName.localeCompare(b.teamName);
  });

  const spots = division.playoffSpots || 8;
  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
    qualifiesForPlayoffs: idx + 1 <= spots,
  }));
}

export function computeRankTrajectory(
  db: LeagueDatabase,
  lookup: TeamLookupIndex,
  division: Division
): { gameweeks: number[]; series: RankTrajectorySeries[] } {
  const finalReg = db.matches.filter(
    (m) =>
      m.divisionId === division.id &&
      m.stage === 'regular' &&
      m.status === 'final' &&
      m.gameweek > 0
  );

  const gameweeks = Array.from(new Set(finalReg.map((m) => m.gameweek))).sort((a, b) => a - b);
  if (gameweeks.length === 0) return { gameweeks: [], series: [] };

  const seriesMap = new Map<string, RankTrajectorySeries>();

  for (const gw of gameweeks) {
    const standings = computeDivisionStandings(db, lookup, division, gw);
    for (const row of standings) {
      const key = normalizeName(row.teamName);
      let entry = seriesMap.get(key);
      if (!entry) {
        entry = {
          teamId: row.teamId,
          teamName: row.teamName,
          color: row.color,
          hasTeamColor: hasExplicitTeamColor(lookup, row.teamName, division.seasonId),
          ranks: [],
        };
        seriesMap.set(key, entry);
      }
      entry.ranks.push({ gameweek: gw, rank: row.rank, points: row.points });
    }
  }

  const finalStandings = computeDivisionStandings(db, lookup, division);
  const orderIndex = new Map<string, number>();
  finalStandings.forEach((r, idx) => orderIndex.set(normalizeName(r.teamName), idx));

  const series = Array.from(seriesMap.values()).sort((a, b) => {
    const ia = orderIndex.get(normalizeName(a.teamName)) ?? 999;
    const ib = orderIndex.get(normalizeName(b.teamName)) ?? 999;
    return ia - ib;
  });

  return { gameweeks, series };
}

export interface TeamSeasonRecord {
  season: Season;
  division: Division;
  teamNameUsed: string;
  standing: StandingRow | null;
  honors: Honor[];
}

export interface TeamAllTimeProfile {
  team: Team;
  color: string;
  seasonsPlayed: number;
  gp: number;
  wins: number;
  draws: number;
  losses: number;
  forfeits: number;
  gf: number;
  ga: number;
  gd: number;
  winPct: number;
  championships: number;
  honors: (Honor & { seasonName: string; divisionName: string })[];
  seasonHistory: TeamSeasonRecord[];
  matches: (Match & { seasonName: string; divisionName: string; divisionTier: number })[];
  isActiveCurrentSeason: boolean;
  currentDivisionName: string | null;
}

export function computeTeamProfile(
  db: LeagueDatabase,
  lookup: TeamLookupIndex,
  teamId: string
): TeamAllTimeProfile | null {
  const team = lookup.byId.get(teamId);
  if (!team) return null;

  const seasonById = new Map(db.seasons.map((s) => [s.id, s]));
  const divById = new Map(db.divisions.map((d) => [d.id, d]));
  const currentSeason = getCurrentSeason(db.seasons);

  // All names this franchise has used across history
  const knownNames = new Set<string>([normalizeName(team.name)]);
  for (const former of team.formerNames) knownNames.add(normalizeName(former));

  const enrollments = db.seasonTeams.filter(
    (st) => st.teamId === team.id || knownNames.has(normalizeName(st.teamName))
  );
  for (const st of enrollments) {
    knownNames.add(normalizeName(st.teamName));
  }

  const teamMatches = db.matches
    .filter(
      (m) => knownNames.has(normalizeName(m.homeTeam)) || knownNames.has(normalizeName(m.awayTeam))
    )
    .sort((a, b) => compareMatchesChronological(b, a));

  let gp = 0;
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let gf = 0;
  let ga = 0;
  let forfeits = 0;

  for (const m of teamMatches) {
    if (m.status !== 'final' || m.homeScore === null || m.awayScore === null) continue;
    const isHome = knownNames.has(normalizeName(m.homeTeam));
    const scored = isHome ? m.homeScore : m.awayScore;
    const conceded = isHome ? m.awayScore : m.homeScore;
    gp += 1;
    if (
      m.forfeit === 'both' ||
      (isHome && m.forfeit === 'home') ||
      (!isHome && m.forfeit === 'away')
    ) {
      forfeits += 1;
    }
    if (m.forfeit === 'both') {
      losses += 1;
      continue;
    }
    gf += scored;
    ga += conceded;
    if (scored > conceded) wins += 1;
    else if (scored < conceded) losses += 1;
    else draws += 1;
  }

  const teamHonors = db.honors
    .filter(
      (h) =>
        knownNames.has(normalizeName(h.teamName)) ||
        (h.awardType === 'division_winner' && knownNames.has(normalizeName(h.recipient)))
    )
    .map((h) => ({
      ...h,
      rank: h.rank && h.rank >= 1 ? h.rank : 1,
      seasonName: seasonById.get(h.seasonId)?.name || h.seasonId,
      divisionName: divById.get(h.divisionId)?.name || h.divisionId,
    }));

  const championships = teamHonors.filter(
    (h) => h.awardType === 'division_winner' && h.rank === 1
  ).length;

  const seenDivs = new Set<string>();
  const seasonHistory: TeamSeasonRecord[] = [];
  for (const st of enrollments) {
    if (seenDivs.has(st.divisionId)) continue;
    seenDivs.add(st.divisionId);
    const season = seasonById.get(st.seasonId);
    const division = divById.get(st.divisionId);
    if (!season || !division) continue;
    const standings = computeDivisionStandings(db, lookup, division);
    const standing =
      standings.find((r) => r.teamId === team.id || knownNames.has(normalizeName(r.teamName))) ||
      null;
    const honors = teamHonors.filter((h) => h.divisionId === division.id);
    seasonHistory.push({
      season,
      division,
      teamNameUsed: st.teamName,
      standing,
      honors,
    });
  }

  // Sort newest season first
  const seasonOrder = new Map(db.seasons.map((s, idx) => [s.id, idx]));
  seasonHistory.sort(
    (a, b) => (seasonOrder.get(b.season.id) ?? 0) - (seasonOrder.get(a.season.id) ?? 0)
  );

  const currentEnrollment = currentSeason
    ? enrollments.find((e) => e.seasonId === currentSeason.id)
    : undefined;

  return {
    team,
    color: resolveTeamColor(lookup, team.name, currentSeason?.id),
    seasonsPlayed: seasonHistory.length,
    gp,
    wins,
    draws,
    losses,
    forfeits,
    gf,
    ga,
    gd: gf - ga,
    winPct: gp > 0 ? Math.round(((wins + draws * 0.5) / gp) * 1000) / 10 : 0,
    championships,
    honors: teamHonors,
    seasonHistory,
    matches: teamMatches.map((m) => ({
      ...m,
      seasonName: seasonById.get(m.seasonId)?.name || m.seasonId,
      divisionName: divById.get(m.divisionId)?.name || m.divisionId,
      divisionTier: divById.get(m.divisionId)?.tier ?? 1,
    })),
    isActiveCurrentSeason: Boolean(currentEnrollment),
    currentDivisionName: currentEnrollment
      ? divById.get(currentEnrollment.divisionId)?.name || null
      : null,
  };
}
