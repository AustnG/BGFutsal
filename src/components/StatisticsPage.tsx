import React, { useMemo, useState } from 'react';
import { Award, Flame, Shield, Target, Trophy } from 'lucide-react';
import { Honor, LeagueDatabase, Season } from '../types/league';
import { formatShortDate } from '../utils/dateTime';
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
    const finalMatches = db.matches.filter(
      (m) =>
        m.status === 'final' &&
        m.homeScore !== null &&
        m.awayScore !== null &&
        (scope === 'all' || (currentSeason && m.seasonId === currentSeason.id))
    );

    let totalGoals = 0;
    let totalCleanSheets = 0;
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
        };
        aggMap.set(key, entry);
      }
      return entry;
    };

    for (const m of finalMatches) {
      const hs = m.homeScore!;
      const as = m.awayScore!;
      totalGoals += hs + as;
      if (hs === 0) totalCleanSheets += 1;
      if (as === 0) totalCleanSheets += 1;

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
      } else if (as > hs) {
        away.wins += 1;
        home.losses += 1;
      } else {
        home.draws += 1;
        away.draws += 1;
      }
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

    const topOffense = [...teams].sort((a, b) => b.gf - a.gf || b.gpg - a.gpg).slice(0, 6);
    const bestDefense = [...qualified]
      .sort((a, b) => a.gapg - b.gapg || b.cleanSheets - a.cleanSheets)
      .slice(0, 6);
    const bestGd = [...teams].sort((a, b) => b.gd - a.gd || b.gf - a.gf).slice(0, 6);
    const bestWinPct = [...qualified]
      .sort((a, b) => b.winPct - a.winPct || b.wins - a.wins)
      .slice(0, 6);

    const highScoring = [...finalMatches]
      .sort((a, b) => b.homeScore! + b.awayScore! - (a.homeScore! + a.awayScore!))
      .slice(0, 5);

    // Group Honors cleanly by Season -> Division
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
      minGames,
      topOffense,
      bestDefense,
      bestGd,
      bestWinPct,
      highScoring,
      honorsBySeason,
    };
  }, [db.matches, db.honors, scope, currentSeason, teamLookup, seasonNameMap, seasonOrderMap, divMap]);

  const renderLeaderboard = (
    title: string,
    subtitle: string,
    accent: 'emerald' | 'blue',
    icon: React.ReactNode,
    rows: TeamAgg[],
    primaryValue: (t: TeamAgg) => string,
    secondaryValue: (t: TeamAgg) => string
  ) => (
    <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
      <div
        className={`px-4 py-3 text-white flex items-center justify-between gap-2 ${
          accent === 'emerald' ? 'div-a-gradient' : 'div-b-gradient'
        }`}
      >
        <div className="flex items-center gap-2">
          {icon}
          <h2 className="text-sm font-black uppercase tracking-wider">{title}</h2>
        </div>
        <span className="text-[11px] font-bold text-white/85">{subtitle}</span>
      </div>

      {rows.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#64748B]">
          Not enough completed matches yet.
        </div>
      ) : (
        <div className="divide-y divide-[#F1F5F9]">
          {rows.map((t, idx) => (
            <div
              key={t.key}
              className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                idx === 0 ? 'bg-[#F4F7FB]' : 'bg-white'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-5 text-xs font-black tabular-nums ${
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
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#CBD5E1]"
                  style={{ backgroundColor: t.color }}
                />
                <button
                  type="button"
                  disabled={!t.teamId}
                  onClick={() => t.teamId && navigateTo(teamHash(t.teamId))}
                  className={`text-sm truncate text-left ${
                    idx === 0 ? 'font-black text-[#0A1526]' : 'font-bold text-[#334155]'
                  } ${t.teamId ? 'hover:text-[#059669] cursor-pointer' : ''}`}
                >
                  {t.teamName}
                </button>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <span className="block text-sm font-black text-[#0A1526]">
                  {primaryValue(t)}
                </span>
                <span className="block text-[11px] text-[#64748B]">{secondaryValue(t)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-9">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0A1526]">
            Statistics
          </h1>
          <p className="text-sm text-[#475569]">
            Team leaderboards, match scoring highs, and season honors.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-white border border-[#D5DFEC] shadow-xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('current')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
              scope === 'current'
                ? 'bg-[#059669] text-white'
                : 'text-[#475569] hover:text-[#0A1526]'
            }`}
          >
            {currentSeason?.name || 'Current Season'}
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
              scope === 'all'
                ? 'bg-[#0A1526] text-white'
                : 'text-[#475569] hover:text-[#0A1526]'
            }`}
          >
            All-Time
          </button>
        </div>
      </div>

      {/* Overview KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Matches Played', value: stats.matchCount.toLocaleString(), accent: 'border-t-[#10B981]' },
          { label: 'Total Goals', value: stats.totalGoals.toLocaleString(), accent: 'border-t-[#3B82F6]' },
          { label: 'Goals Per Match', value: stats.goalsPerMatch.toFixed(2), accent: 'border-t-[#10B981]' },
          { label: 'Clean Sheets', value: stats.totalCleanSheets.toLocaleString(), accent: 'border-t-[#3B82F6]' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`bg-[#0F1E36] text-white border border-[#263E66] border-t-4 ${kpi.accent} rounded-2xl p-5 shadow-md`}
          >
            <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
              {kpi.label}
            </span>
            <span className="block text-2xl sm:text-3xl font-black tabular-nums mt-1 text-white">
              {kpi.value}
            </span>
          </div>
        ))}
      </section>

      {/* 4 Team Leaderboards with Literal Metric Titles */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {renderLeaderboard(
          'Best Offense',
          'Goals For',
          'emerald',
          <Flame className="w-4 h-4" />,
          stats.topOffense,
          (t) => `${t.gf} GF`,
          (t) => `${t.gpg.toFixed(2)} / game (${t.gp} GP)`
        )}

        {renderLeaderboard(
          'Best Defense',
          `Min ${stats.minGames} GP`,
          'blue',
          <Shield className="w-4 h-4" />,
          stats.bestDefense,
          (t) => `${t.gapg.toFixed(2)} GA/G`,
          (t) => `${t.ga} GA in ${t.gp} GP`
        )}

        {renderLeaderboard(
          'Goal Differential',
          'GF - GA',
          'blue',
          <Target className="w-4 h-4" />,
          stats.bestGd,
          (t) => (t.gd > 0 ? `+${t.gd}` : String(t.gd)),
          (t) => `${t.gf} GF / ${t.ga} GA`
        )}

        {renderLeaderboard(
          'Win Rate',
          `Min ${stats.minGames} GP`,
          'emerald',
          <Trophy className="w-4 h-4" />,
          stats.bestWinPct,
          (t) => `${t.winPct.toFixed(1)}%`,
          (t) => `${t.wins}-${t.draws}-${t.losses}`
        )}
      </section>

      {/* Highest-Scoring Matches */}
      {stats.highScoring.length > 0 && (
        <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
          <div className="px-5 py-3.5 kinetic-gradient text-white flex items-center justify-between">
            <h2 className="text-sm font-black uppercase tracking-wider">
              Highest-Scoring Matches
            </h2>
            <span className="text-xs font-bold text-white/85">Combined Goals</span>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {stats.highScoring.map((m) => (
              <div
                key={m.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div className="flex items-center gap-2 text-xs text-[#64748B]">
                  <span className="font-extrabold text-[#059669]">
                    {seasonNameMap.get(m.seasonId) || m.seasonId}
                  </span>
                  <span className="tabular-nums">{formatShortDate(m.date)}</span>
                </div>
                <div className="flex items-center gap-2 font-extrabold text-[#0A1526]">
                  <span>{m.homeTeam}</span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#0A1526] text-white font-black tabular-nums">
                    {m.homeScore} - {m.awayScore}
                  </span>
                  <span>{m.awayTeam}</span>
                  <span className="text-xs font-black text-[#1E40AF] tabular-nums ml-1">
                    ({m.homeScore! + m.awayScore!} goals)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Hall of Honors: Equal-Weight 3-Column Layout (Champion, Golden Boot, Golden Glove) */}
      {stats.honorsBySeason.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#0A1526]">
            Hall of Honors
          </h2>

          <div className="space-y-5">
            {stats.honorsBySeason.map((group) => (
              <div
                key={group.seasonId}
                className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md"
              >
                <div className="px-5 py-3 bg-[#0F1E36] text-white flex items-center justify-between border-b-2 border-[#10B981]">
                  <h3 className="text-sm sm:text-base font-black tracking-tight">
                    {group.seasonName}
                  </h3>
                  <span className="text-xs font-bold text-[#94A3B8] tabular-nums">
                    {group.divisions.length}{' '}
                    {group.divisions.length === 1 ? 'Division' : 'Divisions'}
                  </span>
                </div>

                <div className="divide-y divide-[#E2E8F0]">
                  {group.divisions.map((divCard) => {
                    const isDivA =
                      divCard.tier === 1 || divCard.divisionName.toLowerCase().includes('a');
                    const champStat = divCard.champion
                      ? formatCleanStat(divCard.champion.statDetail)
                      : null;
                    const bootStat = divCard.goldenBoot
                      ? formatCleanStat(divCard.goldenBoot.statDetail)
                      : null;
                    const gloveStat = divCard.goldenGlove
                      ? formatCleanStat(divCard.goldenGlove.statDetail)
                      : null;

                    return (
                      <div key={divCard.divisionId} className="p-4 sm:p-5 space-y-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-xs font-black uppercase tracking-wider text-white ${
                              isDivA ? 'bg-[#059669]' : 'bg-[#1E40AF]'
                            }`}
                          >
                            {divCard.divisionName}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                          {/* 1. Division Champion */}
                          <div className="rounded-xl bg-[#FFFBEB]/65 border border-[#FDE68A] border-t-4 border-t-[#D97706] p-4 flex flex-col justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#B45309]">
                                <Trophy className="w-3.5 h-3.5" />
                                <span>Champion</span>
                              </div>
                              <div className="text-base font-black text-[#0A1526] leading-snug">
                                {divCard.champion ? divCard.champion.recipient : 'Not recorded'}
                              </div>
                            </div>
                            {champStat && (
                              <div className="text-xs font-semibold text-[#92400E]">
                                {champStat}
                              </div>
                            )}
                          </div>

                          {/* 2. Golden Boot */}
                          <div className="rounded-xl bg-[#F4F7FB] border border-[#D5DFEC] border-t-4 border-t-[#059669] p-4 flex flex-col justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#059669]">
                                <Award className="w-3.5 h-3.5" />
                                <span>Golden Boot</span>
                              </div>
                              <div className="text-base font-black text-[#0A1526] leading-snug">
                                {divCard.goldenBoot ? divCard.goldenBoot.recipient : 'Not recorded'}
                              </div>
                              {divCard.goldenBoot?.teamName && (
                                <div className="text-xs font-semibold text-[#475569]">
                                  {divCard.goldenBoot.teamName}
                                </div>
                              )}
                            </div>
                            {bootStat && (
                              <div>
                                <span className="inline-block px-2 py-0.5 rounded-md bg-[#059669] text-white text-xs font-black tabular-nums">
                                  {bootStat}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* 3. Golden Glove */}
                          <div className="rounded-xl bg-[#F4F7FB] border border-[#D5DFEC] border-t-4 border-t-[#1E40AF] p-4 flex flex-col justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#1E40AF]">
                                <Shield className="w-3.5 h-3.5" />
                                <span>Golden Glove</span>
                              </div>
                              <div className="text-base font-black text-[#0A1526] leading-snug">
                                {divCard.goldenGlove ? divCard.goldenGlove.recipient : 'Not recorded'}
                              </div>
                              {divCard.goldenGlove?.teamName && (
                                <div className="text-xs font-semibold text-[#475569]">
                                  {divCard.goldenGlove.teamName}
                                </div>
                              )}
                            </div>
                            {gloveStat && (
                              <div>
                                <span className="inline-block px-2 py-0.5 rounded-md bg-[#1E40AF] text-white text-xs font-black tabular-nums">
                                  {gloveStat}
                                </span>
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
