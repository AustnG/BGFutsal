import React, { useEffect, useMemo, useState } from 'react';
import { LeagueDatabase, Season } from '../types/league';
import { LeagueEloData } from '../utils/elo';
import { hasDisplayableHonors } from '../utils/honors';
import { buildBracketModel } from '../utils/playoffs';
import { getHashQueryParams, updateHashQueryParams } from '../utils/router';
import {
  computeDivisionStandings,
  computeRankTrajectory,
  getSeasonsNewestFirst,
  normalizeName,
  TeamLookupIndex,
} from '../utils/standings';
import { ChampionsAwardsSection } from './ChampionsAwardsSection';
import { PlayoffBracket } from './PlayoffBracket';
import { RankProgressionChart } from './RankProgressionChart';
import { StandingsTable } from './StandingsTable';
import { UnifiedSchedule } from './UnifiedSchedule';

interface SchedulePageProps {
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
  starredTeam: string | null;
  onToggleStarTeam: (teamName: string) => void;
  eloData?: LeagueEloData;
}

export const SchedulePage: React.FC<SchedulePageProps> = ({
  db,
  currentSeason,
  teamLookup,
  starredTeam,
  onToggleStarTeam,
  eloData,
}) => {
  const seasons = useMemo(
    () => getSeasonsNewestFirst(db.seasons).filter((s) => s.status !== 'no_data'),
    [db.seasons]
  );

  const initialParams = useMemo(() => getHashQueryParams(), []);

  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(() => {
    const paramSeason = initialParams.get('season');
    if (paramSeason && seasons.some((s) => s.id === paramSeason)) return paramSeason;
    return currentSeason?.id || seasons[0]?.id || '';
  });

  const seasonDivisions = useMemo(
    () =>
      db.divisions
        .filter((d) => d.seasonId === selectedSeasonId)
        .sort((a, b) => a.tier - b.tier),
    [db.divisions, selectedSeasonId]
  );

  const [selectedDivisionId, setSelectedDivisionId] = useState<string>(() => {
    const paramDiv = initialParams.get('div');
    if (paramDiv && seasonDivisions.some((d) => d.id === paramDiv)) return paramDiv;
    return seasonDivisions[0]?.id || '';
  });
  const [tableViewMode, setTableViewMode] = useState<'table' | 'trajectory'>('table');
  const [activeScheduleWeek, setActiveScheduleWeek] = useState<number | 'playoffs' | 'all' | null>(
    () => {
      const gw = initialParams.get('gw');
      if (!gw) return null;
      if (gw === 'playoffs' || gw === 'all') return gw;
      const parsed = Number(gw);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    }
  );

  useEffect(() => {
    if (seasonDivisions.length > 0 && !seasonDivisions.some((d) => d.id === selectedDivisionId)) {
      setSelectedDivisionId(seasonDivisions[0].id);
    }
  }, [seasonDivisions, selectedDivisionId]);

  // Keep shareable URL query params synced with active filters
  useEffect(() => {
    updateHashQueryParams({
      season: selectedSeasonId || null,
      div: selectedDivisionId || null,
      gw: activeScheduleWeek !== null ? String(activeScheduleWeek) : null,
    });
  }, [selectedSeasonId, selectedDivisionId, activeScheduleWeek]);

  const selectedSeason = seasons.find((s) => s.id === selectedSeasonId) || seasons[0];
  const selectedDivision =
    seasonDivisions.find((d) => d.id === selectedDivisionId) || seasonDivisions[0];

  const standings = useMemo(() => {
    if (!selectedDivision) return [];
    return computeDivisionStandings(db, teamLookup, selectedDivision);
  }, [db, teamLookup, selectedDivision]);

  const trajectory = useMemo(() => {
    if (!selectedDivision) return { gameweeks: [], series: [] };
    return computeRankTrajectory(db, teamLookup, selectedDivision);
  }, [db, teamLookup, selectedDivision]);

  const canShowTrajectory = trajectory.gameweeks.length >= 2 && trajectory.series.length > 0;

  const rankChangeByTeam = useMemo(() => {
    const map = new Map<string, number>();
    if (!canShowTrajectory) return map;
    for (const s of trajectory.series) {
      if (s.ranks.length < 2) continue;
      const prevRank = s.ranks[s.ranks.length - 2].rank;
      const lastRank = s.ranks[s.ranks.length - 1].rank;
      map.set(normalizeName(s.teamName), prevRank - lastRank);
    }
    return map;
  }, [canShowTrajectory, trajectory.series]);

  useEffect(() => {
    if (tableViewMode === 'trajectory' && !canShowTrajectory) {
      setTableViewMode('table');
    }
  }, [tableViewMode, canShowTrajectory]);

  const divisionMatches = useMemo(() => {
    if (!selectedDivision) return [];
    return db.matches.filter((m) => m.divisionId === selectedDivision.id);
  }, [db.matches, selectedDivision]);

  const divisionHonors = useMemo(() => {
    if (!selectedDivision) return [];
    return db.honors.filter((h) => h.divisionId === selectedDivision.id);
  }, [db.honors, selectedDivision]);

  const bracket = useMemo(() => {
    if (!selectedDivision) return null;
    return buildBracketModel(selectedDivision, divisionMatches, standings);
  }, [selectedDivision, divisionMatches, standings]);

  const isPostseasonUnderway = Boolean(bracket?.isPostseasonUnderway);
  const hasDivisionAwards = useMemo(
    () => hasDisplayableHonors(divisionHonors),
    [divisionHonors]
  );

  const standingsOrTrendBlock = selectedDivision ? (
    tableViewMode === 'table' ? (
      <StandingsTable
        division={selectedDivision}
        rows={standings}
        starredTeam={starredTeam}
        onToggleStarTeam={onToggleStarTeam}
        rankChangeByTeam={rankChangeByTeam}
        previousGameweek={trajectory.gameweeks[trajectory.gameweeks.length - 2]}
        latestGameweek={trajectory.gameweeks[trajectory.gameweeks.length - 1]}
        canShowTrend={canShowTrajectory}
        onChangeViewMode={setTableViewMode}
      />
    ) : (
      <RankProgressionChart
        division={selectedDivision}
        gameweeks={trajectory.gameweeks}
        series={trajectory.series}
        playoffSpots={selectedDivision.playoffSpots}
        starredTeam={starredTeam}
        onChangeViewMode={setTableViewMode}
      />
    )
  ) : null;

  const scheduleSectionHeading = useMemo(() => {
    if (!selectedSeason) return 'Fixtures & Results';
    if (activeScheduleWeek === 'playoffs') {
      return `${selectedSeason.name} Postseason Fixtures & Results`;
    }
    if (activeScheduleWeek === 'all') {
      return `${selectedSeason.name} Complete Schedule & Results`;
    }
    if (isPostseasonUnderway) {
      return `${selectedSeason.name} Regular Season Results`;
    }
    return `${selectedSeason.name} Fixtures & Results`;
  }, [selectedSeason, activeScheduleWeek, isPostseasonUnderway]);

  const selectedIsDivA =
    selectedDivision?.tier === 1 ||
    (selectedDivision?.name || '').toLowerCase().includes('a');

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Unified Single-Row Dark Broadcast Control Band */}
      <section
        className={`bg-[#0A1526] text-white rounded-xl border border-[#1E3252] border-b-[3px] ${
          selectedIsDivA ? 'border-b-[#10B981]' : 'border-b-[#3B82F6]'
        } p-4 sm:p-5`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            {selectedSeason && (
              <p
                className={`text-xs font-semibold mb-0.5 ${
                  selectedIsDivA ? 'text-[#34D399]' : 'text-[#60A5FA]'
                }`}
              >
                {selectedSeason.name} · F.O. Moxley Gym
              </p>
            )}
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Schedule &amp; Standings
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedDivision && seasonDivisions.length > 0 && (
              <div className="inline-flex p-0.5 rounded-lg bg-[#13233D] border border-[#243B61]">
                {seasonDivisions.map((div) => {
                  const active = div.id === selectedDivision.id;
                  const isDivA = div.tier === 1 || div.name.toLowerCase().includes('a');
                  const shortLabel = isDivA ? 'Div A' : 'Div B';
                  return (
                    <button
                      key={div.id}
                      type="button"
                      onClick={() => setSelectedDivisionId(div.id)}
                      className={`px-3 sm:px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? isDivA
                            ? 'bg-[#059669] text-white'
                            : 'bg-[#2563EB] text-white'
                          : 'text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      <span className="sm:hidden">{shortLabel}</span>
                      <span className="hidden sm:inline">{div.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <select
              id="hub-season"
              aria-label="Select Season"
              value={selectedSeason?.id || ''}
              onChange={(e) => setSelectedSeasonId(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[#13233D] border border-[#243B61] text-xs sm:text-sm font-semibold text-white focus:outline-none focus:border-[#10B981] cursor-pointer"
            >
              {seasons.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#0A1526] text-white">
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {selectedDivision && isPostseasonUnderway ? (
        /* POSTSEASON LAYOUT: 1. Champions & Awards (when recorded) -> 2. Postseason Bracket -> 3. Regular Season Table */
        <div className="space-y-6 sm:space-y-8">
          {hasDivisionAwards && (
            <ChampionsAwardsSection
              division={selectedDivision}
              honors={divisionHonors}
              teamLookup={teamLookup}
            />
          )}

          {bracket && (
            <PlayoffBracket
              bracket={bracket}
              division={selectedDivision}
              teamLookup={teamLookup}
            />
          )}

          <section className="space-y-3" aria-label="Regular Season Standings">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#0A1526]">
                {tableViewMode === 'trajectory'
                  ? 'Regular Season Rank Trend'
                  : 'Regular Season Table'}
              </h2>
              <span className="text-xs font-bold text-[#64748B]">
                {tableViewMode === 'trajectory' ? 'Week-by-Week' : 'Final Standings'}
              </span>
            </div>
            {standingsOrTrendBlock}
          </section>
        </div>
      ) : (
        /* PRE-POSTSEASON LAYOUT: Show recorded awards if present, followed by regular-season table */
        selectedDivision && (
          <div className="space-y-6 sm:space-y-8">
            {hasDivisionAwards && (
              <ChampionsAwardsSection
                division={selectedDivision}
                honors={divisionHonors}
                teamLookup={teamLookup}
              />
            )}
            <section className="space-y-5">
              {standingsOrTrendBlock}
            </section>
          </div>
        )
      )}

      {/* REGULAR SEASON / FIXTURES & RESULTS */}
      {selectedSeason && (
        <section className="space-y-4 pt-2 border-t border-[#E2E8F0]">
          <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-[#0A1526]">
            {scheduleSectionHeading}
          </h2>

          <UnifiedSchedule
            seasonId={selectedSeason.id}
            seasonName={selectedSeason.name}
            matches={db.matches}
            divisions={db.divisions}
            teamLookup={teamLookup}
            starredTeam={starredTeam}
            onToggleStarTeam={onToggleStarTeam}
            eloData={eloData}
            initialWeek={activeScheduleWeek}
            onWeekChange={setActiveScheduleWeek}
          />
        </section>
      )}
    </div>
  );
};
