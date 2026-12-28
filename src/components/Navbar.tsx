import React, { useEffect, useRef, useState } from 'react';
import { Menu, Search, Star, X } from 'lucide-react';
import { LEAGUE_LOGOS } from '../data/mediaAssets';
import { RoutePage } from '../types/league';
import { navigateTo, PAGE_TO_HASH, teamHash } from '../utils/router';

interface NavbarProps {
  currentPage: RoutePage;
  currentSeasonName?: string;
  starredTeam?: string | null;
  starredTeamId?: string | null;
  onOpenSearch?: () => void;
}

const NAV_ITEMS: { page: Exclude<RoutePage, 'teamDetail' | 'standings'>; label: string; shortLabel?: string }[] = [
  { page: 'home', label: 'Home' },
  { page: 'schedule', label: 'Schedule & Standings', shortLabel: 'Schedule' },
  { page: 'stats', label: 'Stats' },
  { page: 'teams', label: 'Teams' },
  { page: 'news', label: 'News' },
  { page: 'info', label: 'Rules & Info', shortLabel: 'Rules' },
];

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  currentSeasonName,
  starredTeam,
  starredTeamId,
  onOpenSearch,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [mobileOpen]);

  const isActive = (page: Exclude<RoutePage, 'teamDetail' | 'standings'>) => {
    if (page === 'teams' && currentPage === 'teamDetail') return true;
    if (page === 'schedule' && currentPage === 'standings') return true;
    return currentPage === page;
  };

  const handleNav = (page: Exclude<RoutePage, 'teamDetail' | 'standings'>) => {
    setMobileOpen(false);
    navigateTo(PAGE_TO_HASH[page]);
  };

  const handleJumpStarred = () => {
    if (!starredTeamId) return;
    setMobileOpen(false);
    navigateTo(teamHash(starredTeamId));
  };

  return (
    <header ref={headerRef} className="sticky top-0 z-40 brand-bar text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-15 flex items-center justify-between gap-3">
        <a
          href={PAGE_TO_HASH.home}
          onClick={(e) => {
            e.preventDefault();
            handleNav('home');
          }}
          className="flex items-center gap-2.5 group shrink-0"
        >
          <img
            src={LEAGUE_LOGOS.whiteSquare}
            alt="BG Futsal"
            className="w-8 h-8 sm:w-9 sm:h-9 object-contain"
          />
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-white group-hover:text-[#A7F3D0] transition-colors">
              BG Futsal
            </span>
            {currentSeasonName && (
              <span className="block text-xs font-medium text-white/80">
                {currentSeasonName}
              </span>
            )}
          </div>
        </a>

        {/* Primary nav visible from md (768px) upward */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.page);
            return (
              <a
                key={item.page}
                href={PAGE_TO_HASH[item.page]}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.page);
                }}
                className={`px-3 py-1.5 rounded-md text-xs lg:text-sm whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-[#064E3B] font-semibold'
                    : 'font-medium text-white/90 hover:text-white hover:bg-white/12'
                }`}
              >
                {item.shortLabel ? (
                  <>
                    <span className="lg:hidden">{item.shortLabel}</span>
                    <span className="hidden lg:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </a>
            );
          })}
        </nav>

        {/* Right utility actions: Starred team pill, Quick Search, Mobile Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          {starredTeam && starredTeamId && (
            <button
              type="button"
              onClick={handleJumpStarred}
              title={`Open ${starredTeam} profile`}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#FEF3C7] text-[#92400E] hover:bg-white text-xs font-semibold transition-colors max-w-[148px] cursor-pointer"
            >
              <Star className="w-3.5 h-3.5 fill-current shrink-0" />
              <span className="truncate">{starredTeam}</span>
            </button>
          )}

          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Quick search clubs and pages"
              title="Quick search (/)"
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-white/12 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span className="hidden xl:inline text-xs font-medium">Search</span>
              <kbd className="hidden xl:inline-block px-1.5 py-0.5 rounded bg-black/25 text-xs font-mono text-white/85">
                /
              </kbd>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-md text-white hover:bg-white/15 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/15 bg-[#0A1526] px-4 py-3 space-y-1 shadow-xl">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.page);
            return (
              <a
                key={item.page}
                href={PAGE_TO_HASH[item.page]}
                aria-current={active ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.page);
                }}
                className={`block px-3.5 py-2.5 rounded-md text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#059669] text-white'
                    : 'text-[#CBD5E1] hover:text-white hover:bg-[#152845]'
                }`}
              >
                {item.label}
              </a>
            );
          })}

          {starredTeam && starredTeamId && (
            <button
              type="button"
              onClick={handleJumpStarred}
              className="w-full mt-2 px-3.5 py-2.5 rounded-md bg-[#FEF3C7]/15 border border-[#F59E0B]/40 text-[#FDE68A] text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Star className="w-4 h-4 fill-current shrink-0" />
              <span className="truncate">My Team: {starredTeam}</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
