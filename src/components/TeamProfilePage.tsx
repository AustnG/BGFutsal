import React, { useMemo, useState } from 'react';
import { ArrowLeft, Award, Star, Trophy } from 'lucide-react';
import { LeagueDatabase } from '../types/league';
import { formatShortDate } from '../utils/dateTime';
import { navigateTo, PAGE_TO_HASH, teamHash } from '../utils/router';
import {
  computeTeamProfile,
  normalizeName,
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from '../utils/standings';
import { DivisionBadge } from './DivisionBadge';

interface TeamProfilePageProps {
  teamId: string;
  db: LeagueDatabase;
  teamLookup: TeamLookupIndex;
  starredTeam: string | null;
  onToggleStarTeam: (teamName: string) => void;
}

export const TeamProfilePage: React.FC<TeamProfilePageProps> = ({
  teamId,
  db,
  teamLookup,
  starredTeam,
  onToggleStarTeam,
}) => {
  const profile = useMemo(
    () => computeTeamProfile(db, teamLookup, teamId),
    [db, teamLookup, teamId]
  );

  const [matchSeasonFilter, setMatchSeasonFilter] = useState<string>('all');

  const knownNames = useMemo(() => {
    if (!profile) return new Set<string>();
    const set = new Set<string>([normalizeName(profile.team.name)]);
    profile.team.formerNames.forEach((n) => set.add(normalizeName(n)));
    profile.seasonHistory.forEach((sh) => set.add(normalizeName(sh.teamNameUsed)));
    return set;
  }, [profile]);

  if (!profile) {
    return (
      <div className="bg-white border border-[#D5DFEC] rounded-2xl p-10 text-center space-y-3">
        <h1 className="text-lg font-extrabold text-[#0A1526]">Team not found</h1>
        <button
          type="button"
          onClick={() => navigateTo(PAGE_TO_HASH.teams)}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#059669] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to all teams</span>
        </button>
      </div>
    );
  }

  const isStarred =
    Boolean(starredTeam) &&
    starredTeam!.toLowerCase() === profile.team.name.toLowerCase();

  const foundedSeasonName =
    db.seasons.find((s) => s.id === profile.team.foundedSeason)?.name ||
    profile.team.foundedSeason;

  const getPostseasonOutcome = (divisionId: string, wonTitle: boolean): { label: string; isChamp: boolean } => {
    if (wonTitle) return { label: 'Champion', isChamp: true };
    const divPlayoffs = profile.matches.filter(
      (m) => m.divisionId === divisionId && m.stage === 'playoff'
    );
    if (divPlayoffs.length === 0) return { label: '-', isChamp: false };
    const rounds = divPlayoffs.map((m) => m.round.trim().toLowerCase());
    if (rounds.includes('final')) return { label: 'Finalist', isChamp: false };
    if (rounds.includes('sf')) return { label: 'Semifinals', isChamp: false };
    if (rounds.includes('qf')) return { label: 'Quarterfinals', isChamp: false };
    return { label: 'Playoffs', isChamp: false };
  };

  const filteredMatches =
    matchSeasonFilter === 'all'
      ? profile.matches.slice(0, 40)
      : profile.matches.filter((m) => m.seasonId === matchSeasonFilter);

  // Group match log cleanly by Season
  const groupedMatches = useMemo(() => {
    const groups: { seasonId: string; seasonName: string; matches: typeof filteredMatches }[] = [];
    const byId = new Map<string, { seasonId: string; seasonName: string; matches: typeof filteredMatches }>();
    for (const m of filteredMatches) {
      let g = byId.get(m.seasonId);
      if (!g) {
        g = { seasonId: m.seasonId, seasonName: m.seasonName, matches: [] };
        byId.set(m.seasonId, g);
        groups.push(g);
      }
      g.matches.push(m);
    }
    return groups;
  }, [filteredMatches]);

  const statItems = [
    { label: 'Seasons', value: String(profile.seasonsPlayed) },
    { label: 'All-Time Record', value: `${profile.wins}-${profile.draws}-${profile.losses}` },
    { label: 'Win Rate', value: `${profile.winPct}%` },
    { label: 'Goal Diff', value: profile.gd > 0 ? `+${profile.gd}` : String(profile.gd) },
    { label: 'Titles', value: String(profile.championships) },
  ];

  return (
    <div className="space-y-8">
      <div>
        <button
          type="button"
          onClick={() => navigateTo(PAGE_TO_HASH.teams)}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#475569] hover:text-[#059669] transition-colors cursor-pointer mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Teams</span>
        </button>

        {/* Franchise Header */}
        <div className="bg-white border border-[#D5DFEC] rounded-2xl p-6 space-y-5 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className="w-12 h-12 rounded-xl border-2 border-[#CBD5E1] shadow-inner shrink-0"
                style={{ backgroundColor: profile.color }}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0A1526]">
                    {profile.team.name}
                  </h1>
                  {profile.currentDivisionName && (
                    <DivisionBadge name={profile.currentDivisionName} />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B] mt-1">
                  {foundedSeasonName && <span>Founded {foundedSeasonName}</span>}
                  {profile.team.formerNames.length > 0 && (
                    <span>Formerly: {profile.team.formerNames.join(', ')}</span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onToggleStarTeam(profile.team.name)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer self-start sm:self-auto ${
                isStarred
                  ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                  : 'bg-white border-[#D5DFEC] text-[#334155] hover:bg-[#F4F7FB]'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
              <span>{isStarred ? 'Starred Team' : 'Star Team'}</span>
            </button>
          </div>

          {profile.team.notes && (
            <p className="text-sm text-[#475569]">{profile.team.notes}</p>
          )}

          {/* Career KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4 border-t border-[#E2E8F0]">
            {statItems.map((s) => (
              <div
                key={s.label}
                className="p-3 rounded-xl bg-[#0F1E36] text-white border border-[#263E66]"
              >
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                  {s.label}
                </span>
                <span className="block text-lg font-black tabular-nums mt-0.5">
                  {s.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Honors & Trophies */}
      {profile.honors.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
            Honors &amp; Awards
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {profile.honors.map((h) => (
              <div
                key={h.id}
                className="bg-white border border-[#D5DFEC] rounded-xl p-4 flex items-start gap-3 shadow-xs"
              >
                <div className="w-8 h-8 rounded-lg bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                  {h.awardType === 'division_winner' ? (
                    <Trophy className="w-4 h-4" />
                  ) : (
                    <Award className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-extrabold text-[#059669]">
                    {h.seasonName} ({h.divisionName})
                  </span>
                  <span className="block text-sm font-black text-[#0A1526] truncate">
                    {h.awardType === 'division_winner'
                      ? 'Division Champion'
                      : h.awardType === 'golden_boot'
                        ? `Golden Boot: ${h.recipient}`
                        : `Golden Glove: ${h.recipient}`}
                  </span>
                  {h.statDetail && !h.statDetail.includes('?') && (
                    <span className="block text-xs text-[#64748B] truncate">
                      {h.statDetail}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Season-by-Season History (Aligned Columns, Separate Reg. Finish & Postseason) */}
      <section className="space-y-3">
        <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
          Season-by-Season History
        </h2>
        <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#0F1E36] text-[11px] font-extrabold uppercase tracking-wider text-[#CBD5E1]">
                  <th className="py-3 pl-5 pr-3 min-w-[140px]">Season</th>
                  <th className="py-3 px-3 w-28">Division</th>
                  <th className="py-3 px-3 text-right w-24">Reg. Finish</th>
                  <th className="py-3 px-3 w-36">Postseason</th>
                  <th className="py-3 px-3 text-right w-14">GP</th>
                  <th className="py-3 px-3 text-right w-24">W-D-L</th>
                  <th className="py-3 px-3 text-right w-16">GD</th>
                  <th className="py-3 pl-3 pr-5 text-right w-16">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {profile.seasonHistory.map((item, idx) => {
                  const st = item.standing;
                  const wonTitle = item.honors.some(
                    (h) => h.awardType === 'division_winner'
                  );
                  const postseason = getPostseasonOutcome(item.division.id, wonTitle);
                  return (
                    <tr
                      key={`${item.season.id}-${item.division.id}`}
                      className={idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'}
                    >
                      <td className="py-3 pl-5 pr-3 font-extrabold text-[#0A1526]">
                        <span>{item.season.name}</span>
                        {item.teamNameUsed.toLowerCase() !==
                          profile.team.name.toLowerCase() && (
                          <span className="block text-[11px] font-medium text-[#64748B]">
                            Played as {item.teamNameUsed}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <DivisionBadge
                          name={item.division.name}
                          tier={item.division.tier}
                          compact
                        />
                      </td>
                      <td className="py-3 px-3 text-right font-black tabular-nums text-[#0A1526]">
                        {st ? `#${st.rank}` : '-'}
                      </td>
                      <td className="py-3 px-3">
                        {postseason.isChamp ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#B45309] text-xs font-extrabold">
                            <Trophy className="w-3 h-3" />
                            <span>Champion</span>
                          </span>
                        ) : postseason.label !== '-' ? (
                          <span className="text-xs font-bold text-[#334155]">
                            {postseason.label}
                          </span>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right text-xs font-semibold text-[#475569] tabular-nums">
                        {st ? st.gp : '-'}
                      </td>
                      <td className="py-3 px-3 text-right text-xs font-semibold text-[#475569] tabular-nums whitespace-nowrap">
                        {st ? `${st.wins}-${st.draws}-${st.losses}` : '-'}
                      </td>
                      <td
                        className={`py-3 px-3 text-right text-xs font-extrabold tabular-nums ${
                          st && st.gd > 0
                            ? 'text-[#059669]'
                            : st && st.gd < 0
                              ? 'text-[#E11D48]'
                              : 'text-[#64748B]'
                        }`}
                      >
                        {st ? (st.gd > 0 ? `+${st.gd}` : st.gd) : '-'}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-black tabular-nums text-[#0A1526]">
                        {st ? st.points : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Redesigned Broadcast Match Ledger */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
            Match Log
          </h2>
          <select
            aria-label="Filter matches by season"
            value={matchSeasonFilter}
            onChange={(e) => setMatchSeasonFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#D5DFEC] text-xs font-extrabold text-[#0A1526] focus:outline-none focus:border-[#059669] cursor-pointer self-start sm:self-auto"
          >
            <option value="all">Recent Matches (up to 40)</option>
            {profile.seasonHistory.map((sh) => (
              <option key={sh.season.id} value={sh.season.id}>
                {sh.season.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-4">
          {groupedMatches.map((group) => (
            <div
              key={group.seasonId}
              className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md"
            >
              <div className="px-4 sm:px-5 py-2.5 bg-[#0F1E36] text-white flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider">
                  {group.seasonName}
                </span>
                <span className="text-xs font-bold text-[#94A3B8] tabular-nums">
                  {group.matches.length} {group.matches.length === 1 ? 'match' : 'matches'}
                </span>
              </div>

              <div className="divide-y divide-[#F1F5F9]">
                {group.matches.map((m) => {
                  const isHome = knownNames.has(normalizeName(m.homeTeam));
                  const opponent = isHome ? m.awayTeam : m.homeTeam;
                  const oppId = resolveTeamId(teamLookup, opponent);
                  const oppColor = resolveTeamColor(teamLookup, opponent, m.seasonId);
                  const isFinal =
                    m.status === 'final' && m.homeScore !== null && m.awayScore !== null;
                  const hasPk = m.homePk !== null && m.awayPk !== null;

                  const teamScore = isHome ? m.homeScore : m.awayScore;
                  const oppScore = isHome ? m.awayScore : m.homeScore;
                  const teamPk = isHome ? m.homePk : m.awayPk;
                  const oppPk = isHome ? m.awayPk : m.homePk;

                  let outcome: 'W' | 'D' | 'L' | 'S' = 'S';
                  if (isFinal && teamScore !== null && oppScore !== null) {
                    if (teamScore > oppScore) outcome = 'W';
                    else if (teamScore < oppScore) outcome = 'L';
                    else if (hasPk && teamPk !== null && oppPk !== null) {
                      outcome = teamPk > oppPk ? 'W' : 'L';
                    } else {
                      outcome = 'D';
                    }
                  }

                  const stageLabel =
                    m.stage === 'playoff'
                      ? m.round || 'Playoff'
                      : m.gameweek > 0
                        ? `GW ${m.gameweek}`
                        : 'Regular';

                  return (
                    <div
                      key={m.id}
                      className="px-4 sm:px-5 py-3 grid grid-cols-[36px_1fr_auto] sm:grid-cols-[36px_100px_1fr_92px_84px] items-center gap-3 hover:bg-[#F8FAFC] transition-colors"
                    >
                      {/* W / D / L Pill */}
                      <div>
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-black inline-flex items-center justify-center ${
                            outcome === 'W'
                              ? 'bg-[#059669] text-white'
                              : outcome === 'L'
                                ? 'bg-[#E11D48] text-white'
                                : outcome === 'D'
                                  ? 'bg-[#64748B] text-white'
                                  : 'bg-[#EEF2F6] text-[#475569]'
                          }`}
                        >
                          {outcome === 'S' ? '-' : outcome}
                        </span>
                      </div>

                      {/* Date (desktop col) */}
                      <div className="hidden sm:block text-xs font-semibold text-[#64748B] tabular-nums">
                        {formatShortDate(m.date)}
                      </div>

                      {/* Opponent & mobile date */}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-bold uppercase text-[#94A3B8] w-4 shrink-0">
                            {isHome ? 'vs' : '@'}
                          </span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#CBD5E1]"
                            style={{ backgroundColor: oppColor }}
                          />
                          <button
                            type="button"
                            disabled={!oppId}
                            onClick={() => oppId && navigateTo(teamHash(oppId))}
                            className={`text-sm font-extrabold text-[#0A1526] truncate text-left ${
                              oppId ? 'hover:text-[#059669] cursor-pointer' : ''
                            }`}
                          >
                            {opponent}
                          </button>
                        </div>
                        <div className="sm:hidden text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                          {formatShortDate(m.date)} · {stageLabel}
                        </div>
                      </div>

                      {/* Score */}
                      <div className="text-right tabular-nums">
                        {isFinal ? (
                          <div>
                            <span className="text-base font-black text-[#0A1526]">
                              {teamScore} - {oppScore}
                            </span>
                            {hasPk && (
                              <span className="block text-[10px] font-extrabold text-[#059669]">
                                PK {teamPk}-{oppPk}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-[#64748B]">Scheduled</span>
                        )}
                      </div>

                      {/* Stage / GW (desktop col) */}
                      <div className="hidden sm:flex justify-end">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            m.stage === 'playoff'
                              ? 'bg-[#FEF3C7] text-[#B45309]'
                              : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {stageLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
