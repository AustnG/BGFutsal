import { RoutePage, RouteState } from '../types/league';

export const PAGE_TO_HASH: Record<Exclude<RoutePage, 'teamDetail'>, string> = {
  home: '#/',
  schedule: '#/fixtures',
  standings: '#/fixtures',
  stats: '#/statistics',
  teams: '#/teams',
  news: '#/news',
  info: '#/info',
};

export function teamHash(teamId: string): string {
  return `#/teams/${encodeURIComponent(teamId)}`;
}

export function parseHashRoute(hash: string): RouteState {
  const raw = (hash || '#/').replace(/^#/, '');
  const pathOnly = raw.split('?')[0].replace(/\/+$/, '') || '/';
  const parts = pathOnly.split('/').filter(Boolean);

  if (parts.length === 0) return { page: 'home' };

  const first = parts[0].toLowerCase();
  if (
    first === 'fixtures' ||
    first === 'schedule' ||
    first === 'standings' ||
    first === 'seasons'
  ) {
    return { page: 'schedule' };
  }
  if (first === 'statistics' || first === 'stats') return { page: 'stats' };
  if (first === 'teams') {
    if (parts[1]) {
      return { page: 'teamDetail', teamId: decodeURIComponent(parts[1]) };
    }
    return { page: 'teams' };
  }
  if (first === 'news' || first === 'gallery') return { page: 'news' };
  if (first === 'info' || first === 'rules' || first === 'about') return { page: 'info' };

  return { page: 'home' };
}

export function getHashQueryParams(hash: string = window.location.hash): URLSearchParams {
  const raw = (hash || '').replace(/^#/, '');
  const qIndex = raw.indexOf('?');
  if (qIndex === -1) return new URLSearchParams();
  return new URLSearchParams(raw.slice(qIndex + 1));
}

export function updateHashQueryParams(updates: Record<string, string | null | undefined>): void {
  const raw = (window.location.hash || '#/').replace(/^#/, '');
  const [pathPart, queryPart] = raw.split('?');
  const params = new URLSearchParams(queryPart || '');
  for (const [k, v] of Object.entries(updates)) {
    if (v === null || v === undefined || v === '') {
      params.delete(k);
    } else {
      params.set(k, v);
    }
  }
  const qs = params.toString();
  const nextHash = `#${pathPart || '/'}${qs ? `?${qs}` : ''}`;
  if (window.location.hash !== nextHash) {
    window.history.replaceState(null, '', nextHash);
  }
}

export function navigateTo(hash: string): void {
  if (window.location.hash !== hash) {
    window.location.hash = hash;
  }
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}
