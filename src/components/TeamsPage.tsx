import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, Trophy, X } from 'lucide-react';
import { LeagueDatabase, Season } from '../types/league';
import { navigateTo, teamHash } from '../utils/router';
import { normalizeName, resolveTeamColor, TeamLookupIndex } from '../utils/standings';

interface TeamsPageProps {
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
}

export const TeamsPage: React.FC<TeamsPageProps> = ({ db, currentSeason, teamLookup }) => {
  const [scope, setScope] = useState<'active' | 'all'>('active');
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
      if (h.awardType !== 'division_winner') continue;
      const tid =
        teamLookup.idByName.get(normalizeName(h.teamName)) ||
        teamLookup.idByName.get(normalizeName(h.recipient));
      if (tid) {
        titleCounts.set(tid, (titleCounts.get(tid) || 0) + 1);
      }
    }

    return db.teams
      .map((t) => {
        const currentDivId = activeEnrollments.get(t.id) || null;
        return {
          team: t,
          color: resolveTeamColor(teamLookup, t.name, currentSeason?.id),
          isActive: Boolean(currentDivId),
          currentDivId,
          seasonsPlayed: seasonCounts.get(t.id)?.size || 0,
          titles: titleCounts.get(t.id) || 0,
          foundedLabel: seasonNameMap.get(t.foundedSeason) || t.foundedSeason,
        };
      })
      .sort((a, b) => a.team.name.localeCompare(b.team.name));
  }, [db.teams, db.seasonTeams, db.honors, currentSeason, seasonNameMap, teamLookup]);

  const activeCount = useMemo(
    () => enrichedTeams.filter((t) => t.isActive).length,
    [enrichedTeams]
  );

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
      teams: enrichedTeams.filter(
        (item) => item.currentDivId === div.id && matchesQuery(item)
      ),
    }));
  }, [currentDivisions, enrichedTeams, query]);

  const allTimeFiltered = useMemo(
    () => enrichedTeams.filter(matchesQuery),
    [enrichedTeams, query]
  );

  const renderTeamCard = (item: (typeof enrichedTeams)[number]) => (
    <button
      key={item.team.id}
      type="button"
      onClick={() => navigateTo(teamHash(item.team.id))}
      className="group text-left bg-white border border-[#DDE4EE] rounded-2xl p-4 hover:border-[#059669] transition-colors flex flex-col justify-between gap-3 shadow-xs cursor-pointer"
    >
      <div className="space-y-1.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-3.5 h-3.5 rounded-full shrink-0 border border-[#CBD5E1]"
            style={{ backgroundColor: item.color }}
          />
          <h3 className="text-base font-extrabold text-[#0A1526] group-hover:text-[#059669] transition-colors truncate">
            {item.team.name}
          </h3>
        </div>

        {item.team.formerNames.length > 0 && (
          <p className="text-xs text-[#64748B]">
            Formerly: {item.team.formerNames.join(', ')}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9] text-xs text-[#475569]">
        <div className="flex items-center gap-3 tabular-nums">
          <span>
            {item.seasonsPlayed} {item.seasonsPlayed === 1 ? 'season' : 'seasons'}
          </span>
          {item.foundedLabel && (
            <span className="text-[#94A3B8]">Est. {item.foundedLabel}</span>
          )}
          {item.titles > 0 && (
            <span className="inline-flex items-center gap-1 font-bold text-[#B45309]">
              <Trophy className="w-3 h-3" />
              {item.titles}
            </span>
          )}
        </div>
        <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] group-hover:text-[#059669] transition-colors" />
      </div>
    </button>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1526]">
            Teams &amp; Franchise History
          </h1>
          <p className="text-sm text-[#475569]">
            Browse {currentSeason?.name || 'active'} squads grouped by division, or explore all-time league clubs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex p-1 rounded-xl bg-white border border-[#DDE4EE]">
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                scope === 'active'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#475569] hover:text-[#0A1526]'
              }`}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-[#0B1628] text-white'
                  : 'text-[#475569] hover:text-[#0A1526]'
              }`}
            >
              All-Time ({enrichedTeams.length})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team or former name"
              className="w-full pl-8 pr-7 py-2 text-xs bg-white border border-[#DDE4EE] rounded-xl text-[#0A1526] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#059669]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#0A1526] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {scope === 'active' ? (
        <div className="space-y-8">
          {activeByDivision.every((g) => g.teams.length === 0) ? (
            <div className="bg-white border border-[#DDE4EE] rounded-2xl p-10 text-center text-sm text-[#64748B]">
              No active teams match "{query}".
            </div>
          ) : (
            activeByDivision.map(({ division, teams }) => {
              if (teams.length === 0) return null;
              const isDivA =
                division.tier === 1 || division.name.toLowerCase().includes('a');
              return (
                <section key={division.id} className="space-y-4">
                  <div
                    className={`px-4 py-3 rounded-xl text-white flex items-center justify-between shadow-sm ${
                      isDivA ? 'div-a-gradient' : 'div-b-gradient'
                    }`}
                  >
                    <h2 className="text-sm sm:text-base font-black uppercase tracking-wider">
                      {division.name}
                    </h2>
                    <span className="text-xs font-extrabold text-white/90 tabular-nums">
                      {teams.length} {teams.length === 1 ? 'team' : 'teams'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {teams.map(renderTeamCard)}
                  </div>
                </section>
              );
            })
          )}
        </div>
      ) : allTimeFiltered.length === 0 ? (
        <div className="bg-white border border-[#DDE4EE] rounded-2xl p-10 text-center text-sm text-[#64748B]">
          No teams match "{query}".
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {allTimeFiltered.map(renderTeamCard)}
        </div>
      )}
    </div>
  );
};
