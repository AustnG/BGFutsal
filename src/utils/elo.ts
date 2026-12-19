import {
  Division,
  LeagueDatabase,
  Match,
  Season,
} from '../types/league';
import { compareMatchesChronological } from './dateTime';
import {
  computeDivisionStandings,
  normalizeName,
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from './standings';

export const BASE_ELO = 1500;
export const ELO_K = 32;
export const SEASON_MEAN_REGRESSION = 0.35; // Pull 35% back toward 1500 between seasons

export interface EloMatchPoint {
  matchId: string;
  seasonId: string;
  seasonName: string;
  divisionId: string;
  gameweek: number;
  date: string;
  opponentName: string;
  opponentId: string | null;
  gf: number;
  ga: number;
  result: 'W' | 'D' | 'L';
  eloBefore: number;
  eloAfter: number;
  eloDelta: number;
  oppEloBefore: number;
}

export interface TeamEloProfile {
  teamKey: string;
  teamId: string | null;
  teamName: string;
  color: string;
  currentElo: number;
  peakElo: number;
  peakSeasonName: string;
  lowestElo: number;
  history: EloMatchPoint[];
}

export interface SeasonDivisionTeamElo {
  startElo: number;
  endElo: number;
  delta: number;
  returning: boolean;
  avgOppElo: number | null;
  oppCount: number;
}

export interface EloUpset {
  matchId: string;
  seasonId: string;
  seasonName: string;
  divisionId: string;
  divisionName: string;
  gameweek: number;
  date: string;
  winnerName: string;
  winnerId: string | null;
  loserName: string;
  loserId: string | null;
  score: string;
  winnerEloBefore: number;
  loserEloBefore: number;
  eloGap: number;
  winProbPct: number;
}

export interface DivisionEloRankingRow {
  teamKey: string;
  teamId: string | null;
  teamName: string;
  color: string;
  eloRank: number;
  standingsRank: number;
  rankDiff: number; // standingsRank - eloRank
  currentElo: number;
  startElo: number;
  seasonDelta: number;
  isReturning: boolean;
  avgOppElo: number | null;
  buchholzPts: number;
  gp: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  gd: number;
}

export interface LeagueEloData {
  byTeamKey: Map<string, TeamEloProfile>;
  bySeasonDivTeam: Map<string, SeasonDivisionTeamElo>;
  allUpsets: EloUpset[];
}

export function expectedWinProb(eloA: number, eloB: number): number {
  return 1 / (1 + Math.pow(10, (eloB - eloA) / 400));
}

function getSeasonSortKey(s: Season, fallbackIdx: number): number {
  const text = `${s.id} ${s.name}`;
  const ym = text.match(/(20\d{2})/);
  if (!ym) return fallbackIdx;
  const year = parseInt(ym[1], 10);
  const lower = text.toLowerCase();
  let term = 2;
  if (lower.includes('spring')) term = 1;
  else if (lower.includes('summer')) term = 2;
  else if (lower.includes('fall') || lower.includes('autumn')) term = 3;
  else if (lower.includes('winter')) term = 4;
  return year * 10 + term;
}

/**
 * Computes rolling cross-season Elo ratings across regular-season final matches.
 * Postseason games and forfeits are excluded so Elo strictly reflects on-court regular-season skill.
 */
export function computeLeagueElo(
  db: LeagueDatabase,
  teamLookup: TeamLookupIndex
): LeagueEloData {
  const orderedSeasons = [...db.seasons]
    .map((s, i) => ({ s, key: getSeasonSortKey(s, i) }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.s);

  const divById = new Map<string, Division>();
  db.divisions.forEach((d) => divById.set(d.id, d));

  const currentElo = new Map<string, number>();
  const byTeamKey = new Map<string, TeamEloProfile>();
  const bySeasonDivTeam = new Map<string, SeasonDivisionTeamElo>();
  const allUpsets: EloUpset[] = [];

  const canonicalKey = (rawName: string): { key: string; id: string | null; name: string } => {
    const tid = resolveTeamId(teamLookup, rawName);
    const name = tid ? teamLookup.byId.get(tid)?.name || rawName : rawName;
    const key = tid || normalizeName(rawName);
    return { key, id: tid, name };
  };

  const ensureProfile = (key: string, id: string | null, name: string, seasonId: string) => {
    let p = byTeamKey.get(key);
    const color = resolveTeamColor(teamLookup, name, seasonId);
    if (!p) {
      p = {
        teamKey: key,
        teamId: id,
        teamName: name,
        color,
        currentElo: BASE_ELO,
        peakElo: BASE_ELO,
        peakSeasonName: '',
        lowestElo: BASE_ELO,
        history: [],
      };
      byTeamKey.set(key, p);
    } else {
      p.teamName = name;
      if (id) p.teamId = id;
      p.color = color;
    }
    return p;
  };

  for (const season of orderedSeasons) {
    const seasonDivs = db.divisions.filter((d) => d.seasonId === season.id);

    for (const div of seasonDivs) {
      const enrolled = db.seasonTeams.filter((st) => st.divisionId === div.id);
      const regMatches = db.matches
        .filter(
          (m) =>
            m.divisionId === div.id &&
            m.stage === 'regular' &&
            m.status === 'final' &&
            m.homeScore !== null &&
            m.awayScore !== null
        )
        .sort(compareMatchesChronological);

      const divTeamKeys = new Map<string, { id: string | null; name: string }>();
      for (const st of enrolled) {
        const c = canonicalKey(st.teamName);
        divTeamKeys.set(c.key, { id: st.teamId || c.id, name: c.name });
      }
      for (const m of regMatches) {
        const hc = canonicalKey(m.homeTeam);
        const ac = canonicalKey(m.awayTeam);
        if (!divTeamKeys.has(hc.key)) divTeamKeys.set(hc.key, { id: hc.id, name: hc.name });
        if (!divTeamKeys.has(ac.key)) divTeamKeys.set(ac.key, { id: ac.id, name: ac.name });
      }

      if (divTeamKeys.size === 0) continue;

      const startEloByKey = new Map<string, number>();
      const returningByKey = new Map<string, boolean>();
      const oppEloSum = new Map<string, number>();
      const oppEloCnt = new Map<string, number>();

      divTeamKeys.forEach((info, key) => {
        const prev = currentElo.get(key);
        const returning = prev !== undefined;
        const start = returning
          ? BASE_ELO + (1 - SEASON_MEAN_REGRESSION) * (prev - BASE_ELO)
          : BASE_ELO;
        currentElo.set(key, start);
        startEloByKey.set(key, start);
        returningByKey.set(key, returning);
        const prof = ensureProfile(key, info.id, info.name, season.id);
        if (!prof.peakSeasonName) prof.peakSeasonName = season.name;
      });

      for (const m of regMatches) {
        const hc = canonicalKey(m.homeTeam);
        const ac = canonicalKey(m.awayTeam);
        const hBefore = currentElo.get(hc.key) ?? BASE_ELO;
        const aBefore = currentElo.get(ac.key) ?? BASE_ELO;

        const hs = m.homeScore!;
        const as = m.awayScore!;
        const isForfeit = m.forfeit !== 'none';

        const hRes: 'W' | 'D' | 'L' = hs > as ? 'W' : hs < as ? 'L' : 'D';
        const aRes: 'W' | 'D' | 'L' = as > hs ? 'W' : as < hs ? 'L' : 'D';

        oppEloSum.set(hc.key, (oppEloSum.get(hc.key) || 0) + aBefore);
        oppEloCnt.set(hc.key, (oppEloCnt.get(hc.key) || 0) + 1);
        oppEloSum.set(ac.key, (oppEloSum.get(ac.key) || 0) + hBefore);
        oppEloCnt.set(ac.key, (oppEloCnt.get(ac.key) || 0) + 1);

        let delta = 0;
        if (!isForfeit) {
          const expH = expectedWinProb(hBefore, aBefore);
          const actH = hRes === 'W' ? 1 : hRes === 'D' ? 0.5 : 0;
          const gdCap = Math.min(Math.abs(hs - as), 5);
          const mult = 1 + 0.15 * gdCap;
          delta = ELO_K * mult * (actH - expH);
        }

        const hAfter = hBefore + delta;
        const aAfter = aBefore - delta;
        currentElo.set(hc.key, hAfter);
        currentElo.set(ac.key, aAfter);

        // Record upsets (non-forfeit winner was underdog by >= 15 Elo)
        if (!isForfeit && hs !== as) {
          const homeWon = hs > as;
          const winElo = homeWon ? hBefore : aBefore;
          const loseElo = homeWon ? aBefore : hBefore;
          if (loseElo - winElo >= 15) {
            allUpsets.push({
              matchId: m.id,
              seasonId: season.id,
              seasonName: season.name,
              divisionId: div.id,
              divisionName: div.name,
              gameweek: m.gameweek || 1,
              date: m.date,
              winnerName: homeWon ? hc.name : ac.name,
              winnerId: homeWon ? hc.id : ac.id,
              loserName: homeWon ? ac.name : hc.name,
              loserId: homeWon ? ac.id : hc.id,
              score: homeWon ? `${hs}-${as}` : `${as}-${hs}`,
              winnerEloBefore: Math.round(winElo),
              loserEloBefore: Math.round(loseElo),
              eloGap: Math.round(loseElo - winElo),
              winProbPct: Math.round(expectedWinProb(winElo, loseElo) * 100),
            });
          }
        }

        // Append match history points
        const pushPoint = (
          my: { key: string; id: string | null; name: string },
          opp: { key: string; id: string | null; name: string },
          gf: number,
          ga: number,
          res: 'W' | 'D' | 'L',
          before: number,
          after: number,
          oppBefore: number
        ) => {
          const prof = ensureProfile(my.key, my.id, my.name, season.id);
          prof.currentElo = Math.round(after);
          if (after > prof.peakElo) {
            prof.peakElo = Math.round(after);
            prof.peakSeasonName = season.name;
          }
          if (after < prof.lowestElo) {
            prof.lowestElo = Math.round(after);
          }
          prof.history.push({
            matchId: m.id,
            seasonId: season.id,
            seasonName: season.name,
            divisionId: div.id,
            gameweek: m.gameweek || 1,
            date: m.date,
            opponentName: opp.name,
            opponentId: opp.id,
            gf,
            ga,
            result: res,
            eloBefore: Math.round(before),
            eloAfter: Math.round(after),
            eloDelta: Math.round(after - before),
            oppEloBefore: Math.round(oppBefore),
          });
        };

        pushPoint(hc, ac, hs, as, hRes, hBefore, hAfter, aBefore);
        pushPoint(ac, hc, as, hs, aRes, aBefore, aAfter, hBefore);
      }

      // Save end-of-division snapshot
      divTeamKeys.forEach((info, key) => {
        const start = startEloByKey.get(key) ?? BASE_ELO;
        const end = currentElo.get(key) ?? start;
        const cnt = oppEloCnt.get(key) || 0;
        const avgOpp = cnt > 0 ? Math.round((oppEloSum.get(key) || 0) / cnt) : null;
        bySeasonDivTeam.set(`${season.id}::${div.id}::${key}`, {
          startElo: Math.round(start),
          endElo: Math.round(end),
          delta: Math.round(end - start),
          returning: returningByKey.get(key) ?? false,
          avgOppElo: avgOpp,
          oppCount: cnt,
        });
        const prof = ensureProfile(key, info.id, info.name, season.id);
        prof.currentElo = Math.round(end);
      });
    }
  }

  allUpsets.sort((a, b) => b.eloGap - a.eloGap);

  return { byTeamKey, bySeasonDivTeam, allUpsets };
}

/**
 * Builds Elo Power Rankings for a specific division, paired with official standings rank and Buchholz SoS.
 */
export function buildDivisionEloRankings(
  db: LeagueDatabase,
  teamLookup: TeamLookupIndex,
  division: Division,
  eloData: LeagueEloData
): DivisionEloRankingRow[] {
  const standings = computeDivisionStandings(db, teamLookup, division);
  const ptsByKey = new Map<string, number>();
  standings.forEach((s) => {
    const tid = resolveTeamId(teamLookup, s.teamName);
    ptsByKey.set(tid || normalizeName(s.teamName), s.points);
  });

  // Buchholz: sum of regular-season opponents' points
  const buchholzByKey = new Map<string, number>();
  const regMatches: Match[] = db.matches.filter(
    (m) =>
      m.divisionId === division.id &&
      m.stage === 'regular' &&
      m.status === 'final' &&
      m.homeScore !== null &&
      m.awayScore !== null
  );
  for (const m of regMatches) {
    const hk = resolveTeamId(teamLookup, m.homeTeam) || normalizeName(m.homeTeam);
    const ak = resolveTeamId(teamLookup, m.awayTeam) || normalizeName(m.awayTeam);
    buchholzByKey.set(hk, (buchholzByKey.get(hk) || 0) + (ptsByKey.get(ak) || 0));
    buchholzByKey.set(ak, (buchholzByKey.get(ak) || 0) + (ptsByKey.get(hk) || 0));
  }

  const raw = standings.map((row) => {
    const tid = resolveTeamId(teamLookup, row.teamName);
    const key = tid || normalizeName(row.teamName);
    const snap = eloData.bySeasonDivTeam.get(`${division.seasonId}::${division.id}::${key}`);
    const current = snap?.endElo ?? BASE_ELO;
    const start = snap?.startElo ?? BASE_ELO;

    return {
      teamKey: key,
      teamId: tid || row.teamId,
      teamName: row.teamName,
      color: row.color,
      eloRank: 1,
      standingsRank: row.rank,
      rankDiff: 0,
      currentElo: current,
      startElo: start,
      seasonDelta: current - start,
      isReturning: Boolean(snap?.returning),
      avgOppElo: snap?.avgOppElo ?? null,
      buchholzPts: buchholzByKey.get(key) || 0,
      gp: row.gp,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      points: row.points,
      gd: row.gd,
    };
  });

  const sorted = [...raw].sort((a, b) => {
    if (b.currentElo !== a.currentElo) return b.currentElo - a.currentElo;
    return a.standingsRank - b.standingsRank;
  });

  return sorted.map((item, idx) => ({
    ...item,
    eloRank: idx + 1,
    rankDiff: item.standingsRank - (idx + 1),
  }));
}
