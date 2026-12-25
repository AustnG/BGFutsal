import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calendar,
  CalendarPlus,
  Flame,
  Shield,
  Star,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import { LeagueDatabase, Season } from '../types/league';
import { buildMatchesIcs, downloadIcsFile } from '../utils/calendar';
import { formatShortDate } from '../utils/dateTime';
import { BASE_ELO, LeagueEloData } from '../utils/elo';
import {
  computeTiedRanks,
  formatCleanHonorStat,
  formatHonorRecipient,
  formatRankBadge,
  getAwardDisplayTitle,
  getHonorRank,
  isPrimaryHonor,
} from '../utils/honors';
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
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
  starredTeam: string | null;
  onToggleStarTeam: (teamName: string) => void;
  eloData: LeagueEloData;
}

export const TeamProfilePage: React.FC<TeamProfilePageProps> = ({
  teamId,
  db,
  currentSeason,
  teamLookup,
  starredTeam,
  onToggleStarTeam,
  eloData,
}) => {
  const profile = useMemo(
    () => computeTeamProfile(db, teamLookup, teamId),
    [db, teamLookup, teamId]
  );

  // Deduplicated seasons this club played in, ordered newest first
  const seasonOptions = useMemo(() => {
    if (!profile) return [];
    const seen = new Set<string>();
    return profile.seasonHistory.filter((sh) => {
      if (seen.has(sh.season.id)) return false;
      seen.add(sh.season.id);
      return true;
    });
  }, [profile]);

  const defaultSeasonId = useMemo(() => {
    if (seasonOptions.length === 0) return 'all';
    if (currentSeason && seasonOptions.some((sh) => sh.season.id === currentSeason.id)) {
      return currentSeason.id;
    }
    return seasonOptions[0].season.id;
  }, [seasonOptions, currentSeason]);

  const [selectedSeason, setSelectedSeason] = useState<string>(defaultSeasonId);
  const [hoveredEloIdx, setHoveredEloIdx] = useState<number | null>(null);
  const [showAllMatches, setShowAllMatches] = useState<boolean>(false);

  // Keep selectedSeason valid if data syncs asynchronously after mount
  useEffect(() => {
    if (
      selectedSeason !== 'all' &&
      seasonOptions.length > 0 &&
      !seasonOptions.some((sh) => sh.season.id === selectedSeason)
    ) {
      setSelectedSeason(defaultSeasonId);
    }
  }, [selectedSeason, seasonOptions, defaultSeasonId]);

  useEffect(() => {
    setHoveredEloIdx(null);
    setShowAllMatches(false);
  }, [selectedSeason]);

  const isAllTime = selectedSeason === 'all';

  const selectedSeasonRecord = useMemo(() => {
    if (!profile || isAllTime) return null;
    return profile.seasonHistory.find((sh) => sh.season.id === selectedSeason) || null;
  }, [profile, isAllTime, selectedSeason]);

  const teamElo = useMemo(() => {
    if (!profile) return null;
    return (
      eloData.byTeamKey.get(profile.team.id) ||
      eloData.byTeamKey.get(normalizeName(profile.team.name)) ||
      null
    );
  }, [profile, eloData.byTeamKey]);

  const selectedSeasonEloSnap = useMemo(() => {
    if (!profile || !selectedSeasonRecord) return null;
    return (
      eloData.bySeasonDivTeam.get(
        `${selectedSeasonRecord.season.id}::${selectedSeasonRecord.division.id}::${profile.team.id}`
      ) ||
      eloData.bySeasonDivTeam.get(
        `${selectedSeasonRecord.season.id}::${selectedSeasonRecord.division.id}::${normalizeName(profile.team.name)}`
      ) ||
      null
    );
  }, [profile, selectedSeasonRecord, eloData.bySeasonDivTeam]);

  const knownNames = useMemo(() => {
    if (!profile) return new Set<string>();
    const set = new Set<string>([normalizeName(profile.team.name)]);
    profile.team.formerNames.forEach((n) => set.add(normalizeName(n)));
    profile.seasonHistory.forEach((sh) => set.add(normalizeName(sh.teamNameUsed)));
    return set;
  }, [profile]);

  const scopedMatches = useMemo(() => {
    if (!profile) return [];
    if (isAllTime) return profile.matches;
    return profile.matches.filter((m) => m.seasonId === selectedSeason);
  }, [profile, isAllTime, selectedSeason]);

  const tiedRanksByRace = useMemo(() => {
    const grouped = new Map<string, typeof db.honors>();
    for (const h of db.honors) {
      if (!h.divisionId || !h.awardType) continue;
      const key = `${h.divisionId}::${h.awardType}`;
      const list = grouped.get(key) ?? [];
      list.push(h);
      grouped.set(key, list);
    }
    const result = new Map<string, Set<number>>();
    for (const [key, list] of grouped.entries()) {
      result.set(key, computeTiedRanks(list));
    }
    return result;
  }, [db.honors]);

  const scopedHonors = useMemo(() => {
    if (!profile) return [];
    const base = isAllTime
      ? profile.honors
      : profile.honors.filter((h) => h.seasonId === selectedSeason);
    const seasonOrder = new Map(db.seasons.map((s, idx) => [s.id, idx]));
    const awardWeight = (awardType: string) =>
      awardType === 'division_winner' ? 0 : awardType === 'golden_boot' ? 1 : 2;
    return [...base].sort((a, b) => {
      const primaryDiff = (isPrimaryHonor(a) ? 0 : 1) - (isPrimaryHonor(b) ? 0 : 1);
      if (primaryDiff !== 0) return primaryDiff;
      const seasonDiff = (seasonOrder.get(b.seasonId) ?? 0) - (seasonOrder.get(a.seasonId) ?? 0);
      if (seasonDiff !== 0) return seasonDiff;
      const rankDiff = getHonorRank(a) - getHonorRank(b);
      if (rankDiff !== 0) return rankDiff;
      return awardWeight(a.awardType) - awardWeight(b.awardType);
    });
  }, [profile, isAllTime, selectedSeason, db.seasons]);

  const scopedEloHistory = useMemo(() => {
    if (!teamElo) return [];
    if (isAllTime) return teamElo.history;
    return teamElo.history.filter((pt) => pt.seasonId === selectedSeason);
  }, [teamElo, isAllTime, selectedSeason]);

  // Compute rich club statistical profile, scoped record, and head-to-head rivalries from scoped matches
  const clubInsights = useMemo(() => {
    if (!profile) return null;
    const finals = [...scopedMatches]
      .filter((m) => m.status === 'final' && m.homeScore !== null && m.awayScore !== null)
      .reverse(); // chronological oldest -> newest

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let gf = 0;
    let ga = 0;
    let cleanSheets = 0;
    let oneGoalWins = 0;
    let oneGoalLosses = 0;
    let curStreak = 0;
    let bestStreak = 0;
    let playoffWins = 0;
    let playoffLosses = 0;
    let biggestWin: { margin: number; score: string; opp: string; season: string } | null = null;

    const rivalsMap = new Map<
      string,
      { name: string; id: string | null; color: string; gp: number; w: number; d: number; l: number; gf: number; ga: number }
    >();

    for (const m of finals) {
      const isHome = knownNames.has(normalizeName(m.homeTeam));
      const myGoals = isHome ? m.homeScore! : m.awayScore!;
      const oppGoals = isHome ? m.awayScore! : m.homeScore!;
      const oppRaw = isHome ? m.awayTeam : m.homeTeam;
      const oppId = resolveTeamId(teamLookup, oppRaw);
      const oppName = oppId ? teamLookup.byId.get(oppId)?.name || oppRaw : oppRaw;
      const oppKey = oppId || normalizeName(oppRaw);

      const isMutualForfeit = m.forfeit === 'both';

      if (!isMutualForfeit) {
        gf += myGoals;
        ga += oppGoals;
        if (oppGoals === 0) cleanSheets += 1;
      }

      const margin = myGoals - oppGoals;
      if (isMutualForfeit) losses += 1;
      else if (margin > 0) wins += 1;
      else if (margin < 0) losses += 1;
      else draws += 1;

      let won = !isMutualForfeit && margin > 0;
      let lost = isMutualForfeit || margin < 0;
      if (!isMutualForfeit && margin === 0 && m.homePk !== null && m.awayPk !== null) {
        const myPk = isHome ? m.homePk : m.awayPk;
        const oppPk = isHome ? m.awayPk : m.homePk;
        if (myPk > oppPk) won = true;
        else if (myPk < oppPk) lost = true;
      }

      if (m.stage === 'playoff') {
        if (won) playoffWins += 1;
        else if (lost) playoffLosses += 1;
      }

      if (!isMutualForfeit && margin > 0) {
        curStreak += 1;
        if (curStreak > bestStreak) bestStreak = curStreak;
        if (margin === 1) oneGoalWins += 1;
        if (!biggestWin || margin > biggestWin.margin) {
          biggestWin = {
            margin,
            score: `${myGoals}-${oppGoals}`,
            opp: oppName,
            season: m.seasonName,
          };
        }
      } else {
        curStreak = 0;
        if (!isMutualForfeit && margin === -1) oneGoalLosses += 1;
      }

      const r = rivalsMap.get(oppKey) || {
        name: oppName,
        id: oppId,
        color: resolveTeamColor(teamLookup, oppName, m.seasonId),
        gp: 0,
        w: 0,
        d: 0,
        l: 0,
        gf: 0,
        ga: 0,
      };
      r.gp += 1;
      if (!isMutualForfeit) {
        r.gf += myGoals;
        r.ga += oppGoals;
      }
      if (isMutualForfeit) r.l += 1;
      else if (margin > 0) r.w += 1;
      else if (margin < 0) r.l += 1;
      else r.d += 1;
      rivalsMap.set(oppKey, r);
    }

    const gp = finals.length;
    const gd = gf - ga;
    const winPct = gp > 0 ? Math.round(((wins + draws * 0.5) / gp) * 1000) / 10 : 0;
    const topRivals = Array.from(rivalsMap.values())
      .sort((a, b) => b.gp - a.gp || b.w - a.w)
      .slice(0, 6);

    return {
      gp,
      wins,
      draws,
      losses,
      gf,
      ga,
      gd,
      winPct,
      gpg: gp > 0 ? gf / gp : 0,
      gapg: gp > 0 ? ga / gp : 0,
      cleanSheets,
      oneGoalWins,
      oneGoalLosses,
      bestStreak,
      biggestWin,
      playoffWins,
      playoffLosses,
      topRivals,
    };
  }, [profile, scopedMatches, knownNames, teamLookup]);

  const visibleMatches = useMemo(() => {
    if (!isAllTime || showAllMatches) return scopedMatches;
    return scopedMatches.slice(0, 40);
  }, [isAllTime, showAllMatches, scopedMatches]);

  // Group match log cleanly by Season
  const groupedMatches = useMemo(() => {
    const groups: { seasonId: string; seasonName: string; matches: typeof visibleMatches }[] = [];
    const byId = new Map<string, { seasonId: string; seasonName: string; matches: typeof visibleMatches }>();
    for (const m of visibleMatches) {
      let g = byId.get(m.seasonId);
      if (!g) {
        g = { seasonId: m.seasonId, seasonName: m.seasonName, matches: [] };
        byId.set(m.seasonId, g);
        groups.push(g);
      }
      g.matches.push(m);
    }
    return groups;
  }, [visibleMatches]);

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

  const scopeLabel = isAllTime
    ? 'All-Time'
    : selectedSeasonRecord?.season.name || 'Season';

  const latestSeasonName = seasonOptions[0]?.season.name || null;

  const scopedWins = clubInsights?.wins ?? 0;
  const scopedDraws = clubInsights?.draws ?? 0;
  const scopedLosses = clubInsights?.losses ?? 0;
  const scopedGp = clubInsights?.gp ?? 0;
  const scopedGd = clubInsights?.gd ?? 0;
  const scopedGf = clubInsights?.gf ?? 0;
  const scopedGa = clubInsights?.ga ?? 0;
  const scopedWinPct = clubInsights?.winPct ?? 0;

  const statItems = (() => {
    if (isAllTime || !selectedSeasonRecord) {
      return [
        { label: 'Seasons', value: String(profile.seasonsPlayed), sub: '' },
        {
          label: 'All-Time Record',
          value: `${scopedWins}-${scopedDraws}-${scopedLosses}`,
          sub: `${scopedGp} ${scopedGp === 1 ? 'match' : 'matches'}`,
        },
        { label: 'Win Rate', value: scopedGp > 0 ? `${scopedWinPct}%` : '-', sub: '' },
        {
          label: 'Goal Diff',
          value: scopedGp > 0 ? (scopedGd > 0 ? `+${scopedGd}` : String(scopedGd)) : '-',
          sub: scopedGp > 0 ? `${scopedGf} GF / ${scopedGa} GA` : '',
        },
        { label: 'Titles', value: String(profile.championships), sub: '' },
        {
          label: 'Current Elo',
          value: String(teamElo?.currentElo ?? BASE_ELO),
          sub: teamElo ? `Peak ${teamElo.peakElo}` : 'Base 1500',
        },
      ];
    }

    const st = selectedSeasonRecord.standing;
    const wonTitle = selectedSeasonRecord.honors.some(
      (h) => h.awardType === 'division_winner' && isPrimaryHonor(h)
    );
    const primaryAwardsCount = selectedSeasonRecord.honors.filter(isPrimaryHonor).length;
    const runnerUpCount = selectedSeasonRecord.honors.length - primaryAwardsCount;
    const postseason = getPostseasonOutcome(selectedSeasonRecord.division.id, wonTitle);
    const isViewingCurrent = selectedSeasonRecord.season.id === currentSeason?.id;
    const postseasonValue =
      postseason.label !== '-'
        ? postseason.label
        : isViewingCurrent
          ? 'In Progress'
          : '-';

    const honorSubLabel =
      primaryAwardsCount > 0 && runnerUpCount > 0
        ? `${primaryAwardsCount} ${primaryAwardsCount === 1 ? 'award' : 'awards'} · ${runnerUpCount} runner-up`
        : primaryAwardsCount > 0
          ? `${primaryAwardsCount} ${primaryAwardsCount === 1 ? 'award' : 'awards'}`
          : runnerUpCount > 0
            ? `${runnerUpCount} ${runnerUpCount === 1 ? 'runner-up' : 'runners-up'}`
            : '';

    return [
      {
        label: isViewingCurrent ? 'Standing' : 'Reg. Finish',
        value: st ? `#${st.rank}` : '-',
        sub: st
          ? `${st.points} pts · ${selectedSeasonRecord.division.name}`
          : selectedSeasonRecord.division.name,
      },
      {
        label: 'Season Record',
        value: `${scopedWins}-${scopedDraws}-${scopedLosses}`,
        sub: `${scopedGp} ${scopedGp === 1 ? 'match' : 'matches'}`,
      },
      {
        label: 'Win Rate',
        value: scopedGp > 0 ? `${scopedWinPct}%` : '-',
        sub: '',
      },
      {
        label: 'Goal Diff',
        value: scopedGp > 0 ? (scopedGd > 0 ? `+${scopedGd}` : String(scopedGd)) : '-',
        sub: scopedGp > 0 ? `${scopedGf} GF / ${scopedGa} GA` : '',
      },
      {
        label: 'Postseason',
        value: postseasonValue,
        sub: honorSubLabel,
      },
      {
        label: 'Season Elo',
        value: String(selectedSeasonEloSnap?.endElo ?? teamElo?.currentElo ?? BASE_ELO),
        sub: selectedSeasonEloSnap
          ? `${selectedSeasonEloSnap.delta >= 0 ? `+${selectedSeasonEloSnap.delta}` : selectedSeasonEloSnap.delta} in season`
          : 'No reg. matches',
      },
    ];
  })();

  const monogram = (() => {
    const words = profile.team.name
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (words.length === 0) return 'BG';
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    if (words.length === 2) return (words[0][0] + words[1].slice(0, 2)).toUpperCase();
    return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  })();

  const isLightKit = (() => {
    const clean = profile.color.replace('#', '').trim();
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
  })();

  return (
    <div className="space-y-8">
      <div>
        <button
          type="button"
          onClick={() => navigateTo(PAGE_TO_HASH.teams)}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#475569] hover:text-[#059669] transition-colors cursor-pointer mb-3.5"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All Teams</span>
        </button>

        {/* Full-Width Club Kit Hero Banner */}
        <div className="bg-[#0A1526] text-white border border-[#1E3252] rounded-2xl overflow-hidden shadow-lg">
          <div
            className="relative px-5 sm:px-7 py-6 overflow-hidden border-b border-white/10"
            style={{ backgroundColor: isLightKit ? '#0F1E36' : profile.color }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#0A1526]/70 via-[#0A1526]/35 to-[#0A1526]/20 pointer-events-none" />
            <div
              className="absolute -right-4 -bottom-8 text-8xl font-black tracking-tighter select-none pointer-events-none opacity-15 text-white"
              aria-hidden="true"
            >
              {monogram}
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-lg font-black tracking-tight shrink-0 shadow-md border-2 border-white/90"
                  style={{
                    backgroundColor: profile.color,
                    color: isLightKit ? '#0A1526' : '#FFFFFF',
                  }}
                >
                  {monogram}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white drop-shadow-2xs">
                      {profile.team.name}
                    </h1>
                    {selectedSeasonRecord ? (
                      <DivisionBadge
                        name={selectedSeasonRecord.division.name}
                        tier={selectedSeasonRecord.division.tier}
                      />
                    ) : (
                      profile.currentDivisionName && (
                        <DivisionBadge name={profile.currentDivisionName} />
                      )
                    )}
                    {!profile.isActiveCurrentSeason && currentSeason && (
                      <span className="px-2 py-0.5 rounded-md bg-black/40 border border-white/20 text-[11px] font-bold text-white/90">
                        {latestSeasonName ? `Last active ${latestSeasonName}` : 'Past Club'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-white/85 mt-1">
                    {foundedSeasonName && <span>Founded {foundedSeasonName}</span>}
                    {selectedSeasonRecord &&
                      selectedSeasonRecord.teamNameUsed.toLowerCase() !==
                        profile.team.name.toLowerCase() && (
                        <span>Played as {selectedSeasonRecord.teamNameUsed}</span>
                      )}
                    {profile.team.formerNames.length > 0 && (
                      <span>Formerly: {profile.team.formerNames.join(', ')}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {seasonOptions.length > 0 && (
                  <div className="relative inline-flex items-center">
                    <Calendar className="w-3.5 h-3.5 text-[#34D399] absolute left-3 pointer-events-none" />
                    <select
                      aria-label="Filter team stats by season"
                      value={selectedSeason}
                      onChange={(e) => setSelectedSeason(e.target.value)}
                      className="pl-8 pr-3.5 py-2 rounded-xl bg-[#0A1526]/80 border border-white/25 text-xs font-extrabold text-white focus:outline-none focus:border-[#10B981] hover:bg-[#0A1526] transition-colors cursor-pointer"
                    >
                      <option value="all" className="bg-[#0A1526] text-white">
                        All-Time ({profile.seasonsPlayed}{' '}
                        {profile.seasonsPlayed === 1 ? 'Season' : 'Seasons'})
                      </option>
                      {seasonOptions.map((sh) => (
                        <option
                          key={sh.season.id}
                          value={sh.season.id}
                          className="bg-[#0A1526] text-white"
                        >
                          {sh.season.name}
                          {sh.season.id === currentSeason?.id ? ' (Current)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {scopedMatches.some((m) => Boolean(m.date)) && (
                  <button
                    type="button"
                    onClick={() => {
                      const divMap = new Map(db.divisions.map((d) => [d.id, d]));
                      const ics = buildMatchesIcs(
                        scopedMatches.filter((m) => Boolean(m.date)),
                        `${profile.team.name} (${scopeLabel})`,
                        divMap
                      );
                      if (!ics) return;
                      const slug = profile.team.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                      downloadIcsFile(`bgfutsal-${slug}.ics`, ics);
                    }}
                    title="Download this club's match schedule as an .ics calendar file"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border bg-black/35 border-white/25 text-white hover:bg-black/55 transition-colors cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[#34D399]" />
                    <span className="hidden sm:inline">Calendar</span>
                    <span className="sm:hidden">.ics</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleStarTeam(profile.team.name)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                    isStarred
                      ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                      : 'bg-black/35 border-white/25 text-white hover:bg-black/55'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${isStarred ? 'fill-current' : ''}`} />
                  <span>{isStarred ? 'Starred Team' : 'Star Team'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {profile.team.notes && (
              <p className="text-sm text-[#CBD5E1]">{profile.team.notes}</p>
            )}

            {/* Scoped KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {statItems.map((s, idx) => (
                <div
                  key={s.label}
                  className={`p-3 rounded-xl bg-[#12223C] border border-white/10 border-t-2 ${
                    idx % 2 === 0 ? 'border-t-[#10B981]' : 'border-t-[#3B82F6]'
                  }`}
                >
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                    {s.label}
                  </span>
                  <span className="block text-lg font-black tabular-nums mt-0.5 text-white">
                    {s.value}
                  </span>
                  {s.sub && (
                    <span className="block text-[10px] font-bold text-[#34D399] tabular-nums">
                      {s.sub}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Honors & Trophies */}
      {scopedHonors.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
              Honors &amp; Awards
            </h2>
            <span className="text-xs font-bold text-[#64748B]">{scopeLabel}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scopedHonors.map((h) => {
              const rank = getHonorRank(h);
              const primary = isPrimaryHonor(h);
              const raceTiedRanks = tiedRanksByRace.get(`${h.divisionId}::${h.awardType}`);
              const isTied = Boolean(raceTiedRanks?.has(rank));
              const awardTitle = getAwardDisplayTitle(h, isTied);
              const cleanStat = formatCleanHonorStat(h.statDetail);
              const recipientLabel = formatHonorRecipient(h);

              const borderClass = !primary
                ? 'border-t-[#64748B]'
                : h.awardType === 'division_winner'
                  ? 'border-t-[#F59E0B]'
                  : h.awardType === 'golden_boot'
                    ? 'border-t-[#10B981]'
                    : 'border-t-[#3B82F6]';

              const iconBgClass = !primary
                ? 'bg-[#1E3252] text-[#CBD5E1] border border-[#334E7B]'
                : h.awardType === 'division_winner'
                  ? 'bg-[#F59E0B] text-[#0A1526]'
                  : h.awardType === 'golden_boot'
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#1E40AF] text-white';

              return (
                <div
                  key={h.id}
                  className={`${
                    primary
                      ? 'bg-[#0F1E36] border-[#263E66]'
                      : 'bg-[#13233E]/95 border-[#2A426A]'
                  } text-white border border-t-4 rounded-xl p-4 flex items-start gap-3 shadow-sm ${borderClass}`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${iconBgClass}`}
                  >
                    {h.awardType === 'division_winner' ? (
                      <Trophy className="w-4 h-4" />
                    ) : h.awardType === 'golden_glove' ? (
                      <Shield className="w-4 h-4" />
                    ) : (
                      <Award className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`block text-[11px] font-extrabold truncate ${
                          primary ? 'text-[#34D399]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {h.seasonName} ({h.divisionName})
                      </span>
                      {!primary && (
                        <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-[10px] font-black text-[#E2E8F0] tabular-nums shrink-0">
                          {formatRankBadge(rank, isTied)}
                        </span>
                      )}
                    </div>
                    <span className="block text-sm font-black text-white truncate">
                      {h.awardType === 'division_winner'
                        ? awardTitle
                        : `${awardTitle}: ${recipientLabel}`}
                    </span>
                    {cleanStat && (
                      <span className="block text-xs text-[#94A3B8] truncate tabular-nums">
                        {cleanStat}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Club Performance Profile */}
      {clubInsights && clubInsights.gp > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
              Club Performance Profile
            </h2>
            <span className="text-xs font-bold text-[#64748B]">{scopeLabel}</span>
          </div>

          {/* 4-Column Compact Career Stat Strip */}
          <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E2E8F0]">
              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Scoring vs. Defense</span>
                </div>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {clubInsights.gpg.toFixed(2)}{' '}
                  <span className="text-xs font-bold text-[#64748B]">GF</span> /{' '}
                  {clubInsights.gapg.toFixed(2)}{' '}
                  <span className="text-xs font-bold text-[#64748B]">GA</span>
                </div>
                <div className="text-xs font-semibold text-[#64748B] tabular-nums">
                  Per match across {clubInsights.gp}{' '}
                  {clubInsights.gp === 1 ? 'completed match' : 'completed matches'}
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#1E40AF]">
                  <Target className="w-3.5 h-3.5" />
                  <span>Clutch &amp; Streaks</span>
                </div>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {clubInsights.oneGoalWins}-{clubInsights.oneGoalLosses}{' '}
                  <span className="text-xs font-bold text-[#64748B]">in 1-goal gms</span>
                </div>
                <div className="text-xs font-semibold text-[#64748B] tabular-nums">
                  Best win streak: {clubInsights.bestStreak} straight
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#059669]">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Biggest Win &amp; Shutouts</span>
                </div>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {clubInsights.biggestWin ? clubInsights.biggestWin.score : '-'}
                </div>
                <div className="text-xs font-semibold text-[#64748B] space-y-0.5">
                  {clubInsights.biggestWin && (
                    <span className="block truncate">vs {clubInsights.biggestWin.opp}</span>
                  )}
                  <span className="block tabular-nums text-[11px] text-[#059669] font-bold">
                    {clubInsights.cleanSheets}{' '}
                    {clubInsights.cleanSheets === 1 ? 'shutout' : 'shutouts'}
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#B45309]">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Postseason Record</span>
                </div>
                <div className="text-lg font-black text-[#0A1526] tabular-nums">
                  {clubInsights.playoffWins + clubInsights.playoffLosses > 0
                    ? `${clubInsights.playoffWins}W - ${clubInsights.playoffLosses}L`
                    : '0 Games'}
                </div>
                <div className="text-xs font-semibold text-[#64748B] tabular-nums">
                  {clubInsights.playoffWins + clubInsights.playoffLosses > 0
                    ? `${Math.round(
                        (clubInsights.playoffWins /
                          (clubInsights.playoffWins + clubInsights.playoffLosses)) *
                          100
                      )}% playoff win rate`
                    : 'No knockout appearances recorded'}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Season-by-Season History (Balanced Column Widths, No Header/Cell Wrapping) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
            Season-by-Season History
          </h2>
          {seasonOptions.length > 1 && (
            <div className="flex items-center gap-2">
              {!isAllTime ? (
                <button
                  type="button"
                  onClick={() => setSelectedSeason('all')}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#D5DFEC] hover:border-[#059669] text-xs font-extrabold text-[#0A1526] hover:text-[#059669] transition-colors cursor-pointer"
                >
                  View All-Time
                </button>
              ) : (
                <span className="text-xs font-semibold text-[#64748B]">
                  Click any season to filter
                </span>
              )}
            </div>
          )}
        </div>
        <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#0F1E36] text-[11px] font-extrabold uppercase tracking-wider text-[#CBD5E1] whitespace-nowrap">
                  <th className="py-3 pl-5 pr-3 w-[18%] sticky left-0 z-10 bg-[#0F1E36] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.25)]">
                    Season
                  </th>
                  <th className="py-3 px-3 w-[12%]">Division</th>
                  <th className="py-3 px-3 text-center w-[11%]">Reg. Finish</th>
                  <th className="py-3 px-3 w-[15%]">Postseason</th>
                  <th className="py-3 px-2.5 text-center w-[7%]">GP</th>
                  <th className="py-3 px-3 text-center w-[12%]">W-D-L</th>
                  <th className="py-3 px-2.5 text-right w-[7%]">GD</th>
                  <th className="py-3 px-2.5 text-right w-[7%]">PTS</th>
                  <th className="py-3 pl-3 pr-5 text-right w-[11%]">Elo (Delta)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {profile.seasonHistory.map((item, idx) => {
                  const st = item.standing;
                  const wonTitle = item.honors.some(
                    (h) => h.awardType === 'division_winner' && isPrimaryHonor(h)
                  );
                  const postseason = getPostseasonOutcome(item.division.id, wonTitle);
                  const seasonEloSnap =
                    eloData.bySeasonDivTeam.get(
                      `${item.season.id}::${item.division.id}::${profile.team.id}`
                    ) ||
                    eloData.bySeasonDivTeam.get(
                      `${item.season.id}::${item.division.id}::${normalizeName(profile.team.name)}`
                    );
                  const isRowSelected = !isAllTime && selectedSeason === item.season.id;
                  return (
                    <tr
                      key={`${item.season.id}-${item.division.id}`}
                      onClick={() => setSelectedSeason(item.season.id)}
                      className={`cursor-pointer transition-colors ${
                        isRowSelected
                          ? 'bg-[#ECFDF5] border-l-4 border-l-[#059669]'
                          : idx % 2 === 1
                            ? 'bg-[#F8FAFC] hover:bg-[#F1F5F9]'
                            : 'bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td
                        className={`py-3 pl-5 pr-3 font-extrabold text-[#0A1526] whitespace-nowrap sticky left-0 z-10 shadow-[2px_0_4px_-2px_rgba(10,21,38,0.08)] ${
                          isRowSelected
                            ? 'bg-[#ECFDF5]'
                            : idx % 2 === 1
                              ? 'bg-[#F8FAFC]'
                              : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span>{item.season.name}</span>
                          {isRowSelected && (
                            <span className="px-1.5 py-0.5 rounded bg-[#059669] text-white text-[9px] font-black uppercase tracking-wider">
                              Viewing
                            </span>
                          )}
                        </div>
                        {item.teamNameUsed.toLowerCase() !==
                          profile.team.name.toLowerCase() && (
                          <span className="block text-[11px] font-medium text-[#64748B]">
                            Played as {item.teamNameUsed}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <DivisionBadge
                          name={item.division.name}
                          tier={item.division.tier}
                          compact
                        />
                      </td>
                      <td className="py-3 px-3 text-center font-black tabular-nums text-[#0A1526] whitespace-nowrap">
                        {st ? `#${st.rank}` : '-'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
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
                      <td className="py-3 px-2.5 text-center text-xs font-semibold text-[#475569] tabular-nums whitespace-nowrap">
                        {st ? st.gp : '-'}
                      </td>
                      <td className="py-3 px-3 text-center text-xs font-semibold text-[#475569] tabular-nums whitespace-nowrap">
                        {st ? `${st.wins}-${st.draws}-${st.losses}` : '-'}
                      </td>
                      <td
                        className={`py-3 px-2.5 text-right text-xs font-extrabold tabular-nums whitespace-nowrap ${
                          st && st.gd > 0
                            ? 'text-[#059669]'
                            : st && st.gd < 0
                              ? 'text-[#E11D48]'
                              : 'text-[#64748B]'
                        }`}
                      >
                        {st ? (st.gd > 0 ? `+${st.gd}` : st.gd) : '-'}
                      </td>
                      <td className="py-3 px-2.5 text-right font-black tabular-nums text-[#0A1526] whitespace-nowrap">
                        {st ? st.points : '-'}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right text-xs font-bold tabular-nums whitespace-nowrap">
                        {seasonEloSnap ? (
                          <>
                            <span className="text-[#0A1526]">{seasonEloSnap.endElo}</span>{' '}
                            <span
                              className={
                                seasonEloSnap.delta > 0
                                  ? 'text-[#059669]'
                                  : seasonEloSnap.delta < 0
                                    ? 'text-[#E11D48]'
                                    : 'text-[#64748B]'
                              }
                            >
                              ({seasonEloSnap.delta >= 0 ? `+${seasonEloSnap.delta}` : seasonEloSnap.delta})
                            </span>
                          </>
                        ) : (
                          <span className="text-[#94A3B8]">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Scoped Elo Trajectory Chart */}
      {teamElo && scopedEloHistory.length > 0 && (() => {
        const pts = scopedEloHistory;
        const W = 740;
        const H = 210;
        const pL = 48;
        const pR = 20;
        const pT = 20;
        const pB = 34;
        const pW = W - pL - pR;
        const pH = H - pT - pB;
        const vals = pts.map((p) => p.eloAfter);
        const minV = Math.min(1440, ...vals) - 20;
        const maxV = Math.max(1560, ...vals) + 20;
        const range = Math.max(40, maxV - minV);
        const sx = (i: number) =>
          pts.length === 1 ? pL + pW / 2 : pL + (i / (pts.length - 1)) * pW;
        const sy = (v: number) => pT + pH - ((v - minV) / range) * pH;
        const polyPts = pts.map((p, i) => `${sx(i).toFixed(1)},${sy(p.eloAfter).toFixed(1)}`).join(' ');
        const areaPts = `${sx(0).toFixed(1)},${(pT + pH).toFixed(1)} ${polyPts} ${sx(pts.length - 1).toFixed(1)},${(pT + pH).toFixed(1)}`;
        const seasonMarkers: { idx: number; label: string }[] = [];
        pts.forEach((p, i) => {
          if (i === 0 || pts[i - 1].seasonId !== p.seasonId) {
            seasonMarkers.push({ idx: i, label: p.seasonName });
          }
        });
        const hovered = hoveredEloIdx !== null ? pts[hoveredEloIdx] : null;
        const strokeColor = isLightKit ? '#059669' : profile.color;

        return (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
                {isAllTime ? 'All-Time Elo Trajectory' : `${scopeLabel} Elo Trajectory`}
              </h2>
              <span className="text-xs font-semibold text-[#64748B]">
                {isAllTime
                  ? `Peak ${teamElo.peakElo} (${teamElo.peakSeasonName || 'All-Time'}) · ${pts.length} regular-season matches`
                  : selectedSeasonEloSnap
                    ? `Start ${selectedSeasonEloSnap.startElo} to End ${selectedSeasonEloSnap.endElo} (${selectedSeasonEloSnap.delta >= 0 ? `+${selectedSeasonEloSnap.delta}` : selectedSeasonEloSnap.delta}) · ${pts.length} regular-season ${pts.length === 1 ? 'match' : 'matches'}`
                    : `${pts.length} regular-season ${pts.length === 1 ? 'match' : 'matches'}`}
              </span>
            </div>

            <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
              <div className="px-4 py-2.5 bg-[#0F1E36] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-extrabold uppercase tracking-wider text-[11px] text-[#CBD5E1]">
                  Match-by-Match Rating (Base 1500)
                </span>
                {hovered ? (
                  <span className="font-bold text-[#34D399] tabular-nums">
                    {hovered.seasonName} GW{hovered.gameweek} vs {hovered.opponentName} ({hovered.gf}-{hovered.ga} {hovered.result}) · Elo {hovered.eloAfter} ({hovered.eloDelta >= 0 ? `+${hovered.eloDelta}` : hovered.eloDelta})
                  </span>
                ) : (
                  <span className="text-[11px] text-[#94A3B8]">
                    Hover any dot for match breakdown
                  </span>
                )}
              </div>

              <div className="p-4 overflow-x-auto clean-scroll">
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[460px] h-auto">
                  <defs>
                    <linearGradient id="profileEloArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
                      <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  <line
                    x1={pL}
                    y1={sy(1500)}
                    x2={W - pR}
                    y2={sy(1500)}
                    stroke="#94A3B8"
                    strokeDasharray="4,4"
                    strokeWidth="1.2"
                  />
                  <text x={pL - 8} y={sy(1500) + 4} textAnchor="end" fontSize="11" fill="#64748B">
                    1500
                  </text>
                  <text x={pL - 8} y={pT + 6} textAnchor="end" fontSize="11" fill="#64748B">
                    {Math.round(maxV)}
                  </text>
                  <text x={pL - 8} y={pT + pH} textAnchor="end" fontSize="11" fill="#64748B">
                    {Math.round(minV)}
                  </text>

                  {seasonMarkers.map((sm, idx) => (
                    <g key={`${sm.label}-${idx}`}>
                      {idx > 0 && (
                        <line
                          x1={sx(sm.idx)}
                          y1={pT}
                          x2={sx(sm.idx)}
                          y2={pT + pH}
                          stroke="#E2E8F0"
                          strokeDasharray="2,3"
                        />
                      )}
                      <text x={sx(sm.idx) + 3} y={H - 8} fontSize="10" fill="#64748B">
                        {sm.label.replace('20', "'")}
                      </text>
                    </g>
                  ))}

                  <polygon points={areaPts} fill="url(#profileEloArea)" />
                  <polyline
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    points={polyPts}
                  />

                  {pts.map((pt, i) => (
                    <circle
                      key={`${pt.matchId}-${i}`}
                      cx={sx(i)}
                      cy={sy(pt.eloAfter)}
                      r={hoveredEloIdx === i ? 6 : 3.5}
                      fill={
                        pt.result === 'W'
                          ? '#059669'
                          : pt.result === 'L'
                            ? '#E11D48'
                            : '#D97706'
                      }
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                      className="cursor-pointer transition-all"
                      onMouseEnter={() => setHoveredEloIdx(i)}
                      onMouseLeave={() => setHoveredEloIdx(null)}
                    />
                  ))}
                </svg>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Top Head-to-Head Rivalries / Season Opponents */}
      {clubInsights && clubInsights.topRivals.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
            {isAllTime ? 'Top Head-to-Head Rivalries' : `${scopeLabel} Opponents`}
          </h2>
          <div className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-[#0F1E36] text-white flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5 text-[#34D399]" />
                <span>{isAllTime ? 'Most Frequent Opponents' : 'Head-to-Head This Season'}</span>
              </span>
              <span className="text-[10px] font-bold text-[#94A3B8]">Click any club to view profile</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#F1F5F9]">
              {clubInsights.topRivals.map((r) => (
                <button
                  key={r.name}
                  type="button"
                  disabled={!r.id}
                  onClick={() => r.id && navigateTo(teamHash(r.id))}
                  className={`p-3.5 text-left flex items-center justify-between gap-2.5 transition-colors border-b border-[#F1F5F9] ${
                    r.id ? 'hover:bg-[#F8FAFC] cursor-pointer' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#CBD5E1]"
                      style={{ backgroundColor: r.color }}
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-extrabold text-[#0A1526] truncate">
                        {r.name}
                      </span>
                      <span className="block text-[10px] font-semibold text-[#64748B] tabular-nums">
                        {r.gp} {r.gp === 1 ? 'meeting' : 'meetings'} · GF {r.gf}-{r.ga} GA
                      </span>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#F4F7FB] border border-[#E2E8F0] text-xs font-black tabular-nums shrink-0">
                    <span className="text-[#059669]">{r.w}</span>-
                    <span className="text-[#64748B]">{r.d}</span>-
                    <span className="text-[#E11D48]">{r.l}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Redesigned Broadcast Match Ledger */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black tracking-tight text-[#0A1526]">
            Match Log
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#64748B] tabular-nums">
              {scopeLabel} · {scopedMatches.length}{' '}
              {scopedMatches.length === 1 ? 'match' : 'matches'}
            </span>
            {!isAllTime && seasonOptions.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedSeason('all')}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#D5DFEC] hover:border-[#059669] text-xs font-extrabold text-[#0A1526] hover:text-[#059669] transition-colors cursor-pointer"
              >
                All-Time Log
              </button>
            )}
          </div>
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
                  const rawOpponent = isHome ? m.awayTeam : m.homeTeam;
                  const opponent = (rawOpponent || '').trim() || 'TBD';
                  const isOppPlaceholder = !rawOpponent.trim() || opponent.toLowerCase() === 'tbd';
                  const oppId = isOppPlaceholder ? null : resolveTeamId(teamLookup, rawOpponent);
                  const oppColor = resolveTeamColor(teamLookup, rawOpponent, m.seasonId);
                  const isFinal =
                    m.status === 'final' && m.homeScore !== null && m.awayScore !== null;
                  const hasPk = m.homePk !== null && m.awayPk !== null;

                  const teamScore = isHome ? m.homeScore : m.awayScore;
                  const oppScore = isHome ? m.awayScore : m.homeScore;
                  const teamPk = isHome ? m.homePk : m.awayPk;
                  const oppPk = isHome ? m.awayPk : m.homePk;

                  let outcome: 'W' | 'D' | 'L' | 'S' = 'S';
                  if (isFinal && teamScore !== null && oppScore !== null) {
                    if (m.forfeit === 'both') outcome = 'L';
                    else if (teamScore > oppScore) outcome = 'W';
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
                          {!isOppPlaceholder && (
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0 border border-[#CBD5E1]"
                              style={{ backgroundColor: oppColor }}
                            />
                          )}
                          <button
                            type="button"
                            disabled={!oppId || isOppPlaceholder}
                            onClick={() => oppId && navigateTo(teamHash(oppId))}
                            className={`text-sm truncate text-left ${
                              isOppPlaceholder
                                ? 'italic font-medium text-[#94A3B8]'
                                : `font-extrabold text-[#0A1526] ${oppId ? 'hover:text-[#059669] cursor-pointer' : ''}`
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
          {groupedMatches.length === 0 && (
            <div className="bg-white border border-[#D5DFEC] rounded-2xl p-8 text-center text-sm font-semibold text-[#64748B]">
              No matches recorded for {scopeLabel}.
            </div>
          )}
          {isAllTime && !showAllMatches && scopedMatches.length > 40 && (
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllMatches(true)}
                className="px-4 py-2 rounded-xl bg-white border border-[#D5DFEC] hover:border-[#059669] text-xs font-extrabold text-[#0A1526] hover:text-[#059669] transition-colors cursor-pointer shadow-xs"
              >
                Show all {scopedMatches.length} matches
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
