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
    <header ref={headerRef} className="sticky top-0 z-40 bg-[#0A1526] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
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
            className="w-9 h-9 object-contain"
          />
          <div className="leading-tight">
            <span className="block text-base font-bold tracking-tight text-white group-hover:text-[#6EE7B7] transition-colors">
              BG Futsal
            </span>
            {currentSeasonName && (
              <span className="block text-xs font-medium text-[#6EE7B7]">
                {currentSeasonName}
              </span>
            )}
          </div>
        </a>

        {/* Primary nav visible from md (768px) upward */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-1 lg:gap-1.5 h-full">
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
                className={`relative h-full inline-flex items-center px-2.5 lg:px-3.5 text-xs lg:text-sm whitespace-nowrap transition-colors ${
                  active
                    ? 'font-semibold text-white'
                    : 'font-medium text-[#CBD5E1] hover:text-white'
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
                {active && (
                  <span
                    className="absolute inset-x-2.5 lg:inset-x-3.5 bottom-0 h-[3px] bg-[#10B981] rounded-t-full"
                    aria-hidden="true"
                  />
                )}
              </a>
            );
          })}
        </nav>

        {/* Right utility actions: Starred team pill, Quick Search, Mobile Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {starredTeam && starredTeamId && (
            <button
              type="button"
              onClick={handleJumpStarred}
              title={`Open ${starredTeam} profile`}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] text-xs font-semibold transition-colors max-w-[148px] cursor-pointer"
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
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#13233D] hover:bg-[#1B3154] border border-[#243B61] text-[#E2E8F0] hover:text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 text-[#94A3B8]" />
              <span className="hidden xl:inline text-xs font-medium">Search</span>
              <kbd className="hidden xl:inline-block px-1.5 py-0.5 rounded bg-[#0A1526] text-xs font-mono text-[#94A3B8]">
                /
              </kbd>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-lg text-white hover:bg-[#13233D] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Crisp 2-tone league signature line */}
      <div className="h-[2px] w-full flex" aria-hidden="true">
        <div className="w-1/2 bg-[#059669]" />
        <div className="w-1/2 bg-[#2563EB]" />
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#1E3252] bg-[#0A1526] px-4 py-3 space-y-1 shadow-xl">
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
                className={`block px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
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
              className="w-full mt-2 px-3.5 py-2.5 rounded-lg bg-[#FEF3C7]/15 border border-[#F59E0B]/40 text-[#FDE68A] text-sm font-semibold flex items-center gap-2 cursor-pointer"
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
