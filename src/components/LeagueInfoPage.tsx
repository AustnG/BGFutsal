import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MapPin,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import { LEAGUE_PHOTOS } from '../data/mediaAssets';
import { navigateTo, PAGE_TO_HASH } from '../utils/router';

const CONTACT_FORM_URL =
  'https://docs.google.com/forms/d/1d5TcLxKBuc6s8JnN8Np59LOETaA0Laz9SXBZav8R4uk/viewform';
const VENUE_MAPS_URL =
  'https://maps.google.com/?q=F.O.+Moxley+Community+Center+225+E+3rd+Ave+Bowling+Green+KY+42101';

interface RulePillar {
  id: string;
  title: string;
  badge: string;
  accentClass: string;
  badgeClass: string;
  bullets: string[];
}

const RULE_PILLARS: RulePillar[] = [
  {
    id: 'play',
    title: 'Match Play & Restarts',
    badge: '6v6 · 2 x 20 Min',
    accentClass: 'text-[#059669]',
    badgeClass: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
    bullets: [
      '6v6 (5 outfield + 1 GK), 2 x 20-min halves with a 5-min halftime',
      'Dead-ball substitutions only (no on-the-fly subs)',
      'Sideline restarts are kick-ins; ceiling or hanging-object hits result in a sideline kick-in',
      '5-second restart clock once ball is set; 3-yard defender distance on restarts',
      'No slide tackling (outfield); GK cannot pick up intentional pass-backs',
    ],
  },
  {
    id: 'fouls',
    title: 'Fouls & Discipline',
    badge: '5-Foul PK Rule',
    accentClass: 'text-[#E11D48]',
    badgeClass: 'bg-[#FFF1F2] text-[#9F1239] border-[#FECDD3]',
    bullets: [
      'Penalty Accumulation: PK awarded at 5 total team fouls in the match',
      'Every 3 additional fouls after 5 results in another PK for the opponent',
      'Accumulated fouls track across the entire game (no halftime reset)',
      'Red-card suspension length is variable based on the severity of the offense',
      'No gum or spitting on the court (automatic yellow card)',
    ],
  },
  {
    id: 'rosters',
    title: 'Rosters & Gear',
    badge: '12 Max · Flats',
    accentClass: 'text-[#2563EB]',
    badgeClass: 'bg-[#EFF6FF] text-[#1E3A8A] border-[#BFDBFE]',
    bullets: [
      '12-player max roster per team; no minimum age requirement',
      'Rosters stay open all season, but once you leave a team you cannot rejoin it',
      'Playoff eligibility: must play at least 2 regular-season matches with that team',
      'Matching shirts required (black means true black; coin flip decides vests on clashes)',
      'Flat non-marking athletic shoes or futsal flats required; shin guards optional',
    ],
  },
  {
    id: 'standings',
    title: 'Standings, Playoffs & Forfeits',
    badge: 'Top 8 · Best-of-5 PKs',
    accentClass: 'text-[#B45309]',
    badgeClass: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
    bullets: [
      'Regular season allows draws (3 pts Win, 1 pt Draw, 0 pts Loss)',
      'Tiebreakers: Points, Goal Difference, Goals For, Alphabetical',
      'Top 8 per division advance to the single-elimination Postseason Tournament',
      'Tied playoff matches go straight to best-of-5 PKs (no overtime)',
      'Single forfeit = 2-0 win (3 pts, +2 GD); Mutual forfeit = 0-0 loss for both',
    ],
  },
];

type FaqCategory = 'Rules' | 'Rosters & Gear' | 'Matchday' | 'Sign Up';

interface FaqItem {
  q: string;
  a: string;
  category: FaqCategory;
}

const FAQS: FaqItem[] = [
  {
    q: 'Do accumulated fouls reset at halftime?',
    a: 'No. Team fouls accumulate across the entire 40-minute game. Once a team reaches 5 fouls, the opposing team is awarded a penalty kick, and another penalty kick is awarded for every 3 additional fouls after that.',
    category: 'Rules',
  },
  {
    q: 'Can players substitute on the fly during live play?',
    a: 'No. Substitutions only occur on dead balls (kick-ins, corners, goal clearances, or after goals).',
    category: 'Rules',
  },
  {
    q: 'What happens if the ball hits the ceiling or hanging objects?',
    a: 'Play stops and the opposing team takes a sideline kick-in. Defenders must give 3 yards of space on restarts, and teams have 5 seconds to put the ball in play once it is set or possession turns over.',
    category: 'Rules',
  },
  {
    q: 'Are shin guards mandatory? What footwear is allowed?',
    a: 'Shin guards are optional (recommended for protection, but not required). Flat, non-marking athletic shoes or futsal flats are required. Cleats, turf shoes, and steel-toe boots are prohibited on the hardwood court.',
    category: 'Rosters & Gear',
  },
  {
    q: 'How do mid-season roster adds and playoff eligibility work?',
    a: 'Rosters (12 players max, no minimum age) remain open throughout the season, but once a player leaves or is scratched from a team they cannot rejoin that same team. To play in the postseason, a player must appear in at least 2 regular-season matches with that team.',
    category: 'Rosters & Gear',
  },
  {
    q: 'How are single forfeits and mutual forfeits scored?',
    a: 'If one team cannot field the minimum required players at kickoff or forfeits in advance, the opponent receives a 2-0 win (3 points, +2 GD). If both teams forfeit mutually, both teams take a 0-0 loss (0 points, 0 GD).',
    category: 'Matchday',
  },
  {
    q: 'How long is a red-card suspension?',
    a: 'Red-card suspension length is variable and determined by league leadership based on the severity of the offense.',
    category: 'Matchday',
  },
  {
    q: 'How do new teams or free agents sign up?',
    a: 'Submit the Registration & Contact Form to register a squad or join as a free agent, check the News page for upcoming season deposit deadlines, or speak with league directors at the F.O. Moxley scorekeeper desk on matchdays.',
    category: 'Sign Up',
  },
];

function getFaqBadge(cat: FaqCategory): string {
  if (cat === 'Rules') return 'bg-[#D1FAE5] text-[#065F46]';
  if (cat === 'Rosters & Gear') return 'bg-[#DBEAFE] text-[#1E3A8A]';
  if (cat === 'Matchday') return 'bg-[#FEF3C7] text-[#92400E]';
  return 'bg-[#F1F5F9] text-[#334155]';
}

export const LeagueInfoPage: React.FC = () => {
  const [openRuleId, setOpenRuleId] = useState<string | null>(RULE_PILLARS[0].id);
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [faqCategory, setFaqCategory] = useState<'All' | FaqCategory>('All');
  const [faqQuery, setFaqQuery] = useState('');

  const courtPhoto =
    LEAGUE_PHOTOS.find((p) => p.id === 'photo-action-02') || LEAGUE_PHOTOS[0];

  const categories: ReadonlyArray<'All' | FaqCategory> = [
    'All',
    'Rules',
    'Rosters & Gear',
    'Matchday',
    'Sign Up',
  ];

  const visibleFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return FAQS.filter((f) => {
      if (faqCategory !== 'All' && f.category !== faqCategory) return false;
      if (!q) return true;
      return (
        f.q.toLowerCase().includes(q) ||
        f.a.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [faqCategory, faqQuery]);

  return (
    <div className="space-y-6">
      {/* 1. UNIFIED TOP HERO: LEAGUE INFO + BOWLING GREEN PARKS & REC VENUE SHOWCASE */}
      <section className="bg-white border border-[#E2E8F0] rounded-md overflow-hidden">
        <div className="bg-[#0A1526] text-white px-4 sm:px-6 py-4 sm:py-5 border-b-2 border-[#10B981] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="block text-xs font-bold uppercase tracking-wider text-[#34D399]">
              In Partnership with Bowling Green Parks &amp; Rec
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Rules &amp; Info
            </h1>
          </div>

          <a
            href={VENUE_MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#059669] hover:bg-[#10B981] text-white text-xs font-semibold transition-colors shrink-0"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Get Directions</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 relative h-48 sm:h-56 lg:h-[235px] bg-[#060D1A] overflow-hidden">
            <img
              src={courtPhoto.src}
              alt="F.O. Moxley Community Center hardwood court"
              className="w-full h-full object-cover object-[center_35%]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1526]/90 via-[#0A1526]/25 to-transparent" />
            <div className="absolute bottom-3 left-3 right-3">
              <span className="inline-block px-2 py-0.5 rounded bg-black/60 backdrop-blur-xs text-xs font-bold uppercase tracking-wider text-[#34D399] border border-white/10 mb-1">
                Home Court · Free Spectating
              </span>
              <h2 className="text-base sm:text-lg font-bold text-white leading-tight">
                F.O. Moxley Community Center
              </h2>
            </div>
          </div>

          <div className="lg:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#059669]">
                <MapPin className="w-3.5 h-3.5" />
                <span>Bowling Green Parks &amp; Rec Facility</span>
              </div>
              <div className="text-sm sm:text-base font-bold text-[#0A1526]">
                225 E 3rd Ave, Bowling Green, KY 42101
              </div>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                Every regular-season match and postseason playoff game is played on the indoor hardwood court at F.O. Moxley. Friends, family, and fans are always welcome with free admission.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[#E2E8F0] text-xs">
              {[
                { label: 'Surface', val: 'Indoor Hardwood' },
                { label: 'Goals', val: '3m x 2m Futsal' },
                { label: 'Seating', val: 'Indoor Bleachers' },
                { label: 'Admission', val: 'Free to Watch' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]"
                >
                  <span className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    {item.label}
                  </span>
                  <span className="block font-semibold text-[#0A1526] mt-0.5 leading-snug">
                    {item.val}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. MAIN 2/3 + 1/3 BROADCAST GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 2/3: OFFICIAL RULES HANDBOOK + QUICK Q&A LOOKUP */}
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white border border-[#E2E8F0] rounded-md overflow-hidden">
            <div className="px-4 py-3 bg-[#0A1526] text-white flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">
                Official Rules Handbook
              </h2>
              <span className="text-xs font-medium text-[#CBD5E1]">Tap a section to expand</span>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {RULE_PILLARS.map((pillar) => {
                const isOpen = openRuleId === pillar.id;
                return (
                  <div key={pillar.id}>
                    <button
                      type="button"
                      onClick={() => setOpenRuleId(isOpen ? null : pillar.id)}
                      aria-expanded={isOpen}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-bold text-[#0A1526]">
                        {pillar.title}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded border text-xs font-semibold tabular-nums ${pillar.badgeClass}`}
                        >
                          {pillar.badge}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#64748B]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#64748B]" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 bg-[#F8FAFC] border-t border-[#F1F5F9]">
                        <ul className="space-y-2 text-sm text-[#334155] leading-relaxed max-w-[65ch]">
                          {pillar.bullets.map((bullet) => (
                            <li key={bullet} className="flex items-start gap-2.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#059669] mt-2 shrink-0" />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* SEARCHABLE & CATEGORIZED QUICK Q&A LOOKUP */}
          <section className="bg-white border border-[#E2E8F0] rounded-md overflow-hidden shadow-sm">
            <div className="px-4 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#0A1526]">
                  Quick Q&amp;A Lookup
                </h2>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={faqQuery}
                    onChange={(e) => {
                      setFaqQuery(e.target.value);
                      setOpenIndex(0);
                    }}
                    placeholder="Search (e.g. shoes, PK, forfeit)..."
                    className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#0A1526] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#059669]"
                  />
                  {faqQuery && (
                    <button
                      type="button"
                      onClick={() => setFaqQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0A1526] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setFaqCategory(cat);
                      setOpenIndex(0);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      faqCategory === cat
                        ? 'bg-[#0A1526] text-white'
                        : 'bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#0A1526]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {visibleFaqs.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs font-semibold text-[#64748B]">
                No matching questions found for "{faqQuery}".
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2F6]">
                {visibleFaqs.map((faq, idx) => {
                  const isOpen = openIndex === idx;
                  return (
                    <div key={faq.q} className={isOpen ? 'bg-[#F8FAFC]/70' : 'bg-white'}>
                      <button
                        type="button"
                        onClick={() => setOpenIndex(isOpen ? null : idx)}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`hidden sm:inline-block px-2 py-0.5 rounded-md text-xs font-bold uppercase tracking-wider shrink-0 ${getFaqBadge(
                              faq.category
                            )}`}
                          >
                            {faq.category}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold text-[#0A1526]">
                            {faq.q}
                          </span>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#059669] shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="px-4 sm:px-5 pb-4 text-xs sm:text-sm text-[#475569] leading-relaxed">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT 1/3 STICKY SIDEBAR: SEASONS & REGISTRATION + MATCHDAY CHECKLIST */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-5">
          <section className="bg-white border border-[#E2E8F0] rounded-md overflow-hidden shadow-sm">
            <div className="px-4 py-3 bg-[#0A1526] text-white flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider">
                Seasons &amp; Registration
              </h2>
              <span className="text-xs font-bold text-white/90">Winter &amp; Spring</span>
            </div>

            <div className="p-4 space-y-3.5">
              <p className="text-xs text-[#475569] leading-relaxed">
                Matches run on <strong className="text-[#0A1526]">weekend evenings (Central Time)</strong> across two skill tiers. Register a full squad (up to 12 players) or reach out as a free agent.
              </p>

              <div className="space-y-2 text-xs">
                <div className="p-2.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between gap-2">
                  <span className="font-bold text-[#059669]">Division A</span>
                  <span className="font-bold text-[#064E3B]">Competitive / Upper</span>
                </div>
                <div className="p-2.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-between gap-2">
                  <span className="font-bold text-[#2563EB]">Division B</span>
                  <span className="font-bold text-[#1E3A8A]">Open / Recreational</span>
                </div>
              </div>

              <div className="space-y-2 pt-3 border-t border-[#E2E8F0]">
                <a
                  href={CONTACT_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-md bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold transition-colors"
                >
                  <span>Registration / Contact Form</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  type="button"
                  onClick={() => navigateTo(PAGE_TO_HASH.news)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#059669] text-[#0A1526] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Check Season News &amp; Deadlines</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-xs text-[#64748B] leading-snug">
                Or speak with league directors at the F.O. Moxley scorekeeper desk on matchdays.
              </p>
            </div>
          </section>

          <section className="bg-[#FFFBEB] border border-[#FCD34D] rounded-md p-4 space-y-2.5 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#B45309]">
              Matchday Checklist
            </h3>
            <ul className="space-y-2 text-xs font-semibold text-[#451A03]">
              {[
                'Flat non-marking shoes (no cleats or boots)',
                'Matching shirt color (true black only)',
                'Shin guards optional',
                'No gum or spitting on court (yellow card)',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-[#D97706] mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
};
