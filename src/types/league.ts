export type SeasonStatus = 'active' | 'completed' | 'upcoming' | 'no_data';

export interface Season {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: SeasonStatus;
  isCurrent: boolean;
  notes: string;
}

export interface Division {
  id: string;
  seasonId: string;
  name: string;
  tier: number;
  playoffSpots: number;
  totalGameWeeks?: number | null;
}

export interface Team {
  id: string;
  name: string;
  defaultColor: string;
  foundedSeason: string;
  formerNames: string[];
  notes: string;
}

export type SeasonTeamStatus = 'active' | 'joined_midseason' | 'withdrawn';

export interface SeasonTeam {
  seasonId: string;
  divisionId: string;
  teamId: string;
  teamName: string;
  color: string;
  status: SeasonTeamStatus;
  statusNote: string;
  pointsAdjustment: number;
  adjustmentReason: string;
}

export type MatchStage = 'regular' | 'playoff';
export type MatchStatus = 'scheduled' | 'final' | 'cancelled' | 'unrecorded';
export type MatchForfeit = 'none' | 'home' | 'away' | 'both';

export interface Match {
  id: string;
  seasonId: string;
  divisionId: string;
  stage: MatchStage;
  round: string;
  gameweek: number;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number | null;
  awayScore: number | null;
  homePk: number | null;
  awayPk: number | null;
  status: MatchStatus;
  forfeit: MatchForfeit;
  notes: string;
}

export type HonorAwardType = 'division_winner' | 'golden_boot' | 'golden_glove' | string;

export interface Honor {
  id: string;
  seasonId: string;
  divisionId: string;
  awardType: HonorAwardType;
  rank: number;
  recipient: string;
  teamName: string;
  statDetail: string;
  photoUrl?: string;
}

export interface NewsItem {
  id: string;
  date: string;
  title: string;
  category: string;
  pinned: boolean;
  author: string;
  summary: string;
  content: string;
  ctaUrl: string;
  imageUrl: string;
}

export interface LeagueDatabase {
  seasons: Season[];
  divisions: Division[];
  teams: Team[];
  seasonTeams: SeasonTeam[];
  matches: Match[];
  honors: Honor[];
  news: NewsItem[];
}

export type FormResult = 'W' | 'D' | 'L';

export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  color: string;
  status: SeasonTeamStatus;
  statusNote: string;
  gp: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  pointsAdjustment: number;
  adjustmentReason: string;
  form: FormResult[];
  qualifiesForPlayoffs: boolean;
}

export interface RankTrajectorySeries {
  teamId: string;
  teamName: string;
  color: string;
  hasTeamColor?: boolean;
  ranks: { gameweek: number; rank: number; points: number }[];
}

export type RoutePage =
  | 'home'
  | 'schedule'
  | 'standings'
  | 'stats'
  | 'teams'
  | 'teamDetail'
  | 'news'
  | 'info';

export interface RouteState {
  page: RoutePage;
  teamId?: string;
}
