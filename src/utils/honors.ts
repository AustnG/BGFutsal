import { Honor, HonorAwardType } from '../types/league';

export interface AwardRaceGroup {
  awardType: HonorAwardType;
  winner: Honor;
  runnersUp: Honor[];
  tiedRanks: Set<number>;
}

/**
 * Returns a positive integer placement rank (defaults to 1 when omitted or invalid).
 */
export function getHonorRank(honor: Pick<Honor, 'rank'>): number {
  return typeof honor.rank === 'number' && Number.isFinite(honor.rank) && honor.rank >= 1
    ? Math.trunc(honor.rank)
    : 1;
}

export function isPrimaryHonor(honor: Pick<Honor, 'rank'>): boolean {
  return getHonorRank(honor) === 1;
}

export function hasDisplayableHonors(divisionHonors: Honor[]): boolean {
  return divisionHonors.some(
    (h) => h.recipient.trim().length > 0 || h.teamName.trim().length > 0
  );
}

export function formatOrdinal(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

export function formatRankBadge(rank: number, isTied: boolean): string {
  const ord = formatOrdinal(rank);
  return isTied ? `T-${ord}` : ord;
}

export function computeTiedRanks(honors: Honor[]): Set<number> {
  const counts = new Map<number, number>();
  for (const h of honors) {
    const r = getHonorRank(h);
    counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  const tied = new Set<number>();
  for (const [r, count] of counts.entries()) {
    if (count > 1) tied.add(r);
  }
  return tied;
}

export function sortHonorsByRank(honors: Honor[]): Honor[] {
  return [...honors].sort((a, b) => getHonorRank(a) - getHonorRank(b));
}

export function groupDivisionAwardRaces(divisionHonors: Honor[]): AwardRaceGroup[] {
  const byType = new Map<HonorAwardType, Honor[]>();
  for (const h of divisionHonors) {
    if (!h.awardType) continue;
    if (!h.recipient.trim() && !h.teamName.trim()) continue;
    const list = byType.get(h.awardType) ?? [];
    list.push(h);
    byType.set(h.awardType, list);
  }

  const orderWeight = (awardType: string): number => {
    if (awardType === 'division_winner') return 0;
    if (awardType === 'golden_boot') return 1;
    if (awardType === 'golden_glove') return 2;
    return 3;
  };

  const groups: AwardRaceGroup[] = [];
  for (const [awardType, entries] of byType.entries()) {
    const sorted = sortHonorsByRank(entries);
    if (sorted.length === 0) continue;
    groups.push({
      awardType,
      winner: sorted[0],
      runnersUp: sorted.slice(1),
      tiedRanks: computeTiedRanks(sorted),
    });
  }

  return groups.sort((a, b) => orderWeight(a.awardType) - orderWeight(b.awardType));
}

export function formatCleanHonorStat(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned || cleaned.includes('?')) return null;
  return cleaned;
}

/**
 * Formats an award recipient label cleanly when only a jersey number or
 * generic "Goalkeeper" placeholder is recorded.
 */
export function formatHonorRecipient(honor: Honor): string {
  const recipient = honor.recipient.trim();
  if (recipient) return recipient;
  if (honor.awardType === 'golden_glove') return 'Goalkeeper';
  return honor.teamName.trim() || 'Recorded Player';
}

export function isGenericGoalkeeperLabel(recipient: string): boolean {
  const lower = recipient.trim().toLowerCase();
  return lower === '' || lower === 'goalkeeper' || lower === 'gk';
}

export function getAwardDisplayTitle(honor: Honor, isTied = false): string {
  const rank = getHonorRank(honor);
  if (honor.awardType === 'division_winner') {
    return rank === 1 ? 'Division Champion' : `Division Finish (${formatRankBadge(rank, isTied)})`;
  }
  const base =
    honor.awardType === 'golden_boot'
      ? 'Golden Boot'
      : honor.awardType === 'golden_glove'
        ? 'Golden Glove'
        : honor.awardType.replace(/_/g, ' ');
  if (rank === 1) return base;
  return `${base} (${formatRankBadge(rank, isTied)})`;
}
