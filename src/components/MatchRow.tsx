import React, { useMemo, useState } from 'react';
import { CalendarPlus, ChevronDown, ChevronUp, Swords } from 'lucide-react';
import { Division, Match } from '../types/league';
import { buildMatchesIcs, downloadIcsFile } from '../utils/calendar';
import { compareMatchesChronological, formatKickoffTime } from '../utils/dateTime';
import { BASE_ELO, LeagueEloData } from '../utils/elo';
import { navigateTo, teamHash } from '../utils/router';
import { normalizeName, resolveTeamColor, resolveTeamId, TeamLookupIndex } from '../utils/standings';
import { DivisionBadge } from './DivisionBadge';

interface MatchRowProps {
  match: Match;
  division?: Division;
  teamLookup: TeamLookupIndex;
  starredTeam: string | null;
  onToggleStarTeam?: (teamName: string) => void;
  showDate?: boolean;
  allMatches?: Match[];
  eloData?: LeagueEloData;
}

export const MatchRow: React.FC<MatchRowProps> = ({
  match,
  division,
  teamLookup,
  starredTeam,
  allMatches,
  eloData,
}) => {
  const [expanded, setExpanded] = useState(false);

  const homeDisplay = (match.homeTeam || '').trim() || 'TBD';
  const awayDisplay = (match.awayTeam || '').trim() || 'TBD';
  const isHomePlaceholder = !match.homeTeam.trim() || homeDisplay.toLowerCase() === 'tbd';
  const isAwayPlaceholder = !match.awayTeam.trim() || awayDisplay.toLowerCase() === 'tbd';

  const homeId = isHomePlaceholder ? null : resolveTeamId(teamLookup, match.homeTeam);
  const awayId = isAwayPlaceholder ? null : resolveTeamId(teamLookup, match.awayTeam);
  const homeColor = resolveTeamColor(teamLookup, match.homeTeam, match.seasonId);
  const awayColor = resolveTeamColor(teamLookup, match.awayTeam, match.seasonId);

  const isHomeStarred =
    Boolean(starredTeam) && starredTeam!.toLowerCase() === homeDisplay.toLowerCase();
  const isAwayStarred =
    Boolean(starredTeam) && starredTeam!.toLowerCase() === awayDisplay.toLowerCase();
  const hasStarred = isHomeStarred || isAwayStarred;

  const isFinal = match.status === 'final' && match.homeScore !== null && match.awayScore !== null;
  const isCancelled = match.status === 'cancelled';
  const hasPk = match.homePk !== null && match.awayPk !== null;

  const homeWon =
    isFinal &&
    (match.homeScore! > match.awayScore! ||
      (match.homeScore === match.awayScore && hasPk && match.homePk! > match.awayPk!));
  const awayWon =
    isFinal &&
    (match.awayScore! > match.homeScore! ||
      (match.homeScore === match.awayScore && hasPk && match.awayPk! > match.homePk!));

  const canExpand = Boolean(!isHomePlaceholder && !isAwayPlaceholder && (allMatches || eloData));

  const h2hPreview = useMemo(() => {
    if (!expanded || !canExpand) return null;
    const hKey = homeId || normalizeName(homeDisplay);
    const aKey = awayId || normalizeName(awayDisplay);

    let homeWins = 0;
    let awayWins = 0;
    let draws = 0;
    let lastMeeting: Match | null = null;

    if (allMatches) {
      const priorFinals = allMatches
        .filter((m) => {
          if (m.id === match.id || m.status !== 'final' || m.homeScore === null || m.awayScore === null) {
            return false;
          }
          const mh = resolveTeamId(teamLookup, m.homeTeam) || normalizeName(m.homeTeam);
          const ma = resolveTeamId(teamLookup, m.awayTeam) || normalizeName(m.awayTeam);
          return (mh === hKey && ma === aKey) || (mh === aKey && ma === hKey);
        })
        .sort(compareMatchesChronological);

      for (const m of priorFinals) {
        const mh = resolveTeamId(teamLookup, m.homeTeam) || normalizeName(m.homeTeam);
        const hScore = mh === hKey ? m.homeScore! : m.awayScore!;
        const aScore = mh === hKey ? m.awayScore! : m.homeScore!;
        if (hScore > aScore) homeWins += 1;
        else if (aScore > hScore) awayWins += 1;
        else draws += 1;
        lastMeeting = m;
      }
    }

    const homeElo = eloData?.byTeamKey.get(hKey)?.currentElo ?? BASE_ELO;
    const awayElo = eloData?.byTeamKey.get(aKey)?.currentElo ?? BASE_ELO;
    const homeWinProb = Math.round((1 / (1 + Math.pow(10, (awayElo - homeElo) / 400))) * 100);

    return {
      meetings: homeWins + awayWins + draws,
      homeWins,
      draws,
      awayWins,
      lastMeeting,
      homeElo,
      awayElo,
      homeWinProb,
      awayWinProb: 100 - homeWinProb,
    };
  }, [expanded, canExpand, homeId, awayId, homeDisplay, awayDisplay, allMatches, match.id, teamLookup, eloData]);

  const openTeam = (teamId: string | null) => {
    if (teamId) navigateTo(teamHash(teamId));
  };

  const handleDownloadMatchIcs = () => {
    const map = division ? new Map([[division.id, division]]) : undefined;
    const ics = buildMatchesIcs([match], `BG Futsal: ${homeDisplay} vs ${awayDisplay}`, map);
    if (!ics) return;
    downloadIcsFile(`bgfutsal-${match.id}.ics`, ics);
  };

  const renderTeamLabel = (
    name: string,
    teamId: string | null,
    color: string,
    isWinner: boolean,
    isPlaceholder: boolean,
    align: 'left' | 'right'
  ) => {
    const content = (
      <span
        className={`inline-flex items-center gap-2 min-w-0 ${
          align === 'right' ? 'flex-row-reverse sm:flex-row-reverse' : ''
        }`}
      >
        {!isPlaceholder && (
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
            style={{ backgroundColor: color }}
          />
        )}
        <span
          className={`truncate text-sm ${
            isPlaceholder
              ? 'italic font-medium text-[#94A3B8]'
              : isWinner
                ? 'font-bold text-[#0A1526]'
                : isFinal
                  ? 'font-medium text-[#475569]'
                  : 'font-semibold text-[#0A1526]'
          } ${teamId ? 'group-hover/team:text-[#059669] transition-colors' : ''}`}
        >
          {name}
        </span>
      </span>
    );

    if (!teamId || isPlaceholder) {
      return <div className="min-w-0">{content}</div>;
    }

    return (
      <button
        type="button"
        onClick={() => openTeam(teamId)}
        className="group/team min-w-0 text-left cursor-pointer"
        title={`View ${name} profile`}
      >
        {content}
      </button>
    );
  };

  const roundTag =
    match.stage === 'playoff' && match.round ? match.round : null;

  const isDivA = division
    ? division.tier === 1 || division.name.toLowerCase().includes('a')
    : true;

  return (
    <div
      className={`px-4 py-3 transition-colors border-l-[3px] ${
        hasStarred
          ? 'bg-[#FEF3C7]/45 border-l-[#D97706]'
          : isDivA
            ? 'bg-white hover:bg-[#F0FDF9] border-l-[#059669]'
            : 'bg-white hover:bg-[#EFF6FF]/60 border-l-[#2563EB]'
      }`}
    >
      {/* Desktop single-row broadcast layout */}
      <div className="hidden sm:grid sm:grid-cols-[92px_68px_1fr_104px_1fr_28px] items-center gap-3">
        {/* Time / Status */}
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-[#0A1526] tabular-nums">
            {formatKickoffTime(match.time)}
          </span>
          <span className="text-[11px] font-medium text-[#64748B]">
            {isFinal
              ? match.forfeit === 'both'
                ? 'Double FF'
                : match.forfeit !== 'none'
                  ? 'Final (FF)'
                  : 'Final'
              : isCancelled
                ? 'Cancelled'
                : roundTag || 'CT'}
          </span>
        </div>

        {/* Division Pill */}
        <div className="flex items-center gap-1">
          {division && (
            <DivisionBadge name={division.name} tier={division.tier} compact />
          )}
        </div>

        {/* Home Team (right aligned) */}
        <div className="flex justify-end min-w-0">
          {renderTeamLabel(homeDisplay, homeId, homeColor, homeWon, isHomePlaceholder, 'right')}
        </div>

        {/* Score / Kickoff Box */}
        <div className="flex flex-col items-center justify-center">
          {isFinal ? (
            <div className="inline-flex items-center justify-center gap-2 min-w-[88px] px-3 py-1.5 rounded-xl bg-[#0A1526] text-white font-black text-base sm:text-lg leading-none tabular-nums shadow-xs">
              <span className={homeWon ? 'text-[#34D399]' : 'text-white/80'}>
                {match.homeScore}
              </span>
              <span className="text-white/40 font-normal text-sm">-</span>
              <span className={awayWon ? 'text-[#34D399]' : 'text-white/80'}>
                {match.awayScore}
              </span>
            </div>
          ) : (
            <span className="inline-flex items-center justify-center min-w-[68px] px-3 py-1.5 rounded-xl bg-[#F4F7FB] border border-[#D5DFEC] text-xs font-extrabold text-[#334155]">
              {isCancelled ? 'CNCL' : 'vs'}
            </span>
          )}
          {hasPk && (
            <span className="text-[10px] font-extrabold text-[#059669] tabular-nums mt-0.5">
              PK {match.homePk}-{match.awayPk}
            </span>
          )}
        </div>

        {/* Away Team (left aligned) */}
        <div className="flex justify-start min-w-0">
          {renderTeamLabel(awayDisplay, awayId, awayColor, awayWon, isAwayPlaceholder, 'left')}
        </div>

        {/* Matchup Preview Toggle */}
        <div className="flex justify-end">
          {canExpand && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-label={expanded ? 'Hide matchup preview' : 'Show matchup preview'}
              title="Head-to-head & Elo preview"
              className="p-1 rounded-lg text-[#94A3B8] hover:text-[#0A1526] hover:bg-[#E2E8F0]/60 transition-colors cursor-pointer"
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Mobile compact broadcast layout */}
      <div className="sm:hidden space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#0A1526] tabular-nums">
              {formatKickoffTime(match.time)} CT
            </span>
            {division && (
              <DivisionBadge name={division.name} tier={division.tier} compact />
            )}
            {roundTag && (
              <span className="text-[11px] font-semibold text-[#D97706]">{roundTag}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#64748B]">
              {isFinal
                ? match.forfeit === 'both'
                  ? 'Double FF'
                  : match.forfeit !== 'none'
                    ? 'Final (FF)'
                    : hasPk
                      ? `Final (PK ${match.homePk}-${match.awayPk})`
                      : 'Final'
                : isCancelled
                  ? 'Cancelled'
                  : 'Scheduled'}
            </span>
            {canExpand && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                aria-label={expanded ? 'Hide matchup preview' : 'Show matchup preview'}
                className="p-1 rounded text-[#64748B] hover:text-[#0A1526] cursor-pointer"
              >
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            {renderTeamLabel(homeDisplay, homeId, homeColor, homeWon, isHomePlaceholder, 'left')}
            <span
              className={`text-base tabular-nums ${
                homeWon ? 'font-black text-[#0A1526]' : 'font-bold text-[#64748B]'
              }`}
            >
              {isFinal ? match.homeScore : ''}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            {renderTeamLabel(awayDisplay, awayId, awayColor, awayWon, isAwayPlaceholder, 'left')}
            <span
              className={`text-base tabular-nums ${
                awayWon ? 'font-black text-[#0A1526]' : 'font-bold text-[#64748B]'
              }`}
            >
              {isFinal ? match.awayScore : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Expandable Head-to-Head & Elo Preview Drawer */}
      {expanded && h2hPreview && (
        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0A1526]">
              <Swords className="w-3.5 h-3.5 text-[#059669]" />
              <span>
                H2H:{' '}
                {h2hPreview.meetings > 0 ? (
                  <span className="tabular-nums">
                    {homeDisplay} {h2hPreview.homeWins}-{h2hPreview.draws}-{h2hPreview.awayWins}{' '}
                    {awayDisplay}
                  </span>
                ) : (
                  <span className="font-semibold text-[#64748B]">First recorded meeting</span>
                )}
              </span>
            </span>

            {h2hPreview.lastMeeting && (
              <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                Last: {h2hPreview.lastMeeting.homeTeam} {h2hPreview.lastMeeting.homeScore}-
                {h2hPreview.lastMeeting.awayScore} {h2hPreview.lastMeeting.awayTeam}
              </span>
            )}

            {eloData && (
              <span className="text-[11px] font-bold text-[#334155] tabular-nums">
                Elo Edge: {homeDisplay} {h2hPreview.homeWinProb}% ({h2hPreview.homeElo}) vs{' '}
                {awayDisplay} {h2hPreview.awayWinProb}% ({h2hPreview.awayElo})
              </span>
            )}
          </div>

          {!isFinal && match.date && (
            <button
              type="button"
              onClick={handleDownloadMatchIcs}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F7FB] hover:bg-[#ECFDF5] border border-[#D5DFEC] hover:border-[#059669] text-[11px] font-extrabold text-[#0A1526] hover:text-[#059669] transition-colors cursor-pointer shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Add to Calendar</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
