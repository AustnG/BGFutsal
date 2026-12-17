import { useEffect, useMemo, useState } from 'react';
import {
  fetchLiveLeagueDatabase,
  loadCachedDatabase,
} from '../services/sheetsSync';
import { LeagueDatabase } from '../types/league';
import { buildTeamLookup, getCurrentSeason } from '../utils/standings';

const STARRED_TEAM_KEY = 'bgfutsal_starred_team_v2';

export function useLeagueData() {
  const initial = useMemo(() => loadCachedDatabase(), []);
  const [db, setDb] = useState<LeagueDatabase>(initial.data);
  const [syncedAt, setSyncedAt] = useState<number | null>(initial.syncedAt);
  const [isSyncing, setIsSyncing] = useState<boolean>(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [starredTeam, setStarredTeam] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STARRED_TEAM_KEY);
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let active = true;
    fetchLiveLeagueDatabase()
      .then(({ data, syncedAt: ts }) => {
        if (!active) return;
        setDb(data);
        setSyncedAt(ts);
        setSyncError(null);
      })
      .catch((err) => {
        if (!active) return;
        setSyncError(err instanceof Error ? err.message : 'Unable to reach live sheet');
      })
      .finally(() => {
        if (active) setIsSyncing(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const toggleStarredTeam = (teamName: string) => {
    setStarredTeam((prev) => {
      const next = prev && prev.toLowerCase() === teamName.toLowerCase() ? null : teamName;
      try {
        if (next) localStorage.setItem(STARRED_TEAM_KEY, next);
        else localStorage.removeItem(STARRED_TEAM_KEY);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const teamLookup = useMemo(() => buildTeamLookup(db), [db]);
  const currentSeason = useMemo(() => getCurrentSeason(db.seasons), [db.seasons]);

  return {
    db,
    teamLookup,
    currentSeason,
    syncedAt,
    isSyncing,
    syncError,
    starredTeam,
    toggleStarredTeam,
  };
}
