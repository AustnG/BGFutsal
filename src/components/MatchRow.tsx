import React from 'react';
import { Division, Match } from '../types/league';
import { formatKickoffTime } from '../utils/dateTime';
import { navigateTo, teamHash } from '../utils/router';
import { resolveTeamColor, resolveTeamId, TeamLookupIndex } from '../utils/standings';
import { DivisionBadge } from './DivisionBadge';

interface MatchRowProps {
  match: Match;
  division?: Division;
  teamLookup: TeamLookupIndex;
  starredTeam: string | null;
  onToggleStarTeam?: (teamName: string) => void;
  showDate?: boolean;
}

export const MatchRow: React.FC<MatchRowProps> = ({
  match,
  division,
  teamLookup,
  starredTeam,
  onToggleStarTeam,
}) => {
  const homeId = resolveTeamId(teamLookup, match.homeTeam);
  const awayId = resolveTeamId(teamLookup, match.awayTeam);
  const homeColor = resolveTeamColor(teamLookup, match.homeTeam, match.seasonId);
  const awayColor = resolveTeamColor(teamLookup, match.awayTeam, match.seasonId);

  const isHomeStarred =
    Boolean(starredTeam) && starredTeam!.toLowerCase() === match.homeTeam.toLowerCase();
  const isAwayStarred =
    Boolean(starredTeam) && starredTeam!.toLowerCase() === match.awayTeam.toLowerCase();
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

  const openTeam = (teamId: string | null) => {
    if (teamId) navigateTo(teamHash(teamId));
  };

  const renderTeamLabel = (
    name: string,
    teamId: string | null,
    color: string,
    isWinner: boolean,
    align: 'left' | 'right'
  ) => {
    const content = (
      <span
        className={`inline-flex items-center gap-2 min-w-0 ${
          align === 'right' ? 'flex-row-reverse sm:flex-row-reverse' : ''
        }`}
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
          style={{ backgroundColor: color }}
        />
        <span
          className={`truncate text-sm ${
            isWinner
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

    if (!teamId) {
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
            : 'bg-white hover:bg-[#EFF6FF]/60 border-l-[#1E40AF]'
      }`}
    >
      {/* Desktop single-row broadcast layout */}
      <div className="hidden sm:grid sm:grid-cols-[92px_68px_1fr_104px_1fr] items-center gap-3">
        {/* Time / Status */}
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-[#0A1526] tabular-nums">
            {formatKickoffTime(match.time)}
          </span>
          <span className="text-[11px] font-medium text-[#64748B]">
            {isFinal
              ? match.forfeit !== 'none'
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
          {renderTeamLabel(match.homeTeam, homeId, homeColor, homeWon, 'right')}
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
          {renderTeamLabel(match.awayTeam, awayId, awayColor, awayWon, 'left')}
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
          <span className="text-[11px] font-semibold text-[#64748B]">
            {isFinal
              ? match.forfeit !== 'none'
                ? 'Final (FF)'
                : hasPk
                  ? `Final (PK ${match.homePk}-${match.awayPk})`
                  : 'Final'
              : isCancelled
                ? 'Cancelled'
                : 'Scheduled'}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            {renderTeamLabel(match.homeTeam, homeId, homeColor, homeWon, 'left')}
            <span
              className={`text-base tabular-nums ${
                homeWon ? 'font-black text-[#0A1526]' : 'font-bold text-[#64748B]'
              }`}
            >
              {isFinal ? match.homeScore : ''}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            {renderTeamLabel(match.awayTeam, awayId, awayColor, awayWon, 'left')}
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
    </div>
  );
};
