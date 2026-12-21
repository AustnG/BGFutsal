import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Compass, Search, Star, X } from 'lucide-react';
import { LeagueDatabase, Season } from '../types/league';
import { navigateTo, PAGE_TO_HASH, teamHash } from '../utils/router';
import { resolveTeamColor, TeamLookupIndex } from '../utils/standings';

interface QuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  db: LeagueDatabase;
  currentSeason: Season | null;
  teamLookup: TeamLookupIndex;
  starredTeam: string | null;
}

interface SearchEntry {
  id: string;
  label: string;
  sub: string;
  hash: string;
  kind: 'team' | 'page';
  color?: string;
  isActive?: boolean;
  isStarred?: boolean;
}

const PAGE_ENTRIES: SearchEntry[] = [
  { id: 'pg-home', label: 'Home', sub: 'Matchday hub, stories, and live standings', hash: PAGE_TO_HASH.home, kind: 'page' },
  { id: 'pg-schedule', label: 'Fixtures & Standings', sub: 'Schedules, tables, trends, and playoff brackets', hash: PAGE_TO_HASH.schedule, kind: 'page' },
  { id: 'pg-stats', label: 'League Stats', sub: 'Records, club leaderboard, parity, and Elo', hash: PAGE_TO_HASH.stats, kind: 'page' },
  { id: 'pg-teams', label: 'Teams & Clubs', sub: 'All active squads and historical clubs', hash: PAGE_TO_HASH.teams, kind: 'page' },
  { id: 'pg-news', label: 'News & Matchday Gallery', sub: 'League announcements, recaps, and photos', hash: PAGE_TO_HASH.news, kind: 'page' },
  { id: 'pg-info', label: 'League Info & Official Rules', sub: 'F.O. Moxley venue, 6v6 rules, and FAQs', hash: PAGE_TO_HASH.info, kind: 'page' },
];

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  open,
  onClose,
  db,
  currentSeason,
  teamLookup,
  starredTeam,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeDivByTeamId = useMemo(() => {
    const map = new Map<string, string>();
    if (!currentSeason) return map;
    const divNameMap = new Map(db.divisions.map((d) => [d.id, d.name]));
    for (const st of db.seasonTeams) {
      if (st.seasonId === currentSeason.id) {
        map.set(st.teamId, divNameMap.get(st.divisionId) || 'Active');
      }
    }
    return map;
  }, [db.seasonTeams, db.divisions, currentSeason]);

  const teamEntries = useMemo<SearchEntry[]>(() => {
    return db.teams
      .map((t) => {
        const activeDiv = activeDivByTeamId.get(t.id);
        const isStarred =
          Boolean(starredTeam) && starredTeam!.toLowerCase() === t.name.toLowerCase();
        const former = t.formerNames.length > 0 ? `fka ${t.formerNames.join(', ')}` : '';
        const sub = [activeDiv ? `${currentSeason?.name || 'Current'} · ${activeDiv}` : 'Historical Club', former]
          .filter(Boolean)
          .join(' · ');
        return {
          id: `team-${t.id}`,
          label: t.name,
          sub,
          hash: teamHash(t.id),
          kind: 'team' as const,
          color: resolveTeamColor(teamLookup, t.name, currentSeason?.id),
          isActive: Boolean(activeDiv),
          isStarred,
        };
      })
      .sort((a, b) => {
        if (a.isStarred !== b.isStarred) return a.isStarred ? -1 : 1;
        if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
        return a.label.localeCompare(b.label);
      });
  }, [db.teams, activeDivByTeamId, starredTeam, currentSeason, teamLookup]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...teamEntries.slice(0, 6), ...PAGE_ENTRIES];
    }
    const matchedTeams = teamEntries.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q)
    );
    const matchedPages = PAGE_ENTRIES.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.sub.toLowerCase().includes(q)
    );
    return [...matchedTeams.slice(0, 10), ...matchedPages];
  }, [query, teamEntries]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (results.length > 0 ? (i + 1) % results.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) =>
          results.length > 0 ? (i - 1 + results.length) % results.length : 0
        );
      } else if (e.key === 'Enter' && results[activeIdx]) {
        e.preventDefault();
        navigateTo(results[activeIdx].hash);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, activeIdx, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060D1A]/75 backdrop-blur-xs flex items-start justify-center p-4 pt-16 sm:pt-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search clubs and pages"
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-[#1E3252]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0A1526] px-4 py-3 border-b-2 border-[#10B981] flex items-center gap-2.5">
          <Search className="w-4 h-4 text-[#34D399] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any club, former name, or page..."
            className="flex-1 bg-transparent text-sm font-semibold text-white placeholder:text-[#94A3B8] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="p-1 rounded text-[#94A3B8] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="px-2 py-0.5 rounded bg-[#162947] border border-white/15 text-[10px] font-extrabold text-[#CBD5E1] hover:text-white cursor-pointer"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#F1F5F9]">
          {results.length === 0 ? (
            <div className="p-8 text-center text-xs font-semibold text-[#64748B]">
              No clubs or pages match "{query}".
            </div>
          ) : (
            results.map((item, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    navigateTo(item.hash);
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-[#ECFDF5]' : 'bg-white hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === 'team' ? (
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: item.color }}
                      />
                    ) : (
                      <Compass className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-extrabold text-[#0A1526] truncate">
                          {item.label}
                        </span>
                        {item.isStarred && (
                          <Star className="w-3 h-3 fill-[#D97706] text-[#D97706] shrink-0" />
                        )}
                      </div>
                      <span className="block text-[11px] text-[#64748B] truncate">
                        {item.sub}
                      </span>
                    </div>
                  </div>
                  <ArrowRight
                    className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                      selected ? 'text-[#059669] translate-x-0.5' : 'text-[#CBD5E1]'
                    }`}
                  />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
