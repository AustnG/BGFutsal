import React, { useMemo, useState } from 'react';
import { Calendar, Sparkles, Trophy } from 'lucide-react';
import { Division, Match } from '../types/league';
import { formatKickoffTime, formatMatchDayHeader } from '../utils/dateTime';
import {
  BracketModel,
  BracketSlot,
  formatPlayoffRoundLabel,
  groupPlayoffMatchesForMobile,
  normalizeRoundKey,
  PlayoffRoundKey,
} from '../utils/playoffs';
import { navigateTo, teamHash } from '../utils/router';
import {
  normalizeName,
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from '../utils/standings';

interface PlayoffBracketProps {
  bracket: BracketModel;
  division: Division;
  teamLookup: TeamLookupIndex;
}

function getMatchOutcome(m: Match) {
  const isFinal =
    m.status === 'final' && m.homeScore !== null && m.awayScore !== null;
  const hasPk = m.homePk !== null && m.awayPk !== null;
  const homeWon =
    isFinal &&
    (m.homeScore! > m.awayScore! ||
      (m.homeScore === m.awayScore && hasPk && m.homePk! > m.awayPk!));
  const awayWon =
    isFinal &&
    (m.awayScore! > m.homeScore! ||
      (m.homeScore === m.awayScore && hasPk && m.awayPk! > m.homePk!));
  return { isFinal, hasPk, homeWon, awayWon };
}

function isPlaceholderName(name: string): boolean {
  const clean = name.trim().toLowerCase();
  return !clean || clean === 'tbd' || clean === 'bye' || clean.startsWith('winner ');
}

interface BracketMatchCardProps {
  slot: BracketSlot;
  seedByTeam: Map<string, number>;
  teamLookup: TeamLookupIndex;
  seasonId: string;
  isFinalRound?: boolean;
}

const BracketMatchCard: React.FC<BracketMatchCardProps> = ({
  slot,
  seedByTeam,
  teamLookup,
  seasonId,
  isFinalRound = false,
}) => {
  // First-round Bye card
  if (!slot.match && slot.byeTeam) {
    const teamId = resolveTeamId(teamLookup, slot.byeTeam.teamName);
    const color = resolveTeamColor(teamLookup, slot.byeTeam.teamName, seasonId);
    return (
      <div className="w-full rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] overflow-hidden">
        <div className="px-3 py-1 bg-[#F1F5F9] border-b border-[#E2E8F0] flex items-center justify-between text-[10px] font-bold text-[#64748B] uppercase tracking-wider">
          <span>First-Round Bye</span>
          <span className="px-1.5 py-0.5 rounded bg-[#E2E8F0] text-[#334155] font-extrabold">
            BYE
          </span>
        </div>
        <div className="px-3 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={!teamId}
            onClick={() => teamId && navigateTo(teamHash(teamId))}
            className={`inline-flex items-center gap-2 min-w-0 text-left ${
              teamId ? 'cursor-pointer hover:text-[#059669]' : ''
            }`}
          >
            {slot.byeTeam.seed !== null && (
              <span className="text-[10px] font-black tabular-nums px-1.5 py-0.5 rounded bg-[#E2E8F0] text-[#334155] shrink-0">
                #{slot.byeTeam.seed}
              </span>
            )}
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
              style={{ backgroundColor: color }}
            />
            <span className="text-xs font-extrabold text-[#0A1526] truncate">
              {slot.byeTeam.teamName}
            </span>
          </button>
          <span className="text-[10px] font-bold text-[#059669] uppercase shrink-0">
            Advances
          </span>
        </div>
      </div>
    );
  }

  // Empty TBD placeholder card
  if (!slot.match) {
    return (
      <div className="w-full rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 py-5 text-center">
        <span className="text-xs font-bold text-[#94A3B8]">
          {slot.placeholderLabel || 'Matchup TBD'}
        </span>
      </div>
    );
  }

  const m = slot.match;
  const { isFinal, hasPk, homeWon, awayWon } = getMatchOutcome(m);

  const homeDisplay = (m.homeTeam || '').trim() || 'TBD';
  const awayDisplay = (m.awayTeam || '').trim() || 'TBD';
  const sides = [
    {
      name: homeDisplay,
      id: resolveTeamId(teamLookup, m.homeTeam),
      seed: seedByTeam.get(normalizeName(m.homeTeam)) ?? null,
      score: m.homeScore,
      pk: m.homePk,
      won: homeWon,
      lost: awayWon,
      color: resolveTeamColor(teamLookup, m.homeTeam, m.seasonId),
      placeholder: isPlaceholderName(homeDisplay),
    },
    {
      name: awayDisplay,
      id: resolveTeamId(teamLookup, m.awayTeam),
      seed: seedByTeam.get(normalizeName(m.awayTeam)) ?? null,
      score: m.awayScore,
      pk: m.awayPk,
      won: awayWon,
      lost: homeWon,
      color: resolveTeamColor(teamLookup, m.awayTeam, m.seasonId),
      placeholder: isPlaceholderName(awayDisplay),
    },
  ];

  const metaDate = m.date ? formatMatchDayHeader(m.date) : 'Date TBD';
  const metaTime = m.time ? formatKickoffTime(m.time) : 'Time TBD';

  return (
    <div
      className={`w-full rounded-xl border overflow-hidden shadow-xs transition-shadow hover:shadow-sm ${
        isFinalRound
          ? 'bg-white border-[#F59E0B] ring-1 ring-[#F59E0B]/25'
          : 'bg-white border-[#CBD5E1]'
      }`}
    >
      {/* Match Header */}
      <div
        className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[10px] font-bold ${
          isFinalRound
            ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
            : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
        }`}
      >
        <span className="truncate">{metaDate}</span>
        <span className="tabular-nums shrink-0">{metaTime}</span>
      </div>

      {/* Team Rows */}
      <div className="divide-y divide-[#E2E8F0]">
        {sides.map((side, idx) => {
          const winnerRowBg = side.won
            ? isFinalRound
              ? 'bg-[#FFFBEB] border-l-[3px] border-l-[#D97706]'
              : 'bg-[#ECFDF5] border-l-[3px] border-l-[#059669]'
            : 'border-l-[3px] border-l-transparent';

          const scoreBadgeClass = side.won
            ? isFinalRound
              ? 'bg-[#D97706] text-white font-black'
              : 'bg-[#059669] text-white font-black'
            : 'bg-[#F1F5F9] text-[#64748B] font-bold';

          return (
            <div
              key={idx}
              className={`px-2.5 py-2 flex items-center justify-between gap-2 ${winnerRowBg}`}
            >
              <button
                type="button"
                disabled={!side.id || side.placeholder}
                onClick={() => side.id && navigateTo(teamHash(side.id))}
                className={`inline-flex items-center gap-1.5 min-w-0 text-left ${
                  side.id && !side.placeholder
                    ? 'cursor-pointer hover:text-[#059669]'
                    : ''
                }`}
              >
                {side.seed !== null && (
                  <span
                    className={`text-[10px] font-black tabular-nums px-1 py-0.5 rounded shrink-0 ${
                      side.won
                        ? 'bg-[#0A1526] text-white'
                        : 'bg-[#F1F5F9] text-[#64748B]'
                    }`}
                  >
                    {side.seed}
                  </span>
                )}
                {!side.placeholder && (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: side.color }}
                  />
                )}
                <span
                  className={`text-[13px] truncate ${
                    side.placeholder
                      ? 'italic text-[#94A3B8] font-medium'
                      : side.won
                        ? 'font-black text-[#0A1526]'
                        : side.lost
                          ? 'font-medium text-[#64748B]'
                          : 'font-bold text-[#0A1526]'
                  }`}
                >
                  {side.name}
                </span>
              </button>

              <div className="flex items-center gap-1 shrink-0 tabular-nums">
                {hasPk && side.pk !== null && (
                  <span className="text-[11px] font-extrabold text-[#059669]">
                    ({side.pk})
                  </span>
                )}
                <span
                  className={`text-xs min-w-[24px] text-center px-1.5 py-0.5 rounded ${scoreBadgeClass}`}
                >
                  {isFinal ? side.score : '-'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MobileMatchCardProps {
  match: Match;
  seedByTeam: Map<string, number>;
  teamLookup: TeamLookupIndex;
}

const MobileMatchCard: React.FC<MobileMatchCardProps> = ({
  match,
  seedByTeam,
  teamLookup,
}) => {
  const { isFinal, hasPk, homeWon, awayWon } = getMatchOutcome(match);
  const roundKey = normalizeRoundKey(match.round);
  const isChamp = roundKey === 'Final';

  const roundPillClass = isChamp
    ? 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]'
    : roundKey === 'SF'
      ? 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]'
      : 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]';

  const homeDisplay = (match.homeTeam || '').trim() || 'TBD';
  const awayDisplay = (match.awayTeam || '').trim() || 'TBD';
  const sides = [
    {
      name: homeDisplay,
      id: resolveTeamId(teamLookup, match.homeTeam),
      seed: seedByTeam.get(normalizeName(match.homeTeam)) ?? null,
      score: match.homeScore,
      pk: match.homePk,
      won: homeWon,
      lost: awayWon,
      color: resolveTeamColor(teamLookup, match.homeTeam, match.seasonId),
      placeholder: isPlaceholderName(homeDisplay),
    },
    {
      name: awayDisplay,
      id: resolveTeamId(teamLookup, match.awayTeam),
      seed: seedByTeam.get(normalizeName(match.awayTeam)) ?? null,
      score: match.awayScore,
      pk: match.awayPk,
      won: awayWon,
      lost: homeWon,
      color: resolveTeamColor(teamLookup, match.awayTeam, match.seasonId),
      placeholder: isPlaceholderName(awayDisplay),
    },
  ];

  return (
    <div
      className={`rounded-xl border overflow-hidden bg-white shadow-xs ${
        isChamp ? 'border-[#F59E0B]' : 'border-[#D5DFEC]'
      }`}
    >
      <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-black uppercase tracking-wider ${roundPillClass}`}
        >
          {isChamp && <Trophy className="w-3 h-3" />}
          <span>{formatPlayoffRoundLabel(match.round, true)}</span>
        </span>
        <div className="flex items-center gap-2 text-[11px] font-bold text-[#64748B] tabular-nums">
          <span>{match.time ? formatKickoffTime(match.time) : 'Time TBD'}</span>
          {isFinal && (
            <span className="px-1.5 py-0.5 rounded bg-[#E2E8F0] text-[#334155] text-[10px] font-extrabold uppercase">
              Final
            </span>
          )}
        </div>
      </div>

      <div className="divide-y divide-[#E2E8F0]">
        {sides.map((side, idx) => (
          <div
            key={idx}
            className={`px-3 py-2.5 flex items-center justify-between gap-2 ${
              side.won
                ? isChamp
                  ? 'bg-[#FFFBEB] border-l-[3px] border-l-[#D97706]'
                  : 'bg-[#ECFDF5] border-l-[3px] border-l-[#059669]'
                : 'border-l-[3px] border-l-transparent'
            }`}
          >
            <button
              type="button"
              disabled={!side.id || side.placeholder}
              onClick={() => side.id && navigateTo(teamHash(side.id))}
              className={`inline-flex items-center gap-2 min-w-0 text-left ${
                side.id && !side.placeholder
                  ? 'cursor-pointer hover:text-[#059669]'
                  : ''
              }`}
            >
              {side.seed !== null && (
                <span
                  className={`text-[10px] font-black tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
                    side.won
                      ? 'bg-[#0A1526] text-white'
                      : 'bg-[#F1F5F9] text-[#64748B]'
                  }`}
                >
                  #{side.seed}
                </span>
              )}
              {!side.placeholder && (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                  style={{ backgroundColor: side.color }}
                />
              )}
              <span
                className={`text-sm truncate ${
                  side.placeholder
                    ? 'italic text-[#94A3B8] font-medium'
                    : side.won
                      ? 'font-black text-[#0A1526]'
                      : side.lost
                        ? 'font-medium text-[#64748B]'
                        : 'font-bold text-[#0A1526]'
                }`}
              >
                {side.name}
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
              {hasPk && side.pk !== null && (
                <span className="text-xs font-extrabold text-[#059669]">
                  ({side.pk})
                </span>
              )}
              <span
                className={`text-sm min-w-[28px] text-center px-2 py-0.5 rounded ${
                  side.won
                    ? isChamp
                      ? 'bg-[#D97706] text-white font-black'
                      : 'bg-[#059669] text-white font-black'
                    : 'bg-[#F1F5F9] text-[#64748B] font-bold'
                }`}
              >
                {isFinal ? side.score : '-'}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PlayoffBracket: React.FC<PlayoffBracketProps> = ({
  bracket,
  division,
  teamLookup,
}) => {
  const [mobileRoundFilter, setMobileRoundFilter] = useState<'all' | PlayoffRoundKey>('all');

  const availableMobileRounds = useMemo(() => {
    const present = new Set<PlayoffRoundKey>();
    for (const m of bracket.allMatches) {
      const k = normalizeRoundKey(m.round);
      if (k) present.add(k);
    }
    const order: PlayoffRoundKey[] = ['Final', 'SF', 'QF'];
    return order.filter((k) => present.has(k));
  }, [bracket.allMatches]);

  const mobileDayGroups = useMemo(() => {
    const filtered =
      mobileRoundFilter === 'all'
        ? bracket.allMatches
        : bracket.allMatches.filter(
            (m) => normalizeRoundKey(m.round) === mobileRoundFilter
          );
    return groupPlayoffMatchesForMobile(filtered);
  }, [bracket.allMatches, mobileRoundFilter]);

  if (!bracket.isPostseasonUnderway || bracket.allMatches.length === 0) {
    return null;
  }

  const hasQfColumn = bracket.qfSlots.length === 4;
  const hasSfColumn = bracket.sfSlots.length === 2 && (hasQfColumn || bracket.sfSlots.some((s) => s.match !== null));
  const isDivA = division.tier === 1 || division.name.toLowerCase().includes('a');
  const headerAccent = isDivA ? 'border-b-[#059669]' : 'border-b-[#2563EB]';

  return (
    <section
      className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-xs"
      aria-label="Postseason Bracket"
    >
      {/* Broadcast Header */}
      <div
        className={`px-4 sm:px-5 py-3.5 bg-[#0A1526] text-white border-b-4 ${headerAccent} flex flex-wrap items-center justify-between gap-2`}
      >
        <div className="flex items-center gap-2.5">
          <Trophy className="w-4 h-4 text-[#FBBF24] shrink-0" />
          <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
            Postseason Bracket
          </h2>
          <span className="hidden sm:inline-block text-xs font-bold text-[#94A3B8]">
            ({division.name})
          </span>
        </div>

        <div className="flex items-center gap-2">
          {bracket.source === 'generated' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#059669]/25 border border-[#10B981]/50 text-[11px] font-extrabold text-[#6EE7B7]">
              <Sparkles className="w-3 h-3" />
              <span>Seeded from Final Standings</span>
            </span>
          )}
          <span className="text-[11px] font-bold text-[#94A3B8]">
            Single Elimination
          </span>
        </div>
      </div>

      {/* DESKTOP VIEW: True Horizontal Tournament Tree with Connector Lines */}
      <div className="hidden lg:block p-5 lg:p-6 bg-[#F8FAFC] overflow-x-auto">
        {bracket.hasStandardTree ? (
          <div className="min-w-[680px]">
            {/* Round Column Headers */}
            <div
              className={`grid gap-0 mb-4 ${
                hasQfColumn
                  ? 'grid-cols-[1fr_1fr_1fr]'
                  : hasSfColumn
                    ? 'grid-cols-[1fr_1fr]'
                    : 'grid-cols-1 max-w-sm mx-auto'
              }`}
            >
              {hasQfColumn && (
                <div className="pr-6">
                  <div className="px-3 py-1.5 rounded-lg bg-[#0A1526] text-white text-[11px] font-black uppercase tracking-wider flex items-center justify-between">
                    <span>Quarterfinals</span>
                    <span className="tabular-nums text-[#94A3B8]">
                      {bracket.qfSlots.filter((s) => s.match).length}
                    </span>
                  </div>
                </div>
              )}
              {hasSfColumn && (
                <div className={hasQfColumn ? 'px-5' : 'pr-6'}>
                  <div className="px-3 py-1.5 rounded-lg bg-[#0A1526] text-white text-[11px] font-black uppercase tracking-wider flex items-center justify-between">
                    <span>Semifinals</span>
                    <span className="tabular-nums text-[#94A3B8]">
                      {bracket.sfSlots.filter((s) => s.match).length}
                    </span>
                  </div>
                </div>
              )}
              <div className={hasSfColumn ? 'pl-5' : ''}>
                <div className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#D97706] to-[#F59E0B] text-[#0A1526] text-[11px] font-black uppercase tracking-wider flex items-center justify-between">
                  <span>Championship Final</span>
                  <Trophy className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>

            {/* Bracket Tree Body */}
            <div
              className={`grid gap-0 items-stretch ${
                hasQfColumn
                  ? 'grid-cols-[1fr_1fr_1fr]'
                  : hasSfColumn
                    ? 'grid-cols-[1fr_1fr]'
                    : 'grid-cols-1 max-w-sm mx-auto'
              }`}
            >
              {/* Column 1: Quarterfinals (2 pairs of 2 slots) */}
              {hasQfColumn && (
                <div className="flex flex-col">
                  {[0, 2].map((pairStart) => (
                    <div key={pairStart} className="flex-1 flex flex-col">
                      {/* Top QF of pair */}
                      <div className="flex-1 flex items-stretch">
                        <div className="flex-1 py-2 flex items-center">
                          <BracketMatchCard
                            slot={bracket.qfSlots[pairStart]}
                            seedByTeam={bracket.seedByTeam}
                            teamLookup={teamLookup}
                            seasonId={division.seasonId}
                          />
                        </div>
                        <div className="w-6 flex flex-col shrink-0" aria-hidden="true">
                          <div className="flex-1" />
                          <div className="flex-1 border-t-2 border-r-2 border-[#CBD5E1] rounded-tr-md" />
                        </div>
                      </div>

                      {/* Bottom QF of pair */}
                      <div className="flex-1 flex items-stretch">
                        <div className="flex-1 py-2 flex items-center">
                          <BracketMatchCard
                            slot={bracket.qfSlots[pairStart + 1]}
                            seedByTeam={bracket.seedByTeam}
                            teamLookup={teamLookup}
                            seasonId={division.seasonId}
                          />
                        </div>
                        <div className="w-6 flex flex-col shrink-0" aria-hidden="true">
                          <div className="flex-1 border-b-2 border-r-2 border-[#CBD5E1] rounded-br-md" />
                          <div className="flex-1" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Column 2: Semifinals (2 slots, each centered on its QF pair) */}
              {hasSfColumn && (
                <div className="flex flex-col">
                  {bracket.sfSlots.map((sfSlot, idx) => (
                    <div key={sfSlot.id} className="flex-1 flex items-stretch">
                      {hasQfColumn && (
                        <div className="w-5 flex items-center shrink-0" aria-hidden="true">
                          <div className="w-full border-t-2 border-[#CBD5E1]" />
                        </div>
                      )}
                      <div className="flex-1 py-2 flex items-center">
                        <BracketMatchCard
                          slot={sfSlot}
                          seedByTeam={bracket.seedByTeam}
                          teamLookup={teamLookup}
                          seasonId={division.seasonId}
                        />
                      </div>
                      <div className="w-6 flex flex-col shrink-0" aria-hidden="true">
                        {idx === 0 ? (
                          <>
                            <div className="flex-1" />
                            <div className="flex-1 border-t-2 border-r-2 border-[#CBD5E1] rounded-tr-md" />
                          </>
                        ) : (
                          <>
                            <div className="flex-1 border-b-2 border-r-2 border-[#CBD5E1] rounded-br-md" />
                            <div className="flex-1" />
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Column 3: Championship Final */}
              <div className="flex items-stretch">
                {hasSfColumn && (
                  <div className="w-5 flex items-center shrink-0" aria-hidden="true">
                    <div className="w-full border-t-2 border-[#CBD5E1]" />
                  </div>
                )}
                <div className="flex-1 py-2 flex items-center">
                  {bracket.finalSlot && (
                    <BracketMatchCard
                      slot={bracket.finalSlot}
                      seedByTeam={bracket.seedByTeam}
                      teamLookup={teamLookup}
                      seasonId={division.seasonId}
                      isFinalRound
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* Extra / Non-standard Playoff Matches (if any) */}
        {bracket.extraMatches.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#E2E8F0] space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#64748B]">
              Additional Playoff Matches
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {bracket.extraMatches.map((m) => (
                <BracketMatchCard
                  key={m.id}
                  slot={{
                    id: m.id,
                    roundKey: normalizeRoundKey(m.round) || 'SF',
                    match: m,
                  }}
                  seedByTeam={bracket.seedByTeam}
                  teamLookup={teamLookup}
                  seasonId={division.seasonId}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* MOBILE & TABLET VIEW: Stacked Day-Grouped List (Newest Date First, Earliest Kickoff First) */}
      <div className="lg:hidden p-4 bg-[#F8FAFC] space-y-4">
        {availableMobileRounds.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setMobileRoundFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                mobileRoundFilter === 'all'
                  ? 'bg-[#0A1526] text-white'
                  : 'bg-white border border-[#D5DFEC] text-[#475569]'
              }`}
            >
              All Rounds
            </button>
            {availableMobileRounds.map((roundKey) => (
              <button
                key={roundKey}
                type="button"
                onClick={() => setMobileRoundFilter(roundKey)}
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                  mobileRoundFilter === roundKey
                    ? 'bg-[#059669] text-white'
                    : 'bg-white border border-[#D5DFEC] text-[#475569]'
                }`}
              >
                {formatPlayoffRoundLabel(roundKey, false)}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-4">
          {mobileDayGroups.map((group) => (
            <div key={group.dateKey} className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                <h3 className="text-xs font-black uppercase tracking-wider text-[#334155]">
                  {group.label}
                </h3>
                <span className="h-px flex-1 bg-[#D5DFEC]" />
              </div>

              <div className="space-y-2.5">
                {group.matches.map((m) => (
                  <MobileMatchCard
                    key={m.id}
                    match={m}
                    seedByTeam={bracket.seedByTeam}
                    teamLookup={teamLookup}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
