import { RouteState } from '../types/league';

export const GA_MEASUREMENT_ID = 'G-CGT2MQY802';

const SITE_NAME = 'BG Futsal';
const HOME_TITLE = "BG Futsal | Bowling Green's Premier Futsal League";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export interface RouteAnalyticsMeta {
  pagePath: string;
  pageTitle: string;
}

export function getRouteAnalyticsMeta(
  route: RouteState,
  teamName?: string
): RouteAnalyticsMeta {
  switch (route.page) {
    case 'home':
      return {
        pagePath: '/',
        pageTitle: HOME_TITLE,
      };
    case 'schedule':
    case 'standings':
      return {
        pagePath: '/fixtures',
        pageTitle: `Fixtures & Standings | ${SITE_NAME}`,
      };
    case 'stats':
      return {
        pagePath: '/statistics',
        pageTitle: `Statistics | ${SITE_NAME}`,
      };
    case 'teams':
      return {
        pagePath: '/teams',
        pageTitle: `Teams | ${SITE_NAME}`,
      };
    case 'teamDetail': {
      const slug = route.teamId ? encodeURIComponent(route.teamId) : '';
      const label = teamName || route.teamId || 'Team Profile';
      return {
        pagePath: slug ? `/teams/${slug}` : '/teams',
        pageTitle: `${label} | ${SITE_NAME}`,
      };
    }
    case 'news':
      return {
        pagePath: '/news',
        pageTitle: `News | ${SITE_NAME}`,
      };
    case 'info':
      return {
        pagePath: '/info',
        pageTitle: `League Info | ${SITE_NAME}`,
      };
    default:
      return {
        pagePath: '/',
        pageTitle: HOME_TITLE,
      };
  }
}

export function trackPageView(pagePath: string, pageTitle: string): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }

  const pageLocation = `${window.location.origin}${pagePath}`;
  window.gtag('event', 'page_view', {
    send_to: GA_MEASUREMENT_ID,
    page_path: pagePath,
    page_title: pageTitle,
    page_location: pageLocation,
  });
}

export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }

  window.gtag('event', eventName, {
    send_to: GA_MEASUREMENT_ID,
    ...params,
  });
}
