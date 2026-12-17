import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { LEAGUE_LOGOS } from '../data/mediaAssets';
import { RoutePage } from '../types/league';
import { navigateTo, PAGE_TO_HASH } from '../utils/router';

interface NavbarProps {
  currentPage: RoutePage;
  currentSeasonName?: string;
}

const NAV_ITEMS: { page: Exclude<RoutePage, 'teamDetail' | 'standings'>; label: string }[] = [
  { page: 'home', label: 'Home' },
  { page: 'schedule', label: 'Fixtures & Standings' },
  { page: 'stats', label: 'Statistics' },
  { page: 'teams', label: 'Teams' },
  { page: 'news', label: 'News' },
  { page: 'info', label: 'League Info' },
];

export const Navbar: React.FC<NavbarProps> = ({ currentPage, currentSeasonName }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (page: Exclude<RoutePage, 'teamDetail' | 'standings'>) => {
    if (page === 'teams' && currentPage === 'teamDetail') return true;
    if (page === 'schedule' && currentPage === 'standings') return true;
    return currentPage === page;
  };

  const handleNav = (page: Exclude<RoutePage, 'teamDetail' | 'standings'>) => {
    setMobileOpen(false);
    navigateTo(PAGE_TO_HASH[page]);
  };

  return (
    <header className="sticky top-0 z-40 kinetic-gradient text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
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
            <span className="block text-[17px] font-black tracking-tight uppercase text-white group-hover:text-[#A7F3D0] transition-colors">
              BG Futsal
            </span>
            {currentSeasonName && (
              <span className="block text-[11px] font-semibold text-white/80 tracking-tight">
                {currentSeasonName}
              </span>
            )}
          </div>
        </a>

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1.5">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.page);
            return (
              <a
                key={item.page}
                href={PAGE_TO_HASH[item.page]}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.page);
                }}
                className={`px-3.5 py-2 rounded-xl text-sm font-extrabold transition-all ${
                  active
                    ? 'bg-white text-[#064E3B] shadow-xs'
                    : 'text-white/90 hover:text-white hover:bg-white/12'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setMobileOpen((o) => !o)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="lg:hidden p-2 rounded-xl text-white hover:bg-white/15 cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-white/15 bg-[#0A1526] px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.page);
            return (
              <a
                key={item.page}
                href={PAGE_TO_HASH[item.page]}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.page);
                }}
                className={`block px-3.5 py-2.5 rounded-xl text-sm font-extrabold transition-colors ${
                  active
                    ? 'bg-[#059669] text-white'
                    : 'text-[#CBD5E1] hover:text-white hover:bg-[#162947]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </div>
      )}
    </header>
  );
};
