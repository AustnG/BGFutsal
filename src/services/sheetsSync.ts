import fallbackData from '../data/fallbackSnapshot.json';
import {
  Division,
  Honor,
  LeagueDatabase,
  Match,
  MatchForfeit,
  MatchStatus,
  NewsItem,
  Season,
  SeasonStatus,
  SeasonTeam,
  SeasonTeamStatus,
  Team,
} from '../types/league';

export const PUBLISHED_SHEET_BASE =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTsCEKgTCuWzARJo4Qep3Cxxpzhz_hhnK6VNTmM7IkR2eukXjlufkkF_Np7lPofOl_Q6oIZCVXmY2if/pub';

export const SHEET_GIDS = {
  seasons: '1017102117',
  divisions: '798176882',
  teams: '1403671361',
  seasonTeams: '898919565',
  matches: '0',
  honors: '78628730',
  news: '298781161',
} as const;

const CACHE_KEY = 'bgfutsal_db_v4';
const CACHE_TIME_KEY = 'bgfutsal_db_v4_ts';

export function getFallbackDatabase(): LeagueDatabase {
  return fallbackData as unknown as LeagueDatabase;
}

export function loadCachedDatabase(): { data: LeagueDatabase; syncedAt: number | null } {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const ts = localStorage.getItem(CACHE_TIME_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LeagueDatabase>;
      if (
        Array.isArray(parsed.seasons) &&
        Array.isArray(parsed.divisions) &&
        Array.isArray(parsed.teams) &&
        Array.isArray(parsed.seasonTeams) &&
        Array.isArray(parsed.matches)
      ) {
        return {
          data: parsed as LeagueDatabase,
          syncedAt: ts ? Number(ts) : null,
        };
      }
    }
  } catch {
    // Ignore storage read errors and use bundled snapshot
  }
  return { data: getFallbackDatabase(), syncedAt: null };
}

function saveCachedDatabase(data: LeagueDatabase): number {
  const now = Date.now();
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    localStorage.setItem(CACHE_TIME_KEY, String(now));
  } catch {
    // Ignore quota errors
  }
  return now;
}

function stripEmDashes(value: string): string {
  return value.replace(/\u2014/g, ' - ').replace(/\u2013/g, '-');
}

export function parseCsv(text: string): Record<string, string>[] {
  const clean = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const current = rows[r];
    if (current.every((cell) => cell === '')) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (key) obj[key] = current[c] ?? '';
    }
    records.push(obj);
  }

  return records;
}

function toIntOrNull(val: string | undefined): number | null {
  if (!val || val.trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function toIntOrDefault(val: string | undefined, fallback: number): number {
  const n = toIntOrNull(val);
  return n === null ? fallback : n;
}

async function fetchTabCsv(gid: string): Promise<Record<string, string>[]> {
  const url = `${PUBLISHED_SHEET_BASE}?gid=${gid}&single=true&output=csv`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to fetch sheet gid=${gid} (${res.status})`);
  }
  const text = await res.text();
  return parseCsv(text);
}

export async function fetchLiveLeagueDatabase(): Promise<{ data: LeagueDatabase; syncedAt: number }> {
  const [
    seasonsRaw,
    divisionsRaw,
    teamsRaw,
    seasonTeamsRaw,
    matchesRaw,
    honorsRaw,
    newsRaw,
  ] = await Promise.all([
    fetchTabCsv(SHEET_GIDS.seasons),
    fetchTabCsv(SHEET_GIDS.divisions),
    fetchTabCsv(SHEET_GIDS.teams),
    fetchTabCsv(SHEET_GIDS.seasonTeams),
    fetchTabCsv(SHEET_GIDS.matches),
    fetchTabCsv(SHEET_GIDS.honors),
    fetchTabCsv(SHEET_GIDS.news),
  ]);

  const seasons: Season[] = seasonsRaw
    .filter((r) => r.season_id)
    .map((r) => ({
      id: r.season_id,
      name: r.name || r.season_id,
      startDate: r.start_date || '',
      endDate: r.end_date || '',
      status: ((r.status || 'completed').toLowerCase() as SeasonStatus) || 'completed',
      isCurrent: (r.is_current || '').toUpperCase() === 'TRUE',
      notes: stripEmDashes(r.notes || ''),
    }));

  const divisions: Division[] = divisionsRaw
    .filter((r) => r.division_id)
    .map((r) => ({
      id: r.division_id,
      seasonId: r.season_id || '',
      name: r.name || r.division_id,
      tier: toIntOrDefault(r.tier, 1),
      playoffSpots: toIntOrDefault(r.playoff_spots, 8),
      totalGameWeeks: toIntOrNull(r.total_game_weeks),
    }));

  const teams: Team[] = teamsRaw
    .filter((r) => r.team_id)
    .map((r) => ({
      id: r.team_id,
      name: r.name || r.team_id,
      defaultColor: r.default_color || '',
      foundedSeason: r.founded_season || '',
      formerNames: (r.former_names || '')
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean),
      notes: stripEmDashes(r.notes || ''),
    }));

  const seasonTeams: SeasonTeam[] = seasonTeamsRaw
    .filter((r) => r.season_id && (r.team_id || r.team_name))
    .map((r) => ({
      seasonId: r.season_id,
      divisionId: r.division_id || '',
      teamId: r.team_id || '',
      teamName: r.team_name || '',
      color: r.color || '',
      status: ((r.status || 'active').toLowerCase() as SeasonTeamStatus) || 'active',
      statusNote: stripEmDashes(r.status_note || ''),
      pointsAdjustment: toIntOrDefault(r.points_adjustment, 0),
      adjustmentReason: stripEmDashes(r.adjustment_reason || ''),
    }));

  const matches: Match[] = matchesRaw
    .filter((r) => r.match_id)
    .map((r) => {
      const stage = (r.stage || 'regular').toLowerCase() === 'playoff' ? 'playoff' : 'regular';
      const round = r.round || '';
      const rawStatus = (r.status || 'scheduled').toLowerCase();
      const status: MatchStatus =
        rawStatus === 'final' || rawStatus === 'cancelled' || rawStatus === 'unrecorded'
          ? rawStatus
          : 'scheduled';
      const rawForfeit = (r.forfeit || '').trim().toLowerCase();
      const forfeit: MatchForfeit =
        rawForfeit === 'home' || rawForfeit === 'away'
          ? rawForfeit
          : rawForfeit === 'both' || rawForfeit === 'mutual'
            ? 'both'
            : 'none';

      return {
        id: r.match_id,
        seasonId: r.season_id || '',
        divisionId: r.division_id || '',
        stage,
        round,
        gameweek: stage === 'regular' ? toIntOrDefault(round, 0) : 0,
        date: r.date || '',
        time: r.time || '',
        homeTeam: r.home_team || '',
        awayTeam: r.away_team || '',
        homeScore: toIntOrNull(r.home_score),
        awayScore: toIntOrNull(r.away_score),
        homePk: toIntOrNull(r.home_pk),
        awayPk: toIntOrNull(r.away_pk),
        status,
        forfeit,
        notes: stripEmDashes(r.notes || ''),
      };
    });

  const honors: Honor[] = honorsRaw
    .filter((r) => r.honor_id || r.recipient || r.team_name)
    .map((r, idx) => {
      const parsedRank = toIntOrDefault(r.rank, 1);
      return {
        id: r.honor_id || `honor-${idx}`,
        seasonId: r.season_id || '',
        divisionId: r.division_id || '',
        awardType: r.award_type || '',
        rank: parsedRank >= 1 ? parsedRank : 1,
        recipient: r.recipient || '',
        teamName: r.team_name || '',
        statDetail: stripEmDashes(r.stat_detail || ''),
        photoUrl: (r.photo_url || r.image_url || '').trim() || undefined,
      };
    });

  const news: NewsItem[] = newsRaw
    .filter((r) => r.title)
    .map((r, idx) => ({
      id: r.news_id || `news-${idx}`,
      date: r.date || '',
      title: stripEmDashes(r.title || ''),
      category: r.category || 'Announcement',
      pinned: (r.pinned || '').toUpperCase() === 'TRUE',
      author: r.author || 'League Office',
      summary: stripEmDashes(r.summary || ''),
      content: stripEmDashes(r.content || ''),
      ctaUrl: r.cta_url || '',
      imageUrl: r.image_url || '',
    }));

  if (seasons.length === 0 || matches.length === 0) {
    throw new Error('Live sheet returned empty core tables');
  }

  const data: LeagueDatabase = {
    seasons,
    divisions,
    teams,
    seasonTeams,
    matches,
    honors,
    news,
  };

  const syncedAt = saveCachedDatabase(data);
  return { data, syncedAt };
}
