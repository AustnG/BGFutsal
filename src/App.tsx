import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { LeagueInfoPage } from './components/LeagueInfoPage';
import { Navbar } from './components/Navbar';
import { NewsGalleryPage } from './components/NewsGalleryPage';
import { QuickSearchModal } from './components/QuickSearchModal';
import { SchedulePage } from './components/SchedulePage';
import { StatisticsPage } from './components/StatisticsPage';
import { StoryModal } from './components/StoryModal';
import { TeamProfilePage } from './components/TeamProfilePage';
import { TeamsPage } from './components/TeamsPage';
import { useLeagueData } from './hooks/useLeagueData';
import { NewsItem, RouteState } from './types/league';
import {
  getRouteAnalyticsMeta,
  trackEvent,
  trackPageView,
} from './utils/analytics';
import { computeLeagueElo } from './utils/elo';
import { parseHashRoute } from './utils/router';
import { resolveTeamId } from './utils/standings';

export default function App() {
  const {
    db,
    teamLookup,
    currentSeason,
    syncedAt,
    starredTeam,
    toggleStarredTeam,
  } = useLeagueData();

  const [route, setRoute] = useState<RouteState>(() =>
    parseHashRoute(window.location.hash)
  );
  const [activeStory, setActiveStory] = useState<NewsItem | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const lastTrackedPathRef = useRef<string | null>(null);

  const eloData = useMemo(
    () => computeLeagueElo(db, teamLookup),
    [db, teamLookup]
  );

  const starredTeamId = useMemo(
    () => (starredTeam ? resolveTeamId(teamLookup, starredTeam) : null),
    [starredTeam, teamLookup]
  );

  const activeTeamName = useMemo(() => {
    if (route.page !== 'teamDetail' || !route.teamId) return undefined;
    return teamLookup.byId.get(route.teamId)?.name;
  }, [route.page, route.teamId, teamLookup]);

  const handleOpenStory = useCallback((story: NewsItem) => {
    setActiveStory(story);
    trackEvent('open_story', {
      story_id: story.id,
      story_title: story.title,
      story_category: story.category,
    });
  }, []);

  const handleOpenSearch = useCallback((source: 'navbar' | 'shortcut') => {
    setSearchOpen(true);
    trackEvent('open_search', { source });
  }, []);

  const handleToggleStarTeam = useCallback(
    (teamName: string) => {
      const isRemoving =
        Boolean(starredTeam) &&
        starredTeam!.toLowerCase() === teamName.toLowerCase();
      toggleStarredTeam(teamName);
      trackEvent('star_team', {
        team_name: teamName,
        action: isRemoving ? 'unstar' : 'star',
      });
    },
    [starredTeam, toggleStarredTeam]
  );

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const { pagePath, pageTitle } = getRouteAnalyticsMeta(route, activeTeamName);
    document.title = pageTitle;

    if (lastTrackedPathRef.current !== pagePath) {
      lastTrackedPathRef.current = pagePath;
      trackPageView(pagePath, pageTitle);
    }
  }, [route, activeTeamName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => {
          if (!prev) trackEvent('open_search', { source: 'shortcut' });
          return !prev;
        });
      } else if (!isTyping && e.key === '/' && !activeStory) {
        e.preventDefault();
        handleOpenSearch('shortcut');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeStory, handleOpenSearch]);

  return (
    <div className="min-h-screen flex flex-col bg-[#ECF1F7] text-[#0A1526]">
      <Navbar
        currentPage={route.page}
        currentSeasonName={currentSeason?.name}
        starredTeam={starredTeam}
        starredTeamId={starredTeamId}
        onOpenSearch={() => handleOpenSearch('navbar')}
      />

      {route.page === 'home' ? (
        <main className="flex-1 w-full">
          <HomeView
            db={db}
            currentSeason={currentSeason}
            teamLookup={teamLookup}
            starredTeam={starredTeam}
            onOpenStory={handleOpenStory}
          />
        </main>
      ) : (
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
          {(route.page === 'schedule' || route.page === 'standings') && (
            <SchedulePage
              db={db}
              currentSeason={currentSeason}
              teamLookup={teamLookup}
              starredTeam={starredTeam}
              onToggleStarTeam={handleToggleStarTeam}
              eloData={eloData}
            />
          )}

          {route.page === 'stats' && (
            <StatisticsPage
              db={db}
              currentSeason={currentSeason}
              teamLookup={teamLookup}
              eloData={eloData}
            />
          )}

          {route.page === 'teams' && (
            <TeamsPage
              db={db}
              currentSeason={currentSeason}
              teamLookup={teamLookup}
              eloData={eloData}
            />
          )}

          {route.page === 'teamDetail' && route.teamId && (
            <TeamProfilePage
              key={route.teamId}
              teamId={route.teamId}
              db={db}
              currentSeason={currentSeason}
              teamLookup={teamLookup}
              starredTeam={starredTeam}
              onToggleStarTeam={handleToggleStarTeam}
              eloData={eloData}
            />
          )}

          {route.page === 'news' && (
            <NewsGalleryPage news={db.news} onOpenStory={handleOpenStory} />
          )}

          {route.page === 'info' && <LeagueInfoPage />}
        </main>
      )}

      <Footer syncedAt={syncedAt} />

      <StoryModal story={activeStory} onClose={() => setActiveStory(null)} />
      <QuickSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        db={db}
        currentSeason={currentSeason}
        teamLookup={teamLookup}
        starredTeam={starredTeam}
      />
    </div>
  );
}
