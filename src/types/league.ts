export type TeamStatus = 'active' | 'withdrawn' | 'joined_midseason';
export type MatchStatus = 'final' | 'upcoming' | 'postponed' | 'cancelled' | 'unrecorded';
export type ForfeitType = 'none' | 'home' | 'away';
export type AwardType = 'division_winner' | 'golden_boot' | 'golden_glove';

export const STORY_CATEGORIES = [
  'Announcement',
  'Matchday Recap',
  'Registration',
  'Feature Story',
] as const;

export type StoryCategory = (typeof STORY_CATEGORIES)[number];

export interface Season {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: 'active' | 'completed' | 'upcoming' | 'no_data';
  description?: string;
}

export interface Division {
  id: string;
  seasonId: string;
  name: string;
  tier: number;
  playoffSpots?: number;
}

export interface TeamProfile {
  id: string; // Canonical slug from Teams registry (e.g. "los-guapos")
  name: string;
  defaultColor?: string;
  foundedSeason?: string;
  formerNames?: string[];
  notes?: string;
}

export interface Team {
  id: string; // Unique per-season key (e.g. "s2026-winter-los-guapos")
  teamId?: string; // Canonical slug linking back to TeamProfile.id
  divisionId: string;
  seasonId: string;
  name: string;
  color: string; // Resolved hex jersey color (Season_Teams override or Teams default)
  status: TeamStatus;
  statusNote?: string;
  pointsAdjustment?: number;
  adjustmentReason?: string;
}

export interface Match {
  id: string;
  seasonId: string;
  divisionId: string;
  gameweek: number;
  stage?: 'regular' | 'playoff';
  isPostseason?: boolean;
  roundName?: string; // e.g. "Quarterfinal", "Semifinal", "Championship Final", "Playoff", or "GW 1"
  date: string; // ISO YYYY-MM-DD
  time: string; // 24h HH:MM
  homeTeam: string;
  awayTeam: string;
  homeScore?: number | null;
  awayScore?: number | null;
  homePk?: number | null; // Penalty shootout goals
  awayPk?: number | null; // Penalty shootout goals
  status: MatchStatus;
  forfeit?: ForfeitType; // if 'home', away wins 2-0; if 'away', home wins 2-0
  notes?: string;
}

export interface Honor {
  id: string;
  seasonId: string;
  divisionId: string;
  awardType: AwardType;
  recipient: string;
  teamName: string;
  statDetail: string;
}

export interface NewsStory {
  id: string;
  title: string;
  date: string;
  category: StoryCategory;
  summary: string;
  content: string;
  pinned: boolean;
  author: string;
  ctaUrl?: string;
  imageUrl?: string;
}

export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  color: string;
  divisionId: string;
  status: TeamStatus;
  statusNote?: string;
  pointsAdjustment: number;
  adjustmentReason?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
  isPlayoffQualified: boolean; // Top N in division (default 8)
  isTied?: boolean; // True if tied on points and all tie-breakers with another team
}

export interface PlayoffMatch {
  id: string;
  round: 'Quarterfinal' | 'Semifinal' | 'Championship';
  matchNumber: number;
  seedA: number;
  seedB: number;
  teamA?: StandingRow;
  teamB?: StandingRow;
  teamAName?: string;
  teamBName?: string;
  scoreA?: number | null;
  scoreB?: number | null;
  pkA?: number | null;
  pkB?: number | null;
  status?: MatchStatus;
  winner?: StandingRow;
  winnerName?: string;
  time?: string;
  date?: string;
}

export interface LeagueDatabase {
  seasons: Season[];
  divisions: Division[];
  teamRegistry?: TeamProfile[];
  teams: Team[];
  matches: Match[];
  honors: Honor[];
  news: NewsStory[];
}

export interface SyncStatus {
  lastSynced: string | null;
  isSyncing: boolean;
  error: string | null;
  sheetUrl: string;
  dataSource: 'built-in' | 'google-sheets';
  validationIssues: string[];
}
