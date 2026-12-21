import { Division, Match } from '../types/league';
import { parseIsoDateParts, parseTimeMinutes } from './dateTime';

const VENUE_LOCATION = 'F.O. Moxley Community Center, 225 E 3rd Ave, Bowling Green, KY 42101';
const MATCH_DURATION_MINUTES = 50;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function escapeIcsText(text: string): string {
  return (text || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatLocalIcsDateTime(
  year: number,
  month: number,
  day: number,
  totalMinutes: number
): string {
  const dt = new Date(Date.UTC(year, month - 1, day, 0, totalMinutes));
  return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}T${pad2(dt.getUTCHours())}${pad2(dt.getUTCMinutes())}00`;
}

function buildMatchEvent(match: Match, divisionName?: string): string | null {
  const parts = parseIsoDateParts(match.date);
  if (!parts) return null;

  const startMins = match.time ? parseTimeMinutes(match.time) : 18 * 60;
  const dtStart = formatLocalIcsDateTime(parts.year, parts.month, parts.day, startMins);
  const dtEnd = formatLocalIcsDateTime(
    parts.year,
    parts.month,
    parts.day,
    startMins + MATCH_DURATION_MINUTES
  );

  const now = new Date();
  const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

  const stageLabel =
    match.stage === 'playoff'
      ? match.round || 'Playoffs'
      : match.gameweek > 0
        ? `GW ${match.gameweek}`
        : 'League Match';

  const summary = `BG Futsal: ${match.homeTeam} vs ${match.awayTeam}`;
  const descriptionParts = [
    divisionName ? `${divisionName} (${stageLabel})` : stageLabel,
    'All kickoff times are in Central Time (CT).',
    'Venue: F.O. Moxley Community Center',
  ];

  const uid = `${match.id.replace(/[^a-zA-Z0-9_-]/g, '')}@bgfutsal.com`;

  return [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=America/Chicago:${dtStart}`,
    `DTEND;TZID=America/Chicago:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join(' | '))}`,
    `LOCATION:${escapeIcsText(VENUE_LOCATION)}`,
    'END:VEVENT',
  ].join('\r\n');
}

export function buildMatchesIcs(
  matches: Match[],
  calendarName: string,
  divisionMap?: Map<string, Division>
): string | null {
  const events = matches
    .map((m) => buildMatchEvent(m, divisionMap?.get(m.divisionId)?.name))
    .filter((ev): ev is string => Boolean(ev));

  if (events.length === 0) return null;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BGFutsal.com//Match Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    'X-WR-TIMEZONE:America/Chicago',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
