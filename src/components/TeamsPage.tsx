import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, Trophy, X } from 'lucide-react';
import { LeagueDatabase, Season, StandingRow } from '../types/league';
import { BASE_ELO, LeagueEloData } from '../utils/elo';
import { navigateTo, teamHash } from '../utils/router';
import {
  computeDivisionStandings,
  normalizeName,
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from '../utils/standings';

interface TeamsPageProps {
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
  eloData: LeagueEloData;
}

type TeamSort = 'rank' | 'elo' | 'alpha' | 'titles' | 'seasons';

function getMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'BG';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  if (words.length === 2) return (words[0][0] + words[1].slice(0, 2)).toUpperCase();
  return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6 && clean.length !== 3) return false;
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return false;
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

export const TeamsPage: React.FC<TeamsPageProps> = ({
  db,
  currentSeason,
  teamLookup,
  eloData,
}) => {
  const [scope, setScope] = useState<'active' | 'all'>('active');
  const [sortBy, setSortBy] = useState<TeamSort>('rank');
  const [query, setQuery] = useState('');

  const seasonNameMap = useMemo(
    () => new Map(db.seasons.map((s) => [s.id, s.name])),
    [db.seasons]
  );

  const currentDivisions = useMemo(() => {
    if (!currentSeason) return [];
    return db.divisions
      .filter((d) => d.seasonId === currentSeason.id)
      .sort((a, b) => a.tier - b.tier);
  }, [db.divisions, currentSeason]);

  const currentStandingsByTeamId = useMemo(() => {
    const map = new Map<string, StandingRow>();
    for (const div of currentDivisions) {
      const rows = computeDivisionStandings(db, teamLookup, div);
      for (const r of rows) {
        map.set(r.teamId, r);
      }
    }
    return map;
  }, [db, teamLookup, currentDivisions]);

  // All-time career stats per teamId for rich All-Time club cards
  const allTimeStatsByTeamId = useMemo(() => {
    const map = new Map<
      string,
      { gp: number; w: number; d: number; l: number; gf: number; ga: number }
    >();
    const ensure = (id: string) => {
      let s = map.get(id);
      if (!s) {
        s = { gp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
        map.set(id, s);
      }
      return s;
    };

    for (const m of db.matches) {
      if (m.status !== 'final' || m.homeScore === null || m.awayScore === null) continue;
      const hid = resolveTeamId(teamLookup, m.homeTeam);
      const aid = resolveTeamId(teamLookup, m.awayTeam);
      if (hid) {
        const s = ensure(hid);
        s.gp += 1;
        s.gf += m.homeScore;
        s.ga += m.awayScore;
        if (m.homeScore > m.awayScore) s.w += 1;
        else if (m.homeScore < m.awayScore) s.l += 1;
        else s.d += 1;
      }
      if (aid) {
        const s = ensure(aid);
        s.gp += 1;
        s.gf += m.awayScore;
        s.ga += m.homeScore;
        if (m.awayScore > m.homeScore) s.w += 1;
        else if (m.awayScore < m.homeScore) s.l += 1;
        else s.d += 1;
      }
    }
    return map;
  }, [db.matches, teamLookup]);

  const enrichedTeams = useMemo(() => {
    const activeEnrollments = new Map<string, string>();
    if (currentSeason) {
      for (const st of db.seasonTeams) {
        if (st.seasonId === currentSeason.id) {
          activeEnrollments.set(st.teamId, st.divisionId);
        }
      }
    }

    const seasonCounts = new Map<string, Set<string>>();
    for (const st of db.seasonTeams) {
      if (!st.teamId) continue;
      if (!seasonCounts.has(st.teamId)) seasonCounts.set(st.teamId, new Set());
      seasonCounts.get(st.teamId)!.add(st.seasonId);
    }

    const titleCounts = new Map<string, number>();
    for (const h of db.honors) {
      if (h.awardType !== 'division_winner' || (h.rank ?? 1) !== 1) continue;
      const tid =
        teamLookup.idByName.get(normalizeName(h.teamName)) ||
        teamLookup.idByName.get(normalizeName(h.recipient));
      if (tid) {
        titleCounts.set(tid, (titleCounts.get(tid) || 0) + 1);
      }
    }

    return db.teams.map((t) => {
      const currentDivId = activeEnrollments.get(t.id) || null;
      const standing = currentStandingsByTeamId.get(t.id) || null;
      const career = allTimeStatsByTeamId.get(t.id) || {
        gp: 0,
        w: 0,
        d: 0,
        l: 0,
        gf: 0,
        ga: 0,
      };
      const eloProf =
        eloData.byTeamKey.get(t.id) || eloData.byTeamKey.get(normalizeName(t.name));
      const divSnap =
        currentSeason && currentDivId
          ? eloData.bySeasonDivTeam.get(`${currentSeason.id}::${currentDivId}::${t.id}`) ||
            eloData.bySeasonDivTeam.get(
              `${currentSeason.id}::${currentDivId}::${normalizeName(t.name)}`
            )
          : undefined;
      return {
        team: t,
        monogram: getMonogram(t.name),
        color: resolveTeamColor(teamLookup, t.name, currentSeason?.id),
        isActive: Boolean(currentDivId),
        currentDivId,
        standing,
        career,
        seasonsPlayed: seasonCounts.get(t.id)?.size || 0,
        titles: titleCounts.get(t.id) || 0,
        foundedLabel: seasonNameMap.get(t.foundedSeason) || t.foundedSeason,
        currentElo: divSnap?.endElo ?? eloProf?.currentElo ?? BASE_ELO,
        peakElo: eloProf?.peakElo ?? BASE_ELO,
        seasonEloDelta: divSnap?.delta ?? 0,
      };
    });
  }, [
    db.teams,
    db.seasonTeams,
    db.honors,
    currentSeason,
    currentStandingsByTeamId,
    allTimeStatsByTeamId,
    seasonNameMap,
    teamLookup,
    eloData,
  ]);

  const activeCount = useMemo(
    () => enrichedTeams.filter((t) => t.isActive).length,
    [enrichedTeams]
  );

  const dynasties = useMemo(
    () =>
      [...enrichedTeams]
        .filter((t) => t.titles > 0)
        .sort((a, b) => b.titles - a.titles || b.seasonsPlayed - a.seasonsPlayed)
        .slice(0, 6),
    [enrichedTeams]
  );

  const sortItems = (items: typeof enrichedTeams) => {
    return [...items].sort((a, b) => {
      if (sortBy === 'rank') {
        const ra = a.standing?.rank ?? 999;
        const rb = b.standing?.rank ?? 999;
        if (ra !== rb) return ra - rb;
      } else if (sortBy === 'elo') {
        if (b.currentElo !== a.currentElo) return b.currentElo - a.currentElo;
      } else if (sortBy === 'titles') {
        if (b.titles !== a.titles) return b.titles - a.titles;
      } else if (sortBy === 'seasons') {
        if (b.seasonsPlayed !== a.seasonsPlayed) return b.seasonsPlayed - a.seasonsPlayed;
      }
      return a.team.name.localeCompare(b.team.name);
    });
  };

  const matchesQuery = (item: (typeof enrichedTeams)[number]) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.team.name.toLowerCase().includes(q) ||
      item.team.formerNames.some((fn) => fn.toLowerCase().includes(q))
    );
  };

  const activeByDivision = useMemo(() => {
    return currentDivisions.map((div) => ({
      division: div,
      teams: sortItems(
        enrichedTeams.filter(
          (item) => item.currentDivId === div.id && matchesQuery(item)
        )
      ),
    }));
  }, [currentDivisions, enrichedTeams, query, sortBy]);

  const allTimeFiltered = useMemo(
    () => sortItems(enrichedTeams.filter(matchesQuery)),
    [enrichedTeams, query, sortBy]
  );

  const renderClubCard = (item: (typeof enrichedTeams)[number]) => {
    const lightKit = isLightHex(item.color);
    const st = item.standing;
    const recentThree = st ? st.form.slice(-3) : [];
    const totalGoals = st ? st.gf + st.ga : 0;
    const gfPct = totalGoals > 0 && st ? Math.round((st.gf / totalGoals) * 100) : 50;

    const seasonGpg = st && st.gp > 0 ? (st.gf / st.gp).toFixed(1) : '0.0';
    const seasonGapg = st && st.gp > 0 ? (st.ga / st.gp).toFixed(1) : '0.0';
    const seasonWinPct =
      st && st.gp > 0 ? `${Math.round(((st.wins + st.draws * 0.5) / st.gp) * 100)}%` : '0%';

    const careerGd = item.career.gf - item.career.ga;
    const careerWinPct =
      item.career.gp > 0
        ? `${Math.round(((item.career.w + item.career.d * 0.5) / item.career.gp) * 100)}%`
        : '-';

    return (
      <button
        key={item.team.id}
        type="button"
        onClick={() => navigateTo(teamHash(item.team.id))}
        className="group text-left bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-0.5 hover:border-[#0A1526] transition-all flex flex-col justify-between cursor-pointer"
      >
        {/* Kit Banner Header */}
        <div
          className="relative px-4 py-4 overflow-hidden border-b border-black/10"
          style={{
            backgroundColor: lightKit ? '#0F1E36' : item.color,
          }}
        >
          <div className="absolute inset-0 bg-gradient-to-r from-black/35 via-black/15 to-black/5 pointer-events-none" />
          <div
            className="absolute -right-3 -bottom-4 text-5xl font-black tracking-tighter select-none pointer-events-none opacity-15 text-white"
            aria-hidden="true"
          >
            {item.monogram}
          </div>

          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-xs font-black tracking-tight shrink-0 shadow-xs border-2 border-white/85"
                style={{
                  backgroundColor: item.color,
                  color: lightKit ? '#0A1526' : '#FFFFFF',
                }}
              >
                {item.monogram}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-black text-white truncate drop-shadow-2xs">
                  {item.team.name}
                </h3>
                {item.team.formerNames.length > 0 ? (
                  <span className="block text-[10px] font-semibold text-white/85 truncate">
                    fka {item.team.formerNames[0]}
                  </span>
                ) : (
                  <span className="block text-[10px] font-semibold text-white/85">
                    Est. {item.foundedLabel || 'BG Futsal'}
                  </span>
                )}
              </div>
            </div>

            {st && scope === 'active' ? (
              <span className="px-2 py-0.5 rounded-lg bg-black/40 backdrop-blur-xs text-white text-xs font-black tabular-nums shrink-0 border border-white/20">
                #{st.rank}
              </span>
            ) : item.titles > 0 ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FEF3C7] text-[#B45309] text-xs font-black shrink-0">
                <Trophy className="w-3 h-3" />
                {item.titles}
              </span>
            ) : null}
          </div>
        </div>

        {/* Rich Squared Stats Body */}
        <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
          {st && scope === 'active' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="text-lg font-black text-[#0A1526]">{st.points} pts</span>
                  <span className="font-bold text-[#64748B]">
                    {st.wins}-{st.draws}-{st.losses}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {recentThree.map((res, i) => {
                    const isLatest = i === recentThree.length - 1;
                    return (
                      <span
                        key={i}
                        className={`w-5 h-5 rounded-full text-[10px] font-black inline-flex items-center justify-center ${
                          isLatest ? 'ring-1 ring-[#0A1526] ring-offset-1' : ''
                        } ${
                          res === 'W'
                            ? 'bg-[#059669] text-white'
                            : res === 'D'
                              ? 'bg-[#64748B] text-white'
                              : 'bg-[#E11D48] text-white'
                        }`}
                      >
                        {res}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* 3-Cell Surface Metrics Strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-[#F4F7FB] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    G / Game
                  </span>
                  <span className="block text-xs font-black text-[#0A1526] tabular-nums">
                    {seasonGpg}
                  </span>
                </div>
                <div className="rounded-lg bg-[#F4F7FB] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    GA / Game
                  </span>
                  <span className="block text-xs font-black text-[#0A1526] tabular-nums">
                    {seasonGapg}
                  </span>
                </div>
                <div className="rounded-lg bg-[#F4F7FB] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    Win %
                  </span>
                  <span className="block text-xs font-black text-[#059669] tabular-nums">
                    {seasonWinPct}
                  </span>
                </div>
              </div>

              {/* GF vs GA Ratio Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-[#64748B] tabular-nums">
                  <span>{st.gf} GF</span>
                  <span className={st.gd >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                    {st.gd > 0 ? `+${st.gd}` : st.gd} GD
                  </span>
                  <span>{st.ga} GA</span>
                </div>
                <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#E2E8F0]">
                  <div style={{ width: `${gfPct}%` }} className="bg-[#059669]" />
                  <div style={{ width: `${100 - gfPct}%` }} className="bg-[#CBD5E1]" />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-[#F4F7FB] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    Record
                  </span>
                  <span className="block text-xs font-black text-[#0A1526] tabular-nums">
                    {item.career.gp > 0
                      ? `${item.career.w}-${item.career.d}-${item.career.l}`
                      : '-'}
                  </span>
                </div>
                <div className="rounded-lg bg-[#F4F7FB] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    Win %
                  </span>
                  <span className="block text-xs font-black text-[#059669] tabular-nums">
                    {careerWinPct}
                  </span>
                </div>
                <div className="rounded-lg bg-[#F4F7FB] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    Goal Diff
                  </span>
                  <span
                    className={`block text-xs font-black tabular-nums ${
                      careerGd > 0
                        ? 'text-[#059669]'
                        : careerGd < 0
                          ? 'text-[#E11D48]'
                          : 'text-[#475569]'
                    }`}
                  >
                    {item.career.gp > 0 ? (careerGd > 0 ? `+${careerGd}` : careerGd) : '-'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    GF / Gm
                  </span>
                  <span className="block text-xs font-black text-[#0A1526] tabular-nums">
                    {item.career.gp > 0 ? (item.career.gf / item.career.gp).toFixed(1) : '-'}
                  </span>
                </div>
                <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    GA / Gm
                  </span>
                  <span className="block text-xs font-black text-[#0A1526] tabular-nums">
                    {item.career.gp > 0 ? (item.career.ga / item.career.gp).toFixed(1) : '-'}
                  </span>
                </div>
                <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-1.5 text-center">
                  <span className="block text-[9px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    Peak Elo
                  </span>
                  <span className="block text-xs font-black text-[#1E40AF] tabular-nums">
                    {item.peakElo}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between pt-2.5 border-t border-[#F1F5F9] text-xs gap-x-2 gap-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="font-semibold text-[#64748B] tabular-nums whitespace-nowrap">
                {item.seasonsPlayed} {item.seasonsPlayed === 1 ? 'season' : 'seasons'}
                {item.titles > 0 ? ` · ${item.titles}x Champ` : ''}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0A1526] text-white font-black text-[10px] tabular-nums shrink-0">
                <span>ELO {item.currentElo}</span>
                {scope === 'active' && item.seasonEloDelta !== 0 && (
                  <span
                    className={
                      item.seasonEloDelta > 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                    }
                  >
                    {item.seasonEloDelta > 0
                      ? `+${item.seasonEloDelta}`
                      : item.seasonEloDelta}
                  </span>
                )}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-extrabold text-[#0A1526] group-hover:text-[#059669] transition-colors shrink-0 ml-auto">
              <span>Profile</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-7">
      {/* Dramatic Dark Broadcast Control Band */}
      <section className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] border-b-4 border-b-[#10B981] p-4 sm:p-5 shadow-md space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Teams &amp; Clubs
            </h1>
            <p className="text-xs text-[#94A3B8]">
              {activeCount} active squads in {currentSeason?.name || 'current season'} · {enrichedTeams.length} all-time clubs
            </p>
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-[#12223C] border border-white/10">
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`px-3 py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                scope === 'active'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Active ({activeCount})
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
              All-Time ({enrichedTeams.length})
            </button>
          </div>
        </div>

        {/* Search + Sort Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2.5 border-t border-white/10">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search club or former name"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#12223C] border border-white/15 rounded-lg text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#10B981]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] shrink-0">
              Sort:
            </span>
            {(
              [
                ['rank', 'Rank'],
                ['elo', 'Elo'],
                ['alpha', 'A-Z'],
                ['titles', 'Titles'],
                ['seasons', 'Seasons'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSortBy(key)}
                className={`px-2.5 py-1 rounded-md text-xs font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                  sortBy === key
                    ? 'bg-[#10B981] text-[#04121D]'
                    : 'bg-[#12223C] text-[#CBD5E1] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Division Jump Strip (Active view with multiple divisions) */}
      {scope === 'active' && !query && activeByDivision.filter((g) => g.teams.length > 0).length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
            Jump to:
          </span>
          {activeByDivision.map(({ division, teams }) => {
            if (teams.length === 0) return null;
            const isDivA = division.tier === 1 || division.name.toLowerCase().includes('a');
            return (
              <button
                key={division.id}
                type="button"
                onClick={() => {
                  document
                    .getElementById(`teams-div-${division.id}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  isDivA
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] hover:bg-[#D1FAE5]'
                    : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF] hover:bg-[#DBEAFE]'
                }`}
              >
                <span>{division.name}</span>
                <span className="opacity-75 tabular-nums">({teams.length})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* All-Time Dynasty Strip */}
      {scope === 'all' && dynasties.length > 0 && !query && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#D97706]" />
            <h2 className="text-sm font-black uppercase tracking-wider text-[#0A1526]">
              Most Decorated Clubs
            </h2>
          </div>
          <div className="flex gap-3 overflow-x-auto clean-scroll pb-2">
            {dynasties.map((d) => (
              <button
                key={d.team.id}
                type="button"
                onClick={() => navigateTo(teamHash(d.team.id))}
                className="shrink-0 w-52 bg-[#0F1E36] text-white border border-[#263E66] hover:border-[#F59E0B] rounded-xl p-3.5 text-left transition-all cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-black truncate">{d.team.name}</div>
                  <div className="text-[11px] text-[#94A3B8] tabular-nums">
                    {d.seasonsPlayed} seasons
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FEF3C7] text-[#B45309] text-xs font-black shrink-0 tabular-nums">
                  <Trophy className="w-3 h-3" />
                  {d.titles}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Active Framed Division A & Division B Sections */}
      {scope === 'active' ? (
        <div className="space-y-8">
          {activeByDivision.every((g) => g.teams.length === 0) ? (
            <div className="bg-white border border-[#D5DFEC] rounded-2xl p-10 text-center text-sm text-[#64748B]">
              No active teams match "{query}".
            </div>
          ) : (
            activeByDivision.map(({ division, teams }) => {
              if (teams.length === 0) return null;
              const isDivA =
                division.tier === 1 || division.name.toLowerCase().includes('a');
              return (
                <section
                  id={`teams-div-${division.id}`}
                  key={division.id}
                  className={`scroll-mt-20 rounded-3xl p-4 sm:p-5 border-2 space-y-4 ${
                    isDivA
                      ? 'bg-[#ECFDF5]/75 border-[#059669]/35'
                      : 'bg-[#EFF6FF]/75 border-[#2563EB]/35'
                  }`}
                >
                  <div
                    className={`px-4 py-3.5 rounded-2xl text-white flex items-center justify-between shadow-md ${
                      isDivA ? 'div-a-gradient' : 'div-b-gradient'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-white" />
                      <h2 className="text-base sm:text-lg font-black uppercase tracking-wider">
                        {division.name}
                      </h2>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-md bg-black/25 text-xs font-extrabold text-white tabular-nums">
                      {teams.length} {teams.length === 1 ? 'Club' : 'Clubs'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {teams.map(renderClubCard)}
                  </div>
                </section>
              );
            })
          )}
        </div>
      ) : allTimeFiltered.length === 0 ? (
        <div className="bg-white border border-[#D5DFEC] rounded-2xl p-10 text-center text-sm text-[#64748B]">
          No teams match "{query}".
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allTimeFiltered.map(renderClubCard)}
        </div>
      )}
    </div>
  );
};
