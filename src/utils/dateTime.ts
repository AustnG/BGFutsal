import { Match } from '../types/league';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const WEEKDAY_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

export function parseIsoDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  if (!dateStr) return null;
  const clean = dateStr.trim();
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return {
      year: Number(isoMatch[1]),
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3]),
    };
  }
  const slashMatch = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slashMatch) {
    return {
      year: Number(slashMatch[3]),
      month: Number(slashMatch[1]),
      day: Number(slashMatch[2]),
    };
  }
  return null;
}

export function parseTimeMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const clean = timeStr.trim().toUpperCase();
  const ampm = clean.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = Number(ampm[2]);
    if (ampm[3] === 'PM' && h < 12) h += 12;
    if (ampm[3] === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  }
  const h24 = clean.match(/^(\d{1,2}):(\d{2})/);
  if (h24) {
    return Number(h24[1]) * 60 + Number(h24[2]);
  }
  return 0;
}

export function getMatchTimestamp(match: Pick<Match, 'date' | 'time'>): number {
  const parts = parseIsoDateParts(match.date);
  if (!parts) return 0;
  const mins = parseTimeMinutes(match.time);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return Date.UTC(parts.year, parts.month - 1, parts.day, hours, remMins);
}

export function formatKickoffTime(timeStr: string): string {
  if (!timeStr) return 'TBD';
  const clean = timeStr.trim();
  const mins = parseTimeMinutes(clean);
  if (!clean.match(/\d{1,2}:\d{2}/)) return clean;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatMatchDayHeader(dateStr: string): string {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return dateStr || 'Date TBD';
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const weekday = WEEKDAY_NAMES[dt.getUTCDay()];
  const month = MONTH_NAMES[parts.month - 1];
  return `${weekday}, ${month} ${parts.day}`;
}

export function formatShortDate(dateStr: string): string {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return dateStr || '';
  const month = MONTH_NAMES[parts.month - 1];
  return `${month} ${parts.day}, ${parts.year}`;
}

export function formatDateRange(startDate: string, endDate: string): string {
  const s = parseIsoDateParts(startDate);
  const e = parseIsoDateParts(endDate);
  if (s && e) {
    return `${MONTH_NAMES[s.month - 1]} ${s.year} - ${MONTH_NAMES[e.month - 1]} ${e.year}`;
  }
  if (s) {
    return `Started ${MONTH_NAMES[s.month - 1]} ${s.day}, ${s.year}`;
  }
  return '';
}

export function compareMatchesChronological(a: Match, b: Match): number {
  const ta = getMatchTimestamp(a);
  const tb = getMatchTimestamp(b);
  if (ta !== tb) return ta - tb;
  if (a.gameweek !== b.gameweek) return a.gameweek - b.gameweek;
  return a.id.localeCompare(b.id);
}

/**
 * Picks the best default Game Week to open for a season:
 * 1. Earliest regular gameweek that still has scheduled (unplayed) matches.
 * 2. If playoffs exist and regular season is complete, 'playoffs' if playoffs have scheduled matches,
 *    otherwise the latest played gameweek (or 'playoffs' if playoffs are complete).
 */
export function pickDefaultGameweek(matches: Match[]): number | 'playoffs' | 'all' {
  const regular = matches.filter((m) => m.stage === 'regular' && m.gameweek > 0);
  const playoffs = matches.filter((m) => m.stage === 'playoff');

  const scheduledRegular = regular
    .filter((m) => m.status === 'scheduled')
    .sort(compareMatchesChronological);

  if (scheduledRegular.length > 0) {
    return scheduledRegular[0].gameweek;
  }

  const scheduledPlayoffs = playoffs.filter((m) => m.status === 'scheduled');
  if (scheduledPlayoffs.length > 0) {
    return 'playoffs';
  }

  if (playoffs.length > 0) {
    return 'playoffs';
  }

  const gws = Array.from(new Set(regular.map((m) => m.gameweek))).sort((a, b) => a - b);
  if (gws.length > 0) {
    return gws[gws.length - 1];
  }

  return 'all';
}
