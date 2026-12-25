import { Division, Honor, Match, StandingRow } from '../types/league';
import {
  formatMatchDayHeader,
  parseIsoDateParts,
  parseTimeMinutes,
} from './dateTime';
import { normalizeName } from './standings';

export type PlayoffRoundKey = 'QF' | 'SF' | 'Final';

export interface BracketSlot {
  id: string;
  roundKey: PlayoffRoundKey;
  match: Match | null;
  byeTeam?: {
    teamName: string;
    seed: number | null;
  };
  placeholderLabel?: string;
}

export interface BracketModel {
  source: 'sheet' | 'generated' | 'none';
  isRegularSeasonComplete: boolean;
  isPostseasonUnderway: boolean;
  allMatches: Match[];
  seedByTeam: Map<string, number>;
  qfSlots: BracketSlot[];
  sfSlots: BracketSlot[];
  finalSlot: BracketSlot | null;
  extraMatches: Match[];
  hasStandardTree: boolean;
}

export interface MobilePlayoffDayGroup {
  dateKey: string;
  label: string;
  matches: Match[];
}

export function getMatchWinnerName(match: Match): string | null {
  if (match.status !== 'final' || match.homeScore === null || match.awayScore === null) {
    return null;
  }
  if (match.homeScore > match.awayScore) return match.homeTeam;
  if (match.awayScore > match.homeScore) return match.awayTeam;
  if (match.homePk !== null && match.awayPk !== null) {
    if (match.homePk > match.awayPk) return match.homeTeam;
    if (match.awayPk > match.homePk) return match.awayTeam;
  }
  return null;
}

export function formatPlayoffRoundLabel(round: string, singular = true): string {
  const key = round.trim().toLowerCase();
  if (key === 'qf' || key === 'quarterfinal' || key === 'quarterfinals') {
    return singular ? 'Quarterfinal' : 'Quarterfinals';
  }
  if (key === 'sf' || key === 'semifinal' || key === 'semifinals') {
    return singular ? 'Semifinal' : 'Semifinals';
  }
  if (key === 'final' || key === 'championship' || key === 'championship final') {
    return 'Championship Final';
  }
  return round.trim() || 'Playoff';
}

export function normalizeRoundKey(round: string): PlayoffRoundKey | null {
  const key = round.trim().toLowerCase();
  if (key === 'qf' || key === 'quarterfinal' || key === 'quarterfinals') return 'QF';
  if (key === 'sf' || key === 'semifinal' || key === 'semifinals') return 'SF';
  if (key === 'final' || key === 'championship' || key === 'championship final') return 'Final';
  return null;
}

/**
 * A division's regular season is complete when:
 * 1. totalGameWeeks is configured (> 0) on the division.
 * 2. At least one non-cancelled regular-season match exists in the final game week.
 * 3. Every non-cancelled regular-season match in the division has status 'final'
 *    with recorded homeScore and awayScore (no scheduled/postponed/unrecorded matches left).
 */
export function isRegularSeasonComplete(
  division: Division,
  divisionMatches: Match[]
): boolean {
  const totalWeeks = division.totalGameWeeks;
  if (!totalWeeks || totalWeeks <= 0) return false;

  const activeRegular = divisionMatches.filter(
    (m) => m.stage === 'regular' && m.status !== 'cancelled'
  );
  if (activeRegular.length === 0) return false;

  const hasFinalWeekMatches = activeRegular.some((m) => m.gameweek === totalWeeks);
  if (!hasFinalWeekMatches) return false;

  return activeRegular.every(
    (m) => m.status === 'final' && m.homeScore !== null && m.awayScore !== null
  );
}

/**
 * Awards are considered finalized once a division champion has been recorded.
 */
export function areAwardsFinalized(divisionHonors: Honor[]): boolean {
  return divisionHonors.some(
    (h) =>
      h.awardType === 'division_winner' &&
      (h.rank ?? 1) === 1 &&
      h.recipient.trim().length > 0
  );
}

/**
 * Deterministically builds seeded single-elimination playoff matches from
 * final regular-season standings. Keyed by division.id so repeated calls
 * always produce the exact same IDs without duplicates.
 */
export function generateSeededBracketMatches(
  division: Division,
  standings: StandingRow[]
): Match[] {
  const spots = Math.min(division.playoffSpots || 8, standings.length);
  if (spots < 2) return [];

  const seeds = standings.slice(0, spots);
  const makeMatch = (
    idSuffix: string,
    round: PlayoffRoundKey,
    homeTeam: string,
    awayTeam: string,
    notes = 'Auto-seeded from final regular-season standings'
  ): Match => ({
    id: `auto-${division.id}-${idSuffix}`,
    seasonId: division.seasonId,
    divisionId: division.id,
    stage: 'playoff',
    round,
    gameweek: 0,
    date: '',
    time: '',
    homeTeam,
    awayTeam,
    homeScore: null,
    awayScore: null,
    homePk: null,
    awayPk: null,
    status: 'scheduled',
    forfeit: 'none',
    notes,
  });

  if (spots === 2) {
    return [makeMatch('final-1', 'Final', seeds[0].teamName, seeds[1].teamName)];
  }

  if (spots <= 4) {
    const generated: Match[] = [];
    const sf1Away = seeds[3] ? seeds[3].teamName : 'BYE';
    if (seeds[3]) {
      generated.push(makeMatch('sf-1', 'SF', seeds[0].teamName, sf1Away));
    }
    generated.push(makeMatch('sf-2', 'SF', seeds[1].teamName, seeds[2].teamName));
    generated.push(
      makeMatch(
        'final-1',
        'Final',
        seeds[3] ? 'Winner SF 1' : seeds[0].teamName,
        'Winner SF 2'
      )
    );
    return generated;
  }

  // Standard 8-team bracket layout with automatic first-round byes when 5 <= spots < 8:
  // Top half: QF1 (1 vs 8), QF2 (4 vs 5) -> SF1
  // Bottom half: QF3 (2 vs 7), QF4 (3 vs 6) -> SF2
  const qfPairs: [number, number][] = [
    [1, 8],
    [4, 5],
    [2, 7],
    [3, 6],
  ];

  const generated: Match[] = [];
  const qfFeederLabels: string[] = [];

  qfPairs.forEach(([highSeed, lowSeed], idx) => {
    const highTeam = seeds[highSeed - 1]?.teamName;
    const lowTeam = seeds[lowSeed - 1]?.teamName;

    if (highTeam && lowTeam) {
      generated.push(makeMatch(`qf-${idx + 1}`, 'QF', highTeam, lowTeam));
      qfFeederLabels.push(`Winner QF ${idx + 1}`);
    } else if (highTeam) {
      // Top seed gets a first-round bye directly into SF
      qfFeederLabels.push(highTeam);
    } else {
      qfFeederLabels.push('TBD');
    }
  });

  generated.push(makeMatch('sf-1', 'SF', qfFeederLabels[0], qfFeederLabels[1]));
  generated.push(makeMatch('sf-2', 'SF', qfFeederLabels[2], qfFeederLabels[3]));
  generated.push(makeMatch('final-1', 'Final', 'Winner SF 1', 'Winner SF 2'));

  return generated;
}

function matchInvolvesTeam(match: Match, teamName: string): boolean {
  const target = normalizeName(teamName);
  if (!target) return false;
  return (
    normalizeName(match.homeTeam) === target || normalizeName(match.awayTeam) === target
  );
}

function matchWonByOrInvolves(match: Match, teamName: string): boolean {
  const winner = getMatchWinnerName(match);
  if (winner && normalizeName(winner) === normalizeName(teamName)) return true;
  return matchInvolvesTeam(match, teamName);
}

function getSeed(seedByTeam: Map<string, number>, teamName: string): number | null {
  return seedByTeam.get(normalizeName(teamName)) ?? null;
}

/**
 * Builds a structured bracket model from either live sheet playoff matches
 * or deterministic auto-generated bracket matches when regular season is complete.
 */
export function buildBracketModel(
  division: Division,
  divisionMatches: Match[],
  standings: StandingRow[]
): BracketModel {
  const seedByTeam = new Map<string, number>();
  for (const row of standings) {
    seedByTeam.set(normalizeName(row.teamName), row.rank);
  }

  const sheetPlayoffs = divisionMatches.filter((m) => m.stage === 'playoff');
  const regComplete = isRegularSeasonComplete(division, divisionMatches);

  let source: 'sheet' | 'generated' | 'none' = 'none';
  let allMatches: Match[] = [];

  if (sheetPlayoffs.length > 0) {
    source = 'sheet';
    allMatches = sheetPlayoffs;
  } else if (regComplete) {
    const generated = generateSeededBracketMatches(division, standings);
    if (generated.length > 0) {
      source = 'generated';
      allMatches = generated;
    }
  }

  if (allMatches.length === 0) {
    return {
      source: 'none',
      isRegularSeasonComplete: regComplete,
      isPostseasonUnderway: false,
      allMatches: [],
      seedByTeam,
      qfSlots: [],
      sfSlots: [],
      finalSlot: null,
      extraMatches: [],
      hasStandardTree: false,
    };
  }

  const qfMatches: Match[] = [];
  const sfMatches: Match[] = [];
  const finalMatches: Match[] = [];
  const extraMatches: Match[] = [];

  for (const m of allMatches) {
    const key = normalizeRoundKey(m.round);
    if (key === 'QF') qfMatches.push(m);
    else if (key === 'SF') sfMatches.push(m);
    else if (key === 'Final') finalMatches.push(m);
    else extraMatches.push(m);
  }

  // If there are unexpected counts (e.g. >4 QF, >2 SF, >1 Final), preserve extra matches
  const primaryFinal = finalMatches[0] || null;
  if (finalMatches.length > 1) {
    extraMatches.push(...finalMatches.slice(1));
  }

  // Order SFs to match Final's home/away feeders when possible
  const orderedSfs: (Match | null)[] = [null, null];
  const remainingSfs = [...sfMatches];

  const takeSfForTeam = (teamName: string): Match | null => {
    const idx = remainingSfs.findIndex((m) => matchWonByOrInvolves(m, teamName));
    if (idx >= 0) return remainingSfs.splice(idx, 1)[0];
    return null;
  };

  if (primaryFinal && remainingSfs.length > 0) {
    orderedSfs[0] = takeSfForTeam(primaryFinal.homeTeam);
    orderedSfs[1] = takeSfForTeam(primaryFinal.awayTeam);
  }

  // Fill any remaining SF slots in seed/input order
  for (let i = 0; i < 2; i++) {
    if (!orderedSfs[i] && remainingSfs.length > 0) {
      orderedSfs[i] = remainingSfs.shift()!;
    }
  }
  if (remainingSfs.length > 0) {
    extraMatches.push(...remainingSfs);
  }

  // Order QFs to align with SF1 (slots 0, 1) and SF2 (slots 2, 3)
  const qfSlots: BracketSlot[] = [];
  const remainingQfs = [...qfMatches];

  const takeQfForTeam = (teamName: string): Match | null => {
    const idx = remainingQfs.findIndex((m) => matchWonByOrInvolves(m, teamName));
    if (idx >= 0) return remainingQfs.splice(idx, 1)[0];
    return null;
  };

  const isPlaceholderTeam = (name: string): boolean => {
    const clean = name.trim().toLowerCase();
    return (
      !clean ||
      clean === 'tbd' ||
      clean === 'bye' ||
      clean.startsWith('winner ')
    );
  };

  const hasAnyQf = qfMatches.length > 0;
  if (hasAnyQf) {
    if (source === 'generated') {
      // Auto-generated matches already carry exact slot indices in their IDs (qf-1..qf-4)
      for (let i = 0; i < 4; i++) {
        const expectedId = `auto-${division.id}-qf-${i + 1}`;
        const foundIdx = remainingQfs.findIndex((m) => m.id === expectedId);
        if (foundIdx >= 0) {
          qfSlots.push({
            id: `qf-slot-${i + 1}`,
            roundKey: 'QF',
            match: remainingQfs.splice(foundIdx, 1)[0],
          });
        } else {
          // Determine the bye team from the corresponding SF slot
          const sf = orderedSfs[Math.floor(i / 2)];
          const byeName = sf ? (i % 2 === 0 ? sf.homeTeam : sf.awayTeam) : '';
          qfSlots.push({
            id: `qf-slot-${i + 1}`,
            roundKey: 'QF',
            match: null,
            byeTeam:
              byeName && !isPlaceholderTeam(byeName)
                ? { teamName: byeName, seed: getSeed(seedByTeam, byeName) }
                : undefined,
            placeholderLabel: 'First-Round Bye',
          });
        }
      }
    } else {
      // Trace backwards from SF1 and SF2 into the 4 QF slots
      const slotTargets: { sfIdx: number; team: string | null }[] = [
        { sfIdx: 0, team: orderedSfs[0]?.homeTeam ?? null },
        { sfIdx: 0, team: orderedSfs[0]?.awayTeam ?? null },
        { sfIdx: 1, team: orderedSfs[1]?.homeTeam ?? null },
        { sfIdx: 1, team: orderedSfs[1]?.awayTeam ?? null },
      ];

      const matchedQfs: (Match | null)[] = slotTargets.map(({ team }) =>
        team && !isPlaceholderTeam(team) ? takeQfForTeam(team) : null
      );

      // Fill unmatched slots with any remaining QFs
      for (let i = 0; i < 4; i++) {
        if (!matchedQfs[i] && remainingQfs.length > 0) {
          // Prefer keeping a known bye team's slot empty if fewer than 4 QFs exist
          const targetTeam = slotTargets[i].team;
          const isByeTeam =
            qfMatches.length < 4 &&
            targetTeam &&
            !isPlaceholderTeam(targetTeam) &&
            !qfMatches.some((m) => matchInvolvesTeam(m, targetTeam));

          if (!isByeTeam) {
            matchedQfs[i] = remainingQfs.shift()!;
          }
        }
      }
      // If any QFs still remain, fill any open slot
      for (let i = 0; i < 4; i++) {
        if (!matchedQfs[i] && remainingQfs.length > 0) {
          matchedQfs[i] = remainingQfs.shift()!;
        }
      }
      if (remainingQfs.length > 0) {
        extraMatches.push(...remainingQfs);
      }

      for (let i = 0; i < 4; i++) {
        const m = matchedQfs[i];
        const targetTeam = slotTargets[i].team;
        if (m) {
          qfSlots.push({ id: `qf-slot-${i + 1}`, roundKey: 'QF', match: m });
        } else if (targetTeam && !isPlaceholderTeam(targetTeam)) {
          qfSlots.push({
            id: `qf-slot-${i + 1}`,
            roundKey: 'QF',
            match: null,
            byeTeam: {
              teamName: targetTeam,
              seed: getSeed(seedByTeam, targetTeam),
            },
            placeholderLabel: 'First-Round Bye',
          });
        } else {
          qfSlots.push({
            id: `qf-slot-${i + 1}`,
            roundKey: 'QF',
            match: null,
            placeholderLabel: 'TBD',
          });
        }
      }
    }
  }

  const sfSlots: BracketSlot[] = orderedSfs.map((m, idx) => ({
    id: `sf-slot-${idx + 1}`,
    roundKey: 'SF',
    match: m,
    placeholderLabel: `Semifinal ${idx + 1} TBD`,
  }));

  const finalSlot: BracketSlot | null =
    primaryFinal || sfMatches.length > 0 || qfMatches.length > 0
      ? {
          id: 'final-slot',
          roundKey: 'Final',
          match: primaryFinal,
          placeholderLabel: 'Championship Final TBD',
        }
      : null;

  const hasStandardTree =
    qfSlots.length > 0 ||
    sfSlots.some((s) => s.match !== null) ||
    finalSlot?.match !== null;

  return {
    source,
    isRegularSeasonComplete: regComplete,
    isPostseasonUnderway: true,
    allMatches,
    seedByTeam,
    qfSlots,
    sfSlots,
    finalSlot,
    extraMatches,
    hasStandardTree,
  };
}

function getDateOnlyTimestamp(dateStr: string): number {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return 0;
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

function roundSortWeight(round: string): number {
  const key = normalizeRoundKey(round);
  if (key === 'Final') return 3;
  if (key === 'SF') return 2;
  if (key === 'QF') return 1;
  return 0;
}

/**
 * Groups playoff matches for mobile stacked view:
 * - Days ordered newest date first
 * - Within each date, matches ordered earliest to latest kickoff time
 * - Undated matches (e.g. newly auto-generated bracket) placed in "Schedule TBD"
 */
export function groupPlayoffMatchesForMobile(matches: Match[]): MobilePlayoffDayGroup[] {
  const byDate = new Map<string, { dateTs: number; label: string; matches: Match[] }>();

  for (const m of matches) {
    const dateTs = getDateOnlyTimestamp(m.date);
    const key = dateTs > 0 ? m.date.trim() : 'tbd';
    let group = byDate.get(key);
    if (!group) {
      group = {
        dateTs,
        label: dateTs > 0 ? formatMatchDayHeader(m.date) : 'Schedule TBD',
        matches: [],
      };
      byDate.set(key, group);
    }
    group.matches.push(m);
  }

  const groups = Array.from(byDate.entries()).map(([dateKey, group]) => {
    const sortedMatches = [...group.matches].sort((a, b) => {
      if (group.dateTs > 0) {
        const ta = parseTimeMinutes(a.time);
        const tb = parseTimeMinutes(b.time);
        if (ta !== tb) return ta - tb;
      } else {
        // For undated auto-generated matches, show earliest round first (QF -> SF -> Final)
        const ra = roundSortWeight(a.round);
        const rb = roundSortWeight(b.round);
        if (ra !== rb) return ra - rb;
      }
      return a.id.localeCompare(b.id);
    });

    return {
      dateKey,
      dateTs: group.dateTs,
      label: group.label,
      matches: sortedMatches,
    };
  });

  // Sort dated groups newest first; keep undated 'tbd' at the end
  groups.sort((a, b) => {
    if (a.dateTs === 0 && b.dateTs === 0) return 0;
    if (a.dateTs === 0) return 1;
    if (b.dateTs === 0) return -1;
    return b.dateTs - a.dateTs;
  });

  return groups.map(({ dateKey, label, matches: dayMatches }) => ({
    dateKey,
    label,
    matches: dayMatches,
  }));
}
