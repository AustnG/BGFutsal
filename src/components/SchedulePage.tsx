import React, { useEffect, useMemo, useState } from 'react';
import { Award, Shield, Table2, TrendingUp, Trophy } from 'lucide-react';
import { LeagueDatabase, Season } from '../types/league';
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
    if (awardType === 'division_winner') return 'Champion';
    if (awardType === 'golden_boot') return 'Golden Boot';
    if (awardType === 'golden_glove') return 'Golden Glove';
    return awardType.replace(/_/g, ' ');
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Compact Dramatic Dark Broadcast Control Band */}
      <section className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] border-b-4 border-b-[#10B981] p-4 sm:p-5 shadow-md space-y-3.5">
        {/* Row 1: Title + Season Selector on one tight row */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white">
            Fixtures &amp; Standings
          </h1>

          <select
            id="hub-season"
            aria-label="Select Season"
            value={selectedSeason?.id || ''}
            onChange={(e) => setSelectedSeasonId(e.target.value)}
            className="px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-[#162947] border border-[#2B4570] text-xs sm:text-sm font-extrabold text-white focus:outline-none focus:border-[#10B981] cursor-pointer"
          >
            {seasons.map((s) => (
              <option key={s.id} value={s.id} className="bg-[#0A1526] text-white">
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Row 2: Division Switcher + Table/Trend Toggle on one single horizontal row */}
        {selectedDivision && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
            <div className="inline-flex p-0.5 rounded-lg bg-[#12223C] border border-white/10">
              {seasonDivisions.map((div) => {
                const active = div.id === selectedDivision.id;
                const isDivA = div.tier === 1 || div.name.toLowerCase().includes('a');
                const shortLabel = isDivA ? 'Div A' : 'Div B';
                return (
                  <button
                    key={div.id}
                    type="button"
                    onClick={() => setSelectedDivisionId(div.id)}
                    className={`px-3 sm:px-4 py-1.5 rounded-md text-xs font-extrabold transition-all cursor-pointer ${
                      active
                        ? isDivA
                          ? 'bg-[#059669] text-white shadow-xs'
                          : 'bg-[#1E40AF] text-white shadow-xs'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <span className="sm:hidden">{shortLabel}</span>
                    <span className="hidden sm:inline">{div.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="inline-flex p-0.5 rounded-lg bg-[#12223C] border border-white/10">
              <button
                type="button"
                onClick={() => setTableViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-md text-xs font-extrabold transition-all cursor-pointer ${
                  tableViewMode === 'table'
                    ? 'bg-white text-[#0A1526]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
              <button
                type="button"
                disabled={!canShowTrajectory}
                onClick={() => setTableViewMode('trajectory')}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-md text-xs font-extrabold transition-all ${
                  !canShowTrajectory
                    ? 'text-[#475569] cursor-not-allowed'
                    : tableViewMode === 'trajectory'
                      ? 'bg-white text-[#0A1526] cursor-pointer'
                      : 'text-[#94A3B8] hover:text-white cursor-pointer'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Trend</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 1: STANDINGS OR TREND + HONORS + BRACKET */}
      {selectedDivision && (
        <section className="space-y-5">
          {divisionHonors.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {divisionHonors.map((h) => (
                <div
                  key={h.id}
                  className={`bg-[#0F1E36] text-white border border-[#263E66] border-t-4 rounded-xl p-3.5 flex items-center gap-3 shadow-sm ${
                    h.awardType === 'division_winner'
                      ? 'border-t-[#F59E0B]'
                      : h.awardType === 'golden_boot'
                        ? 'border-t-[#10B981]'
                        : 'border-t-[#3B82F6]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      h.awardType === 'division_winner'
                        ? 'bg-[#F59E0B] text-[#0A1526]'
                        : h.awardType === 'golden_boot'
                          ? 'bg-[#059669] text-white'
                          : 'bg-[#1E40AF] text-white'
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
                    <span className="block text-[10px] font-black uppercase tracking-wider text-[#94A3B8]">
                      {formatAwardLabel(h.awardType)}
                    </span>
                    <span className="block text-sm font-black text-white truncate">
                      {h.recipient}
                    </span>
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

          <PlayoffBracket matches={divisionMatches} teamLookup={teamLookup} />
        </section>
      )}

      {/* SECTION 2: FIXTURES & RESULTS */}
      {selectedSeason && (
        <section className="space-y-4 pt-2 border-t border-[#D5DFEC]">
          <h2 className="text-lg sm:text-2xl font-black tracking-tight text-[#0A1526]">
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
