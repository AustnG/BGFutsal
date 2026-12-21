import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Sparkles, Trophy } from 'lucide-react';
import { Division, Match, Season } from '../types/league';
import { formatKickoffTime, formatMatchDayHeader } from '../utils/dateTime';
import {
  BracketModel,
  formatPlayoffRoundLabel,
  normalizeRoundKey,
  PlayoffRoundKey,
} from '../utils/playoffs';
import { navigateTo, PAGE_TO_HASH, teamHash } from '../utils/router';
import {
  normalizeName,
  resolveTeamColor,
  resolveTeamId,
  TeamLookupIndex,
} from '../utils/standings';

export interface ActivePostseasonDivision {
  division: Division;
  bracket: BracketModel;
  championName: string | null;
}

interface HomePlayoffCardProps {
  currentSeason: Season;
  postseasonDivisions: ActivePostseasonDivision[];
  teamLookup: TeamLookupIndex;
}

function getDefaultRound(bracket: BracketModel): PlayoffRoundKey {
  const order: PlayoffRoundKey[] = ['QF', 'SF', 'Final'];
  const present = order.filter((r) =>
    bracket.allMatches.some((m) => normalizeRoundKey(m.round) === r)
  );
  if (present.length === 0) return 'QF';

  // Pick the earliest round that still has an unplayed match
  for (const r of present) {
    const roundMatches = bracket.allMatches.filter(
      (m) => normalizeRoundKey(m.round) === r
    );
    if (roundMatches.some((m) => m.status !== 'final')) {
      return r;
    }
  }
  // If all rounds are final, show the Championship Final
  return present[present.length - 1];
}

function isPlaceholderName(name: string): boolean {
  const clean = name.trim().toLowerCase();
  return !clean || clean === 'tbd' || clean === 'bye' || clean.startsWith('winner ');
}

function getOutcome(m: Match) {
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

export const HomePlayoffCard: React.FC<HomePlayoffCardProps> = ({
  currentSeason,
  postseasonDivisions,
  teamLookup,
}) => {
  const [selectedDivId, setSelectedDivId] = useState<string>(
    postseasonDivisions[0]?.division.id || ''
  );

  useEffect(() => {
    if (
      postseasonDivisions.length > 0 &&
      !postseasonDivisions.some((p) => p.division.id === selectedDivId)
    ) {
      setSelectedDivId(postseasonDivisions[0].division.id);
    }
  }, [postseasonDivisions, selectedDivId]);

  const active =
    postseasonDivisions.find((p) => p.division.id === selectedDivId) ||
    postseasonDivisions[0];

  const availableRounds = useMemo<PlayoffRoundKey[]>(() => {
    if (!active) return [];
    const order: PlayoffRoundKey[] = ['QF', 'SF', 'Final'];
    return order.filter((r) =>
      active.bracket.allMatches.some((m) => normalizeRoundKey(m.round) === r)
    );
  }, [active]);

  const [selectedRound, setSelectedRound] = useState<PlayoffRoundKey>(() =>
    active ? getDefaultRound(active.bracket) : 'QF'
  );

  useEffect(() => {
    if (active) {
      setSelectedRound(getDefaultRound(active.bracket));
    }
  }, [active?.division.id]);

  if (!active) return null;

  const roundMatches = active.bracket.allMatches.filter(
    (m) => normalizeRoundKey(m.round) === selectedRound
  );

  const byeTeams =
    selectedRound === 'QF'
      ? active.bracket.qfSlots
          .filter((s) => !s.match && s.byeTeam)
          .map((s) => s.byeTeam!)
      : [];

  const isDivA =
    active.division.tier === 1 || active.division.name.toLowerCase().includes('a');

  return (
    <section
      className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md"
      aria-label="Postseason Playoffs"
    >
      {/* Broadcast Header */}
      <div className="px-4 py-3.5 bg-[#0A1526] text-white border-b-2 border-b-[#F59E0B] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              {currentSeason.name} Playoffs
            </h2>
            <span className="block text-[11px] font-semibold text-[#94A3B8]">
              {active.bracket.source === 'generated'
                ? 'Seeded from Final Standings'
                : 'Single Elimination'}
            </span>
          </div>
          <Trophy className="w-4 h-4 text-[#FBBF24] shrink-0" />
        </div>

        {/* Division Switcher (only when multiple divisions are in postseason) */}
        {postseasonDivisions.length > 1 && (
          <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[#12223C] border border-white/10">
            {postseasonDivisions.map(({ division }) => {
              const isSelected = division.id === active.division.id;
              const divIsA =
                division.tier === 1 || division.name.toLowerCase().includes('a');
              return (
                <button
                  key={division.id}
                  type="button"
                  onClick={() => setSelectedDivId(division.id)}
                  className={`py-1 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                    isSelected
                      ? divIsA
                        ? 'bg-[#059669] text-white'
                        : 'bg-[#2563EB] text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {division.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Champion Banner (shown only once finalized) */}
      {active.championName && (
        <div className="px-3.5 py-2 bg-[#FFFBEB] border-b border-[#FDE68A] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#92400E]">
            <Trophy className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Champion</span>
          </span>
          <span className="text-xs font-black text-[#0A1526] truncate">
            {active.championName}
          </span>
        </div>
      )}

      {/* Round Filter Strip */}
      {availableRounds.length > 1 && (
        <div className="px-3 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-1.5">
          <div className="inline-flex items-center gap-1">
            {availableRounds.map((roundKey) => {
              const isSelected = selectedRound === roundKey;
              const label =
                roundKey === 'QF' ? 'QF' : roundKey === 'SF' ? 'SF' : 'Final';
              return (
                <button
                  key={roundKey}
                  type="button"
                  onClick={() => setSelectedRound(roundKey)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold transition-colors cursor-pointer ${
                    isSelected
                      ? isDivA
                        ? 'bg-[#059669] text-white'
                        : 'bg-[#2563EB] text-white'
                      : 'bg-white border border-[#D5DFEC] text-[#475569] hover:text-[#0A1526]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {active.bracket.source === 'generated' && (
            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#059669]">
              <Sparkles className="w-3 h-3" />
              <span>Auto-Seeded</span>
            </span>
          )}
        </div>
      )}

      {/* First-Round Byes Strip (when applicable, e.g. 6-team Division A) */}
      {byeTeams.length > 0 && (
        <div className="px-3.5 py-2 bg-[#F4F7FB] border-b border-[#E2E8F0] flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-extrabold uppercase tracking-wider text-[#64748B] text-[10px]">
            Byes:
          </span>
          {byeTeams.map((b) => (
            <span
              key={b.teamName}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-[#D5DFEC] font-bold text-[#0A1526]"
            >
              {b.seed !== null && (
                <span className="text-[10px] font-black text-[#059669] tabular-nums">
                  #{b.seed}
                </span>
              )}
              <span>{b.teamName}</span>
            </span>
          ))}
        </div>
      )}

      {/* Round Matchups List */}
      <div className="divide-y divide-[#E2E8F0]">
        {roundMatches.map((m) => {
          const { isFinal, hasPk, homeWon, awayWon } = getOutcome(m);
          const isChamp = normalizeRoundKey(m.round) === 'Final';

          const homeDisplay = (m.homeTeam || '').trim() || 'TBD';
          const awayDisplay = (m.awayTeam || '').trim() || 'TBD';
          const sides = [
            {
              name: homeDisplay,
              id: resolveTeamId(teamLookup, m.homeTeam),
              seed: active.bracket.seedByTeam.get(normalizeName(m.homeTeam)) ?? null,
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
              seed: active.bracket.seedByTeam.get(normalizeName(m.awayTeam)) ?? null,
              score: m.awayScore,
              pk: m.awayPk,
              won: awayWon,
              lost: homeWon,
              color: resolveTeamColor(teamLookup, m.awayTeam, m.seasonId),
              placeholder: isPlaceholderName(awayDisplay),
            },
          ];

          return (
            <div key={m.id} className="px-3.5 py-2.5 space-y-1.5 hover:bg-[#F8FAFC] transition-colors">
              <div className="flex items-center justify-between text-[10px] font-bold text-[#64748B]">
                <span className="uppercase tracking-wider">
                  {formatPlayoffRoundLabel(m.round, true)}
                </span>
                <span className="tabular-nums">
                  {m.date
                    ? `${formatMatchDayHeader(m.date)}${m.time ? ` · ${formatKickoffTime(m.time)}` : ''}`
                    : 'Schedule TBD'}
                </span>
              </div>

              <div className="space-y-1">
                {sides.map((side, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md ${
                      side.won
                        ? isChamp
                          ? 'bg-[#FFFBEB]'
                          : 'bg-[#ECFDF5]'
                        : ''
                    }`}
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
                        <span className="text-[10px] font-black tabular-nums text-[#64748B] w-4 shrink-0">
                          #{side.seed}
                        </span>
                      )}
                      {!side.placeholder && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: side.color }}
                        />
                      )}
                      <span
                        className={`text-xs truncate ${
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
                        <span className="text-[10px] font-extrabold text-[#059669]">
                          ({side.pk})
                        </span>
                      )}
                      <span
                        className={`text-xs min-w-[22px] text-center px-1.5 py-0.5 rounded ${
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
        })}
      </div>

      {/* Footer CTA to Full Bracket */}
      <div className="p-3 bg-[#F4F7FB] border-t border-[#E2E8F0]">
        <a
          href={PAGE_TO_HASH.schedule}
          onClick={(e) => {
            e.preventDefault();
            navigateTo(PAGE_TO_HASH.schedule);
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#0A1526] hover:bg-[#162947] text-white text-xs font-extrabold transition-colors"
        >
          <span>View Full Bracket</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </section>
  );
};
