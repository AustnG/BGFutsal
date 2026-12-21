import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CalendarPlus, Search, Star, X } from 'lucide-react';
import { Division, Match } from '../types/league';
import { buildMatchesIcs, downloadIcsFile } from '../utils/calendar';
import {
  compareMatchesChronological,
  formatMatchDayHeader,
  pickDefaultGameweek,
} from '../utils/dateTime';
import { LeagueEloData } from '../utils/elo';
import { TeamLookupIndex } from '../utils/standings';
import { MatchRow } from './MatchRow';

interface UnifiedScheduleProps {
  seasonId: string;
  seasonName?: string;
  matches: Match[];
  divisions: Division[];
  teamLookup: TeamLookupIndex;
  starredTeam: string | null;
  onToggleStarTeam: (teamName: string) => void;
  compactHeader?: boolean;
  eloData?: LeagueEloData;
  initialWeek?: number | 'playoffs' | 'all' | null;
  onWeekChange?: (week: number | 'playoffs' | 'all') => void;
}

interface DayGroup {
  dateKey: string;
  label: string;
  matches: Match[];
}

interface WeekSection {
  key: string;
  title: string;
  days: DayGroup[];
}

export const UnifiedSchedule: React.FC<UnifiedScheduleProps> = ({
  seasonId,
  seasonName,
  matches,
  divisions,
  teamLookup,
  starredTeam,
  onToggleStarTeam,
  compactHeader = false,
  eloData,
  initialWeek,
  onWeekChange,
}) => {
  const seasonMatches = useMemo(
    () => matches.filter((m) => m.seasonId === seasonId),
    [matches, seasonId]
  );

  const defaultWeek = useMemo(() => pickDefaultGameweek(seasonMatches), [seasonMatches]);
  const [selectedWeek, setSelectedWeek] = useState<number | 'playoffs' | 'all'>(
    initialWeek ?? defaultWeek
  );
  const [divisionFilter, setDivisionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [onlyStarred, setOnlyStarred] = useState<boolean>(false);

  const updateWeek = (next: number | 'playoffs' | 'all') => {
    setSelectedWeek(next);
    onWeekChange?.(next);
  };

  useEffect(() => {
    const next = defaultWeek;
    setSelectedWeek(next);
    onWeekChange?.(next);
    setDivisionFilter('all');
  }, [seasonId, defaultWeek]);

  const divisionMap = useMemo(
    () => new Map(divisions.map((d) => [d.id, d])),
    [divisions]
  );

  const seasonDivisions = useMemo(
    () =>
      divisions
        .filter((d) => d.seasonId === seasonId)
        .sort((a, b) => a.tier - b.tier),
    [divisions, seasonId]
  );

  // Most current (highest) Game Week first: GW 6, GW 5, GW 4, ...
  const regularWeeksDesc = useMemo(
    () =>
      Array.from(
        new Set(
          seasonMatches
            .filter((m) => m.stage === 'regular' && m.gameweek > 0)
            .map((m) => m.gameweek)
        )
      ).sort((a, b) => b - a),
    [seasonMatches]
  );

  const hasPlayoffs = useMemo(
    () => seasonMatches.some((m) => m.stage === 'playoff'),
    [seasonMatches]
  );

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seasonMatches.filter((m) => {
      if (selectedWeek === 'playoffs') {
        if (m.stage !== 'playoff') return false;
      } else if (selectedWeek !== 'all') {
        if (m.stage !== 'regular' || m.gameweek !== selectedWeek) return false;
      }

      if (divisionFilter !== 'all' && m.divisionId !== divisionFilter) {
        return false;
      }

      if (onlyStarred && starredTeam) {
        const s = starredTeam.toLowerCase();
        if (m.homeTeam.toLowerCase() !== s && m.awayTeam.toLowerCase() !== s) {
          return false;
        }
      }

      if (q) {
        if (
          !m.homeTeam.toLowerCase().includes(q) &&
          !m.awayTeam.toLowerCase().includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [seasonMatches, selectedWeek, divisionFilter, onlyStarred, starredTeam, searchQuery]);

  const exportableMatches = useMemo(
    () => filteredMatches.filter((m) => Boolean(m.date)),
    [filteredMatches]
  );

  const handleExportCalendar = () => {
    const title = `BG Futsal ${seasonName || ''} Schedule`.trim();
    const ics = buildMatchesIcs(exportableMatches, title, divisionMap);
    if (!ics) return;
    const slug = (seasonName || seasonId).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadIcsFile(`bgfutsal-${slug}-schedule.ics`, ics);
  };

  // Group into Game Week sections (newest week first) with chronological kickoffs inside each week
  const weekSections = useMemo<WeekSection[]>(() => {
    const groupDaysChronologically = (list: Match[]): DayGroup[] => {
      const sorted = [...list].sort(compareMatchesChronological);
      const days: DayGroup[] = [];
      const byDate = new Map<string, DayGroup>();
      for (const m of sorted) {
        const key = m.date || 'tbd';
        let g = byDate.get(key);
        if (!g) {
          g = { dateKey: key, label: formatMatchDayHeader(m.date), matches: [] };
          byDate.set(key, g);
          days.push(g);
        }
        g.matches.push(m);
      }
      return days;
    };

    if (selectedWeek !== 'all') {
      const days = groupDaysChronologically(filteredMatches);
      if (days.length === 0) return [];
      const title =
        selectedWeek === 'playoffs'
          ? 'Postseason Playoffs'
          : `Game Week ${selectedWeek}`;
      return [{ key: String(selectedWeek), title, days }];
    }

    const sections: WeekSection[] = [];
    const playoffMatches = filteredMatches.filter((m) => m.stage === 'playoff');
    if (playoffMatches.length > 0) {
      sections.push({
        key: 'playoffs',
        title: 'Postseason Playoffs',
        days: groupDaysChronologically(playoffMatches),
      });
    }

    for (const gw of regularWeeksDesc) {
      const gwMatches = filteredMatches.filter(
        (m) => m.stage === 'regular' && m.gameweek === gw
      );
      if (gwMatches.length > 0) {
        sections.push({
          key: `gw-${gw}`,
          title: `Game Week ${gw}`,
          days: groupDaysChronologically(gwMatches),
        });
      }
    }

    return sections;
  }, [filteredMatches, selectedWeek, regularWeeksDesc]);

  return (
    <div className="space-y-4">
      {/* Sleek Broadcast Schedule Control Bar */}
      <div className="bg-[#0F1E36] text-white rounded-2xl border border-[#263E66] p-3.5 sm:p-4 shadow-md space-y-3">
        <div className="relative">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6">
            {hasPlayoffs && (
              <button
                type="button"
                onClick={() => updateWeek('playoffs')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedWeek === 'playoffs'
                    ? 'bg-[#D97706] text-white'
                    : 'bg-[#162947] border border-white/10 text-[#FDE68A] hover:bg-[#1E3A63]'
                }`}
              >
                Playoffs
              </button>
            )}

            {regularWeeksDesc.map((gw) => {
              const active = selectedWeek === gw;
              return (
                <button
                  key={gw}
                  type="button"
                  onClick={() => updateWeek(gw)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#10B981] text-[#04121D]'
                      : 'bg-[#162947] border border-white/10 text-[#CBD5E1] hover:text-white hover:bg-[#1E3A63]'
                  }`}
                >
                  GW {gw}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => updateWeek('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                selectedWeek === 'all'
                  ? 'bg-white text-[#0A1526]'
                  : 'bg-[#162947] border border-white/10 text-[#CBD5E1] hover:text-white hover:bg-[#1E3A63]'
              }`}
            >
              All Weeks
            </button>
          </div>
          <div
            className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#0F1E36] to-transparent"
            aria-hidden="true"
          />
        </div>

        {/* Optional Division, Calendar Export & Team Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDivisionFilter('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                divisionFilter === 'all'
                  ? 'bg-white text-[#0A1526]'
                  : 'bg-[#162947] text-[#CBD5E1] hover:text-white'
              }`}
            >
              All
            </button>
            {seasonDivisions.map((div) => {
              const active = divisionFilter === div.id;
              const isDivA = div.tier === 1 || div.name.toLowerCase().includes('a');
              const shortLabel = isDivA ? 'Div A' : 'Div B';
              return (
                <button
                  key={div.id}
                  type="button"
                  onClick={() => setDivisionFilter(div.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                    active
                      ? isDivA
                        ? 'bg-[#059669] text-white'
                        : 'bg-[#2563EB] text-white'
                      : 'bg-[#162947] text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{div.name}</span>
                </button>
              );
            })}

            {starredTeam && (
              <button
                type="button"
                onClick={() => setOnlyStarred((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                  onlyStarred
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#162947] text-[#FDE68A] hover:bg-[#1E3A63]'
                }`}
              >
                <Star className={`w-3 h-3 ${onlyStarred ? 'fill-current' : ''}`} />
                <span>{starredTeam}</span>
              </button>
            )}

            {exportableMatches.length > 0 && (
              <button
                type="button"
                onClick={handleExportCalendar}
                title="Download filtered matches as an .ics calendar file"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-extrabold bg-[#162947] hover:bg-[#1E3A63] border border-white/10 text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#34D399]" />
                <span>.ics</span>
              </button>
            )}
          </div>

          {!compactHeader && (
            <div className="relative w-full sm:w-60">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by team..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#162947] border border-white/15 rounded-lg text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#10B981]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear team filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Matchday Sections */}
      {weekSections.length === 0 ? (
        <div className="bg-white border border-[#DDE4EE] rounded-2xl p-8 text-center space-y-2">
          <Calendar className="w-6 h-6 text-[#94A3B8] mx-auto" />
          <p className="text-sm font-semibold text-[#0A1526]">No matches found</p>
          <p className="text-xs text-[#64748B]">
            Try switching game weeks or clearing your division or team filter.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {weekSections.map((section) => (
            <div key={section.key} className="space-y-3">
              {selectedWeek === 'all' && (
                <div className="flex items-center gap-2 pt-1">
                  <span className="h-4 w-1 rounded-full bg-[#059669]" />
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#0A1526]">
                    {section.title}
                  </h2>
                </div>
              )}

              {section.days.map((group) => (
                <div
                  key={`${section.key}-${group.dateKey}`}
                  className="bg-white border border-[#DDE4EE] rounded-2xl overflow-hidden shadow-xs"
                >
                  <div className="px-4 py-2.5 bg-[#0B1628] text-white flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider">
                        {group.label}
                      </span>
                      <span className="text-xs text-[#94A3B8] hidden sm:inline">
                        {section.title}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#94A3B8] tabular-nums">
                      {group.matches.length}{' '}
                      {group.matches.length === 1 ? 'match' : 'matches'}
                    </span>
                  </div>

                  <div className="divide-y divide-[#F1F5F9]">
                    {group.matches.map((match) => (
                      <MatchRow
                        key={match.id}
                        match={match}
                        division={divisionMap.get(match.divisionId)}
                        teamLookup={teamLookup}
                        starredTeam={starredTeam}
                        onToggleStarTeam={onToggleStarTeam}
                        allMatches={matches}
                        eloData={eloData}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
