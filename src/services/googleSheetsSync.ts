import { INITIAL_LEAGUE_DATA } from '../data/initialLeagueData';
import {
  AwardType,
  Division,
  ForfeitType,
  Honor,
  LeagueDatabase,
  Match,
  MatchStatus,
  NewsStory,
  Season,
  StoryCategory,
  STORY_CATEGORIES,
  SyncStatus,
  Team,
  TeamProfile,
  TeamStatus,
} from '../types/league';
import { normalizeTeamKey } from '../utils/calculations';
import { parseFlexibleDateMs } from '../utils/dateTime';

const STORAGE_KEY_DATA = 'bgfutsal_league_data_v2';
const STORAGE_KEY_SHEET_URL = 'bgfutsal_sheet_url_v1';
const STORAGE_KEY_LAST_SYNC = 'bgfutsal_last_sync_v1';
const STORAGE_KEY_DATA_SOURCE = 'bgfutsal_data_source_v1';

const AUTO_TEAM_PALETTE = [
  '#059669',
  '#2563EB',
  '#DC2626',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#BE123C',
  '#4F46E5',
];

/**
 * Official Published Google Sheets database endpoints (7-tab schema).
 */
export const DEFAULT_PUBLISHED_SHEET_BASE =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTsCEKgTCuWzARJo4Qep3Cxxpzhz_hhnK6VNTmM7IkR2eukXjlufkkF_Np7lPofOl_Q6oIZCVXmY2if/pub';

export const DEFAULT_PUBLISHED_GIDS: Record<string, string> = {
  Seasons: '1017102117',
  Divisions: '798176882',
  Teams: '1403671361',
  Season_Teams: '898919565',
  Matches: '0',
  Honors: '78628730',
  News: '298781161',
};

const TAB_NAMES = [
  'Seasons',
  'Divisions',
  'Teams',
  'Season_Teams',
  'Matches',
  'Honors',
  'News',
] as const;

export function isPublishedGoogleSheet(urlOrId: string): boolean {
  if (!urlOrId) return false;
  return urlOrId.includes('/spreadsheets/d/e/2PACX-') || urlOrId.startsWith('2PACX-');
}

export function extractSpreadsheetId(urlOrId: string): string | null {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();

  if (isPublishedGoogleSheet(trimmed)) {
    const pubMatch = trimmed.match(
      /(https:\/\/docs\.google\.com\/spreadsheets\/d\/e\/[a-zA-Z0-9-_]+(\/pub)?)/i
    );
    if (pubMatch && pubMatch[1]) {
      return pubMatch[1].replace(/\/$/, '').replace(/\/pub$/, '') + '/pub';
    }
    return DEFAULT_PUBLISHED_SHEET_BASE;
  }

  if (/^[a-zA-Z0-9-_]{20,60}$/.test(trimmed)) {
    return trimmed;
  }

  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/i);
  if (match && match[1]) {
    return match[1];
  }

  return null;
}

function slugifyTeamId(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function normalizeStoryCategory(raw?: string): StoryCategory {
  if (!raw) return 'Announcement';
  const clean = raw.trim().toLowerCase();
  const exact = STORY_CATEGORIES.find((cat) => cat.toLowerCase() === clean);
  if (exact) return exact;
  if (clean.includes('recap') || clean.includes('result') || clean.includes('match')) {
    return 'Matchday Recap';
  }
  if (clean.includes('reg')) return 'Registration';
  if (clean.includes('feature') || clean.includes('story') || clean.includes('article')) {
    return 'Feature Story';
  }
  return 'Announcement';
}

function parseFiniteNumber(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const num = Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

function parseOptionalInt(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '-' || trimmed === '?') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function parseBool(raw?: string): boolean {
  if (!raw) return false;
  return /^(true|yes|1)$/i.test(raw.trim());
}

function parseSeasonStatus(raw: string | undefined, isCurrent: boolean): Season['status'] {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'active') return 'active';
  if (clean === 'completed') return 'completed';
  if (clean === 'upcoming') return 'upcoming';
  if (clean === 'no_data') return 'no_data';
  return isCurrent ? 'active' : 'completed';
}

function parseTeamStatus(raw?: string): TeamStatus {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'withdrawn' || clean.includes('drop') || clean === 'inactive') {
    return 'withdrawn';
  }
  if (clean === 'joined_midseason' || clean.includes('mid') || clean.includes('join')) {
    return 'joined_midseason';
  }
  return 'active';
}

function parseForfeit(raw?: string): ForfeitType {
  const clean = (raw || '').trim().toLowerCase();
  if (clean === 'home' || clean.includes('home')) return 'home';
  if (clean === 'away' || clean.includes('away')) return 'away';
  return 'none';
}

function parseMatchStatus(
  rawStatus: string | undefined,
  homeScore: number | null,
  awayScore: number | null,
  forfeit: ForfeitType
): MatchStatus {
  const clean = (rawStatus || '').trim().toLowerCase();
  if (clean === 'final') return 'final';
  if (clean === 'scheduled' || clean === 'upcoming') return 'upcoming';
  if (clean === 'postponed') return 'postponed';
  if (clean === 'cancelled' || clean === 'canceled') return 'cancelled';
  if (clean === 'unrecorded') return 'unrecorded';
  if (forfeit !== 'none' || (homeScore !== null && awayScore !== null)) return 'final';
  return 'upcoming';
}

function parsePlayoffRoundName(rawRound: string): string {
  const clean = rawRound.trim().toLowerCase();
  if (clean === 'qf' || clean.includes('quarter')) return 'Quarterfinal';
  if (clean === 'sf' || clean.includes('semi')) return 'Semifinal';
  if (clean === 'final' || clean.includes('champ')) return 'Championship Final';
  if (clean === '3rd' || clean.includes('third')) return 'Third Place';
  return rawRound.trim() || 'Playoff';
}

function parseAwardType(raw?: string): AwardType {
  const clean = (raw || '').trim().toLowerCase();
  if (clean.includes('boot') || clean.includes('scorer') || clean.includes('goal')) {
    return 'golden_boot';
  }
  if (clean.includes('glove') || clean.includes('keeper') || clean.includes('gk')) {
    return 'golden_glove';
  }
  return 'division_winner';
}

function isValidLeagueDatabase(candidate: unknown): candidate is LeagueDatabase {
  if (!candidate || typeof candidate !== 'object') return false;
  const db = candidate as Partial<LeagueDatabase>;
  return (
    Array.isArray(db.seasons) &&
    Array.isArray(db.divisions) &&
    Array.isArray(db.teams) &&
    Array.isArray(db.matches) &&
    Array.isArray(db.honors) &&
    Array.isArray(db.news) &&
    db.seasons.length > 0 &&
    db.matches.length > 0
  );
}

/**
 * Robust RFC 4180-compliant CSV parser handling multiline quotes, commas, and newlines.
 */
export function parseCSV(csvText: string): Record<string, string>[] {
  if (!csvText || !csvText.trim()) return [];

  const rowsOfCells: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentCell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      currentRow.push(currentCell.trim());
      currentCell = '';
      if (currentRow.some((c) => c.length > 0)) {
        rowsOfCells.push(currentRow);
      }
      currentRow = [];
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((c) => c.length > 0)) {
      rowsOfCells.push(currentRow);
    }
  }

  if (rowsOfCells.length < 2) return [];

  const rawHeaders = rowsOfCells[0];
  const headers = rawHeaders.map((h) =>
    h
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
  );

  const result: Record<string, string>[] = [];
  for (let i = 1; i < rowsOfCells.length; i++) {
    const values = rowsOfCells[i];
    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = values[idx] !== undefined ? values[idx] : '';
    });
    result.push(rowObj);
  }

  return result;
}

async function fetchSheetTabCSV(
  sheetTarget: string,
  tabName: string,
  signal?: AbortSignal
): Promise<string> {
  let targetUrl = '';

  if (isPublishedGoogleSheet(sheetTarget)) {
    const isDefaultSheet = sheetTarget.startsWith(DEFAULT_PUBLISHED_SHEET_BASE);
    if (!isDefaultSheet) {
      throw new Error(
        `Published web links (/d/e/2PACX-...) only map to default tab GIDs. Use the standard Google Sheet sharing URL (/spreadsheets/d/<ID>/edit) for custom sheets.`
      );
    }
    const gid = DEFAULT_PUBLISHED_GIDS[tabName];
    if (gid === undefined) {
      throw new Error(`No default GID configured for tab "${tabName}".`);
    }
    const baseUrl = sheetTarget.includes('/pub')
      ? sheetTarget.split('?')[0]
      : DEFAULT_PUBLISHED_SHEET_BASE;
    targetUrl = `${baseUrl}?gid=${gid}&single=true&output=csv`;
  } else {
    targetUrl = `https://docs.google.com/spreadsheets/d/${sheetTarget}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
      tabName
    )}`;
  }

  const response = await fetch(targetUrl, { cache: 'no-store', signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch tab "${tabName}" (HTTP ${response.status})`);
  }
  return await response.text();
}

export function loadInitialData(): { data: LeagueDatabase; syncStatus: SyncStatus } {
  try {
    const savedMode = localStorage.getItem(STORAGE_KEY_DATA_SOURCE);
    const savedUrl = localStorage.getItem(STORAGE_KEY_SHEET_URL);
    const lastSync = localStorage.getItem(STORAGE_KEY_LAST_SYNC) || null;
    const cachedData = localStorage.getItem(STORAGE_KEY_DATA);

    if (savedMode === 'built-in') {
      return {
        data: INITIAL_LEAGUE_DATA,
        syncStatus: {
          lastSynced: null,
          isSyncing: false,
          error: null,
          sheetUrl: '',
          dataSource: 'built-in',
          validationIssues: [],
        },
      };
    }

    if (cachedData) {
      const parsed: unknown = JSON.parse(cachedData);
      if (isValidLeagueDatabase(parsed)) {
        return {
          data: parsed,
          syncStatus: {
            lastSynced: lastSync,
            isSyncing: false,
            error: null,
            sheetUrl: savedUrl || DEFAULT_PUBLISHED_SHEET_BASE,
            dataSource: savedUrl ? 'google-sheets' : 'built-in',
            validationIssues: [],
          },
        };
      }
    }
  } catch (err) {
    console.warn('Error reading cached league data:', err);
  }

  return {
    data: INITIAL_LEAGUE_DATA,
    syncStatus: {
      lastSynced: null,
      isSyncing: false,
      error: null,
      sheetUrl: DEFAULT_PUBLISHED_SHEET_BASE,
      dataSource: 'built-in',
      validationIssues: [],
    },
  };
}

export function saveLeagueDataToStorage(
  data: LeagueDatabase,
  sheetUrl: string,
  dataSource: 'built-in' | 'google-sheets' = sheetUrl ? 'google-sheets' : 'built-in'
) {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(data));
      localStorage.setItem(STORAGE_KEY_SHEET_URL, sheetUrl);
      localStorage.setItem(STORAGE_KEY_DATA_SOURCE, dataSource);
      if (dataSource === 'google-sheets') {
        localStorage.setItem(STORAGE_KEY_LAST_SYNC, new Date().toLocaleString());
      } else {
        localStorage.removeItem(STORAGE_KEY_LAST_SYNC);
      }
    }
  } catch (err) {
    console.warn('Failed to save to localStorage:', err);
  }
}

/**
 * Pure parser for the 7-tab CSV payload — exported for unit testing and direct verification.
 */
export function parseLeagueCSVs(
  tabCSVs: Partial<Record<(typeof TAB_NAMES)[number], string | null>>
): { data: LeagueDatabase; validationIssues: string[] } {
  const issues: string[] = [];

  // 1. Seasons
  const rawSeasonRows = (tabCSVs.Seasons ? parseCSV(tabCSVs.Seasons) : []).filter(
    (r) => Boolean((r.season_id || r.id || '').trim())
  );

  let seasons: Season[] =
    tabCSVs.Seasons !== null && rawSeasonRows.length > 0
      ? rawSeasonRows.map((r) => {
          const id = (r.season_id || r.id).trim();
          const name = (r.name || r.season_name || id).trim();
          const isCurrent = parseBool(r.is_current || r.current);
          return {
            id,
            name,
            startDate: (r.start_date || r.startdate || '').trim(),
            endDate: (r.end_date || r.enddate || '').trim(),
            isCurrent,
            status: parseSeasonStatus(r.status, isCurrent),
            description: (r.notes || r.description || '').trim(),
          };
        })
      : [...INITIAL_LEAGUE_DATA.seasons];

  if (!seasons.some((s) => s.isCurrent) && seasons.length > 0) {
    seasons[seasons.length - 1].isCurrent = true;
  }

  const getSeasonWeight = (s: Season): number => {
    const yearMatch = `${s.id} ${s.name} ${s.startDate}`.match(/(20\d\d)/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : 2020;
    const lower = `${s.id} ${s.name}`.toLowerCase();
    let termWeight = 1;
    if (lower.includes('winter')) termWeight = 4;
    else if (lower.includes('fall')) termWeight = 3;
    else if (lower.includes('summer')) termWeight = 2;
    else if (lower.includes('spring')) termWeight = 1;
    return year * 10 + termWeight;
  };

  seasons.sort((a, b) => {
    if (a.isCurrent && !b.isCurrent) return -1;
    if (!a.isCurrent && b.isCurrent) return 1;
    return getSeasonWeight(b) - getSeasonWeight(a);
  });

  const seasonIdSet = new Set(seasons.map((s) => s.id));

  // 2. Divisions
  const rawDivRows = (tabCSVs.Divisions ? parseCSV(tabCSVs.Divisions) : []).filter(
    (r) => Boolean((r.division_id || r.id || '').trim() && (r.season_id || '').trim())
  );

  const divisions: Division[] =
    tabCSVs.Divisions !== null
      ? rawDivRows.map((r, i) => ({
          id: (r.division_id || r.id).trim(),
          seasonId: r.season_id.trim(),
          name: (r.name || r.division_name || `Division ${i + 1}`).trim(),
          tier: parseFiniteNumber(r.tier || r.tier_level, i + 1),
          playoffSpots: parseFiniteNumber(r.playoff_spots, 8),
        }))
      : [...INITIAL_LEAGUE_DATA.divisions];

  const divisionIdSet = new Set(divisions.map((d) => d.id));

  // 3. Teams (Master Club Registry)
  const rawRegistryRows = (tabCSVs.Teams ? parseCSV(tabCSVs.Teams) : []).filter(
    (r) => Boolean((r.team_id || '').trim() || (r.name || '').trim())
  );

  const teamRegistry: TeamProfile[] = [];
  const profileById = new Map<string, TeamProfile>();
  const profileByNameKey = new Map<string, TeamProfile>();

  rawRegistryRows.forEach((r) => {
    const name = (r.name || r.team_name || r.team_id || '').trim();
    if (!name) return;
    const id = (r.team_id || slugifyTeamId(name)).trim();
    const formerNames = (r.former_names || '')
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const profile: TeamProfile = {
      id,
      name,
      defaultColor: (r.default_color || r.color || '').trim() || undefined,
      foundedSeason: (r.founded_season || '').trim() || undefined,
      formerNames: formerNames.length > 0 ? formerNames : undefined,
      notes: (r.notes || '').trim() || undefined,
    };
    teamRegistry.push(profile);
    profileById.set(id, profile);
    profileByNameKey.set(normalizeTeamKey(name), profile);
    formerNames.forEach((alias) => {
      const aliasKey = normalizeTeamKey(alias);
      if (aliasKey && !profileByNameKey.has(aliasKey)) {
        profileByNameKey.set(aliasKey, profile);
      }
    });
  });

  // 4. Season_Teams (Per-Season Enrollment & Overrides)
  const rawSeasonTeamRows = (
    tabCSVs.Season_Teams ? parseCSV(tabCSVs.Season_Teams) : []
  ).filter((r) =>
    Boolean((r.season_id || '').trim() && (r.team_name || r.name || r.team_id || '').trim())
  );

  let autoColorIndex = 0;
  const pickFallbackColor = () =>
    AUTO_TEAM_PALETTE[autoColorIndex++ % AUTO_TEAM_PALETTE.length];

  const teams: Team[] =
    tabCSVs.Season_Teams !== null
      ? rawSeasonTeamRows.map((r) => {
          const seasonId = r.season_id.trim();
          const divisionId = (r.division_id || '').trim();
          const rawTeamId = (r.team_id || '').trim();
          const rawName = (r.team_name || r.name || rawTeamId).trim();

          const profile =
            profileById.get(rawTeamId) || profileByNameKey.get(normalizeTeamKey(rawName));
          const canonicalName = profile?.name || rawName;
          const canonicalSlug = profile?.id || rawTeamId || slugifyTeamId(canonicalName);

          const overrideColor = (r.color || r.jersey_color || '').trim();
          const resolvedColor = overrideColor || profile?.defaultColor || pickFallbackColor();

          if (!seasonIdSet.has(seasonId)) {
            issues.push(`Season_Teams: unknown season_id "${seasonId}" for "${canonicalName}".`);
          }
          if (divisionId && !divisionIdSet.has(divisionId)) {
            issues.push(
              `Season_Teams: unknown division_id "${divisionId}" for "${canonicalName}".`
            );
          }

          return {
            id: `${seasonId}-${canonicalSlug}`,
            teamId: canonicalSlug,
            divisionId,
            seasonId,
            name: canonicalName,
            color: resolvedColor,
            status: parseTeamStatus(r.status),
            statusNote: (r.status_note || r.notes || '').trim(),
            pointsAdjustment: parseFiniteNumber(r.points_adjustment, 0),
            adjustmentReason: (r.adjustment_reason || '').trim(),
          };
        })
      : [...INITIAL_LEAGUE_DATA.teams];

  const knownTeamSeasonKeys = new Set(
    teams.map((t) => `${t.seasonId}:::${normalizeTeamKey(t.name)}`)
  );

  // 5. Matches
  const rawMatchRows = (tabCSVs.Matches ? parseCSV(tabCSVs.Matches) : []).filter((r) =>
    Boolean((r.home_team || r.hometeam || '').trim() || (r.away_team || r.awayteam || '').trim())
  );

  const matches: Match[] = [];
  if (tabCSVs.Matches !== null) {
    const seenMatchIds = new Set<string>();

    rawMatchRows.forEach((r, idx) => {
      const rawHome = (r.home_team || r.hometeam || '').trim();
      const rawAway = (r.away_team || r.awayteam || '').trim();
      if (!rawHome || !rawAway) return;

      const seasonId = (r.season_id || '').trim();
      const divisionId = (r.division_id || '').trim();
      if (!seasonId || !divisionId) {
        issues.push(`Matches row ${idx + 2}: missing season_id or division_id.`);
        return;
      }

      const homeProfile = profileByNameKey.get(normalizeTeamKey(rawHome));
      const awayProfile = profileByNameKey.get(normalizeTeamKey(rawAway));
      const homeTeam = homeProfile?.name || rawHome;
      const awayTeam = awayProfile?.name || rawAway;

      // Auto-register into in-memory teams list if a match references an unlisted team, and warn
      for (const teamName of [homeTeam, awayTeam]) {
        const key = `${seasonId}:::${normalizeTeamKey(teamName)}`;
        if (!knownTeamSeasonKeys.has(key)) {
          const prof = profileByNameKey.get(normalizeTeamKey(teamName));
          const slug = prof?.id || slugifyTeamId(teamName);
          teams.push({
            id: `${seasonId}-${slug}`,
            teamId: slug,
            divisionId,
            seasonId,
            name: teamName,
            color: prof?.defaultColor || pickFallbackColor(),
            status: 'active',
          });
          knownTeamSeasonKeys.add(key);
          issues.push(
            `Matches (${r.match_id || idx + 2}): "${teamName}" not found in Season_Teams for ${seasonId}.`
          );
        }
      }

      const stageRaw = (r.stage || '').trim().toLowerCase();
      const roundRaw = (r.round || r.gameweek || '').trim();
      const isPostseason = stageRaw === 'playoff';

      let gameweek = 0;
      let roundName = '';
      if (isPostseason) {
        gameweek = 0;
        roundName = parsePlayoffRoundName(roundRaw);
      } else {
        const parsedGw = parseInt(roundRaw, 10);
        gameweek = Number.isFinite(parsedGw) && parsedGw > 0 ? parsedGw : 0;
        roundName = gameweek > 0 ? `GW ${gameweek}` : 'Regular';
      }

      const homeScore = parseOptionalInt(r.home_score);
      const awayScore = parseOptionalInt(r.away_score);
      const homePk = parseOptionalInt(r.home_pk);
      const awayPk = parseOptionalInt(r.away_pk);
      const forfeit = parseForfeit(r.forfeit);
      const status = parseMatchStatus(r.status, homeScore, awayScore, forfeit);

      let matchId = (r.match_id || r.id || `m-${idx + 1}`).trim();
      if (seenMatchIds.has(matchId)) {
        matchId = `${matchId}_${idx + 1}`;
      }
      seenMatchIds.add(matchId);

      matches.push({
        id: matchId,
        seasonId,
        divisionId,
        gameweek,
        stage: isPostseason ? 'playoff' : 'regular',
        isPostseason,
        roundName,
        date: (r.date || '').trim(),
        time: (r.time || '').trim(),
        homeTeam,
        awayTeam,
        homeScore,
        awayScore,
        homePk,
        awayPk,
        status,
        forfeit,
        notes: (r.notes || '').trim(),
      });
    });
  } else {
    matches.push(...INITIAL_LEAGUE_DATA.matches);
  }

  // 6. Honors
  const rawHonorRows = (tabCSVs.Honors ? parseCSV(tabCSVs.Honors) : []).filter((r) =>
    Boolean(
      (r.season_id || '').trim() &&
        ((r.recipient || r.winner_name || '').trim() || (r.team_name || r.team || '').trim())
    )
  );

  const honors: Honor[] =
    tabCSVs.Honors !== null
      ? rawHonorRows.map((r, i) => ({
          id: (r.honor_id || r.id || `h-${i + 1}`).trim(),
          seasonId: r.season_id.trim(),
          divisionId: (r.division_id || '').trim(),
          awardType: parseAwardType(r.award_type || r.award),
          recipient: (r.recipient || r.winner_name || '').trim(),
          teamName: (r.team_name || r.team || '').trim(),
          statDetail: (r.stat_detail || r.stats || '').trim(),
        }))
      : [...INITIAL_LEAGUE_DATA.honors];

  // 7. News
  const rawNewsRows = (tabCSVs.News ? parseCSV(tabCSVs.News) : []).filter((r) =>
    Boolean((r.title || '').trim())
  );

  let news: NewsStory[] =
    tabCSVs.News !== null && rawNewsRows.length > 0 ? [] : [...INITIAL_LEAGUE_DATA.news];

  if (rawNewsRows.length > 0) {
    news = rawNewsRows
      .map((r, i) => {
        const rawImage = (r.image_url || r.image || '').trim();
        const imageUrl = /^(none|n\/a|na|null|-|—)$/i.test(rawImage) ? '' : rawImage;
        const ctaUrl = (r.cta_url || '').trim();
        let summary = (r.summary || '').trim();
        let content = (r.content || '').trim();

        if (!summary && content) {
          const firstLine = content.split('\n').map((l) => l.trim()).filter(Boolean)[0] || '';
          summary = firstLine.length > 160 ? firstLine.slice(0, 157) + '...' : firstLine;
        } else if (summary && !content) {
          content = summary;
        } else if (!summary && !content) {
          summary = 'Click to read full league announcement.';
          content = summary;
        }

        return {
          id: (r.news_id || r.id || `n-${i + 1}`).trim(),
          title: r.title.trim(),
          date: (r.date || '').trim(),
          category: normalizeStoryCategory(r.category),
          summary,
          content,
          pinned: parseBool(r.pinned),
          author: (r.author || '').trim() || 'BGFutsal League Office',
          ctaUrl: ctaUrl || undefined,
          imageUrl: imageUrl || undefined,
          sheetRowIndex: i,
        };
      })
      .sort((a, b) => {
        const timeA = parseFlexibleDateMs(a.date);
        const timeB = parseFlexibleDateMs(b.date);
        if (timeA !== timeB) return timeB - timeA;
        return b.sheetRowIndex - a.sheetRowIndex;
      })
      .map(({ sheetRowIndex: _rowIdx, ...story }) => story);
  }

  return {
    data: {
      seasons,
      divisions,
      teamRegistry,
      teams,
      matches,
      honors,
      news,
    },
    validationIssues: issues,
  };
}

export async function syncWithGoogleSheet(
  sheetUrlOrId: string,
  signal?: AbortSignal
): Promise<{
  data: LeagueDatabase;
  validationIssues: string[];
}> {
  const target = extractSpreadsheetId(sheetUrlOrId) || sheetUrlOrId.trim();
  if (!target) {
    throw new Error('Please provide a valid Google Sheet URL or published link.');
  }

  const fetchIssues: string[] = [];
  const results = await Promise.allSettled(
    TAB_NAMES.map((name) => fetchSheetTabCSV(target, name, signal))
  );

  if (signal?.aborted) {
    throw new DOMException('Sync aborted', 'AbortError');
  }

  const tabCSVs: Partial<Record<(typeof TAB_NAMES)[number], string | null>> = {};
  TAB_NAMES.forEach((name, idx) => {
    const res = results[idx];
    if (res.status === 'fulfilled') {
      tabCSVs[name] = res.value;
    } else {
      tabCSVs[name] = null;
      fetchIssues.push(`Could not fetch tab "${name}".`);
    }
  });

  if (!Object.values(tabCSVs).some((v) => v !== null)) {
    throw new Error(
      'Unable to reach any Google Sheets tab. Check permissions or network connection.'
    );
  }

  const { data, validationIssues } = parseLeagueCSVs(tabCSVs);
  saveLeagueDataToStorage(data, target, 'google-sheets');

  return {
    data,
    validationIssues: [...fetchIssues, ...validationIssues],
  };
}

export function generateStarterTemplateCSV(tabName: string): string {
  switch (tabName) {
    case 'Seasons':
      return 'season_id,name,start_date,end_date,status,is_current,notes\ns2026-winter,2026 Winter,2026-11-01,,active,TRUE,\ns2026-spring,2026 Spring,2026-02-21,2026-04-12,completed,FALSE,\n';
    case 'Divisions':
      return 'division_id,season_id,name,tier,playoff_spots\ns2026-winter-a,s2026-winter,Division A,1,8\ns2026-winter-b,s2026-winter,Division B,2,8\n';
    case 'Teams':
      return 'team_id,name,default_color,founded_season,former_names,notes\nabd,ABD,#000000,s2021-winter,,\nlos-guapos,Los Guapos,#2563EB,s2021-winter,Samuel,\n';
    case 'Season_Teams':
      return 'season_id,division_id,team_id,team_name,color,status,status_note,points_adjustment,adjustment_reason\ns2026-winter,s2026-winter-a,abd,ABD,,active,,,\ns2026-winter,s2026-winter-a,caracoles,Caracoles,,active,,,\n';
    case 'Matches':
      return 'match_id,season_id,division_id,stage,round,date,time,home_team,home_score,away_score,away_team,home_pk,away_pk,status,forfeit,notes\nm-1101,s2026-winter,s2026-winter-a,regular,1,2026-11-01,18:00,ABD,4,2,Caracoles,,,final,none,\n';
    case 'Honors':
      return 'honor_id,season_id,division_id,award_type,recipient,team_name,stat_detail\nh-01,s2025-winter,s2025-winter-a,division_winner,MH Guapos,MH Guapos,Championship Winner\n';
    case 'News':
      return 'news_id,date,title,category,pinned,author,summary,content,cta_url,image_url\nn-01,2026-11-01,2026 Winter Kickoff,Announcement,TRUE,League Office,Season opens this weekend.,Full details here.,https://www.bgfutsal.com/#/seasons,\n';
    default:
      return '';
  }
}
