import React, { useEffect, useMemo, useState } from 'react';
import { Award, Shield, Table2, TrendingUp, Trophy } from 'lucide-react';
import { LeagueDatabase, Season } from '../types/league';
import { formatDateRange } from '../utils/dateTime';
import {
  computeDivisionStandings,
  computeRankTrajectory,
  getSeasonsNewestFirst,
  TeamLookupIndex,
} from '../utils/standings';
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
}

export const SchedulePage: React.FC<SchedulePageProps> = ({
  db,
  currentSeason,
  teamLookup,
  starredTeam,
  onToggleStarTeam,
}) => {
  const seasons = useMemo(
    () => getSeasonsNewestFirst(db.seasons).filter((s) => s.status !== 'no_data'),
    [db.seasons]
  );

  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(
    currentSeason?.id || seasons[0]?.id || ''
  );

  const seasonDivisions = useMemo(
    () =>
      db.divisions
        .filter((d) => d.seasonId === selectedSeasonId)
        .sort((a, b) => a.tier - b.tier),
    [db.divisions, selectedSeasonId]
  );

  const [selectedDivisionId, setSelectedDivisionId] = useState<string>(
    seasonDivisions[0]?.id || ''
  );
  const [tableViewMode, setTableViewMode] = useState<'table' | 'trajectory'>('table');

  useEffect(() => {
    if (seasonDivisions.length > 0 && !seasonDivisions.some((d) => d.id === selectedDivisionId)) {
      setSelectedDivisionId(seasonDivisions[0].id);
    }
  }, [seasonDivisions, selectedDivisionId]);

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

  const formatAwardLabel = (awardType: string) => {
    if (awardType === 'division_winner') return 'Division Champion';
    if (awardType === 'golden_boot') return 'Golden Boot';
    if (awardType === 'golden_glove') return 'Golden Glove';
    return awardType.replace(/_/g, ' ');
  };

  return (
    <div className="space-y-10">
      {/* Page Masthead + Season Picker */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-black uppercase tracking-wider text-[#059669]">
            Season Hub
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0A1526]">
            Fixtures &amp; Standings
          </h1>
          {selectedSeason && (
            <p className="text-sm text-[#475569]">
              {selectedSeason.name}
              {formatDateRange(selectedSeason.startDate, selectedSeason.endDate)
                ? ` (${formatDateRange(selectedSeason.startDate, selectedSeason.endDate)})`
                : ''}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          <label htmlFor="hub-season" className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
            Season
          </label>
          <select
            id="hub-season"
            value={selectedSeason?.id || ''}
            onChange={(e) => setSelectedSeasonId(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#D5DFEC] text-sm font-extrabold text-[#0A1526] focus:outline-none focus:border-[#059669] shadow-xs cursor-pointer"
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* SECTION 1: STANDINGS & RANK TRAJECTORY AT TOP */}
      {selectedDivision && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Division Switcher */}
            <div className="inline-flex p-1 rounded-xl bg-white border border-[#D5DFEC] shadow-xs">
              {seasonDivisions.map((div) => {
                const active = div.id === selectedDivision.id;
                const isDivA = div.tier === 1 || div.name.toLowerCase().includes('a');
                return (
                  <button
                    key={div.id}
                    type="button"
                    onClick={() => setSelectedDivisionId(div.id)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                      active
                        ? isDivA
                          ? 'bg-[#059669] text-white shadow-xs'
                          : 'bg-[#1E40AF] text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0A1526]'
                    }`}
                  >
                    {div.name}
                  </button>
                );
              })}
            </div>

            {/* Table vs Trajectory Toggle */}
            <div className="inline-flex p-1 rounded-xl bg-white border border-[#D5DFEC] shadow-xs">
              <button
                type="button"
                onClick={() => setTableViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  tableViewMode === 'table'
                    ? 'bg-[#0A1526] text-white'
                    : 'text-[#475569] hover:text-[#0A1526]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Standings</span>
              </button>
              <button
                type="button"
                disabled={!canShowTrajectory}
                onClick={() => setTableViewMode('trajectory')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                  !canShowTrajectory
                    ? 'text-[#CBD5E1] cursor-not-allowed'
                    : tableViewMode === 'trajectory'
                      ? 'bg-[#0A1526] text-white cursor-pointer'
                      : 'text-[#475569] hover:text-[#0A1526] cursor-pointer'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Trajectory</span>
              </button>
            </div>
          </div>

          {/* Season Honors Strip (when completed) */}
          {divisionHonors.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {divisionHonors.map((h) => (
                <div
                  key={h.id}
                  className="bg-white border border-[#D5DFEC] rounded-2xl p-4 flex items-start gap-3 shadow-xs"
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      h.awardType === 'division_winner'
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : h.awardType === 'golden_boot'
                          ? 'bg-[#D1FAE5] text-[#059669]'
                          : 'bg-[#DBEAFE] text-[#1E40AF]'
                    }`}
                  >
                    {h.awardType === 'division_winner' ? (
                      <Trophy className="w-4 h-4" />
                    ) : h.awardType === 'golden_boot' ? (
                      <Award className="w-4 h-4" />
                    ) : (
                      <Shield className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                      {formatAwardLabel(h.awardType)}
                    </span>
                    <span className="block text-sm font-black text-[#0A1526] truncate">
                      {h.recipient}
                    </span>
                    {(h.teamName && h.teamName !== h.recipient) || h.statDetail ? (
                      <span className="block text-xs text-[#475569] truncate">
                        {h.teamName && h.teamName !== h.recipient ? `${h.teamName} ` : ''}
                        {h.statDetail ? `(${h.statDetail})` : ''}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tableViewMode === 'table' ? (
            <StandingsTable
              division={selectedDivision}
              rows={standings}
              starredTeam={starredTeam}
              onToggleStarTeam={onToggleStarTeam}
            />
          ) : (
            <RankProgressionChart
              gameweeks={trajectory.gameweeks}
              series={trajectory.series}
              playoffSpots={selectedDivision.playoffSpots}
            />
          )}

          {/* Postseason Bracket (if division has playoff matches) */}
          <PlayoffBracket matches={divisionMatches} teamLookup={teamLookup} />
        </section>
      )}

      {/* SECTION 2: FIXTURES & RESULTS */}
      {selectedSeason && (
        <section className="space-y-4 pt-2 border-t border-[#D5DFEC]">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#0A1526]">
            {selectedSeason.name} Fixtures &amp; Results
          </h2>

          <UnifiedSchedule
            seasonId={selectedSeason.id}
            matches={db.matches}
            divisions={db.divisions}
            teamLookup={teamLookup}
            starredTeam={starredTeam}
            onToggleStarTeam={onToggleStarTeam}
          />
        </section>
      )}
    </div>
  );
};
