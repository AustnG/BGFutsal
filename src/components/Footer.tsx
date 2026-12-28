import React from 'react';
import { ArrowUp, MapPin } from 'lucide-react';
import { LEAGUE_LOGOS } from '../data/mediaAssets';
import { navigateTo, PAGE_TO_HASH } from '../utils/router';

interface FooterProps {
  syncedAt: number | null;
}

export const Footer: React.FC<FooterProps> = ({ syncedAt }) => {
  const syncedLabel = syncedAt
    ? new Date(syncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : null;

  return (
    <footer className="mt-16 bg-[#0A1526] text-[#94A3B8]">
      <div className="h-[2px] w-full flex" aria-hidden="true">
        <div className="w-1/2 bg-[#059669]" />
        <div className="w-1/2 bg-[#2563EB]" />
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#1E3252]">
          <div className="md:col-span-5 space-y-2.5">
            <a
              href={PAGE_TO_HASH.home}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(PAGE_TO_HASH.home);
              }}
              className="inline-flex items-center gap-2.5"
            >
              <img src={LEAGUE_LOGOS.whiteSquare} alt="BG Futsal" className="w-9 h-9 object-contain" />
              <span className="text-lg font-bold tracking-tight text-white">
                BG Futsal
              </span>
            </a>
            <p className="text-sm text-[#E2E8F0] font-medium">
              Bowling Green's Premier Indoor Soccer League
            </p>
            <p className="text-xs text-[#94A3B8]">
              Hosted in partnership with Bowling Green Parks &amp; Rec.
            </p>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#34D399]">
              <MapPin className="w-3.5 h-3.5" />
              <span>Home Court</span>
            </div>
            <p className="text-sm font-semibold text-white">F.O. Moxley Community Center</p>
            <p className="text-xs text-[#CBD5E1]">225 E 3rd Ave, Bowling Green, KY 42101</p>
            <p className="text-xs text-[#94A3B8]">All kickoff times listed in Central Time (CT)</p>
          </div>

          <div className="md:col-span-3 space-y-2">
            <div className="text-xs font-semibold text-white">
              Navigation
            </div>
            <nav className="grid grid-cols-2 md:grid-cols-1 gap-1.5 text-xs font-medium">
              {(
                [
                  ['home', 'Home'],
                  ['schedule', 'Schedule & Standings'],
                  ['stats', 'Stats'],
                  ['teams', 'Teams'],
                  ['news', 'News'],
                  ['info', 'Rules & Info'],
                ] as const
              ).map(([page, label]) => (
                <a
                  key={page}
                  href={PAGE_TO_HASH[page]}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(PAGE_TO_HASH[page]);
                  }}
                  className="text-[#CBD5E1] hover:text-[#34D399] transition-colors"
                >
                  {label}
                </a>
              ))}
            </nav>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#94A3B8]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>&copy; {new Date().getFullYear()} BG Futsal. All rights reserved.</span>
            {syncedLabel && (
              <span className="tabular-nums text-[#CBD5E1]">
                Live data synced {syncedLabel}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex items-center gap-1.5 font-semibold text-[#CBD5E1] hover:text-[#34D399] transition-colors cursor-pointer"
          >
            <span>Back to top</span>
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </footer>
  );
};
