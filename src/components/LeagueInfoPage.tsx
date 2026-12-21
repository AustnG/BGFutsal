import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Shield,
  Trophy,
} from 'lucide-react';
import { LEAGUE_PHOTOS } from '../data/mediaAssets';
import { navigateTo, PAGE_TO_HASH } from '../utils/router';

interface FaqItem {
  q: string;
  a: string;
  category: 'Tournament' | 'Matchday' | 'Rules' | 'Equipment';
}

const FAQS: FaqItem[] = [
  {
    q: 'How does postseason tournament qualification work?',
    a: 'At the end of each regular season, qualifying teams in each division advance to the single-elimination Postseason Tournament. Seeds are determined by Points, Goal Difference, and Goals For.',
    category: 'Tournament',
  },
  {
    q: 'How are ties handled in the postseason playoffs?',
    a: 'If a postseason tournament match is tied at the end of regulation time (40 minutes), there is no overtime. Teams go straight to a best-of-5 penalty shootout to decide the winner.',
    category: 'Tournament',
  },
  {
    q: 'How many players are on the court and how do substitutions work?',
    a: 'Teams play 6v6 on the court: five outfield players plus one goalkeeper. Unlimited substitutions are allowed throughout the match at the team bench zone.',
    category: 'Matchday',
  },
  {
    q: 'What is the 5-second restart rule?',
    a: 'Kick-ins occur whenever the ball goes out of bounds over the sidelines. All restarts (kick-ins, corners, goal clearances, and free kicks) have a 5-second clock once the ball is set. Exceeding 5 seconds turns possession over to the opponent.',
    category: 'Rules',
  },
  {
    q: 'How does the accumulated foul rule work?',
    a: 'Once a team commits five accumulated fouls in a half, the opposing team is awarded a penalty kick from the penalty spot. Every three additional fouls committed by that team results in another penalty kick. Foul counts reset at halftime.',
    category: 'Rules',
  },
  {
    q: 'What footwear and equipment are required?',
    a: 'Players may wear futsal flats or standard non-marking athletic shoes. Cleats, turf shoes, and any footwear that leaves black marks on the hardwood court are prohibited. Shin guards completely covered by socks are mandatory.',
    category: 'Equipment',
  },
  {
    q: 'How are game forfeits scored?',
    a: 'If a team cannot field the minimum required players past kickoff or forfeits before the match, the opposing team receives an official 2-0 win, 3 points, and a +2 goal difference.',
    category: 'Matchday',
  },
  {
    q: 'What are the rules regarding slide tackles?',
    a: 'Slide tackling an opponent to play the ball is prohibited for outfield players to prevent injuries on hardwood courts. Infractions result in a direct free kick and possible caution. Goalkeepers may slide safely inside their penalty arc.',
    category: 'Rules',
  },
];

function getFaqBadge(cat: FaqItem['category']): string {
  if (cat === 'Rules') return 'bg-[#D1FAE5] text-[#065F46]';
  if (cat === 'Tournament') return 'bg-[#FEF3C7] text-[#92400E]';
  if (cat === 'Matchday') return 'bg-[#DBEAFE] text-[#1E3A8A]';
  return 'bg-[#F1F5F9] text-[#334155]';
}

export const LeagueInfoPage: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [faqCategory, setFaqCategory] = useState<string>('All');

  const courtPhoto =
    LEAGUE_PHOTOS.find((p) => p.id === 'photo-action-02') || LEAGUE_PHOTOS[0];

  const categories = ['All', 'Rules', 'Tournament', 'Matchday', 'Equipment'];

  const visibleFaqs = useMemo(() => {
    if (faqCategory === 'All') return FAQS;
    return FAQS.filter((f) => f.category === faqCategory);
  }, [faqCategory]);

  return (
    <div className="space-y-7">
      {/* 1. DRAMATIC DARK BROADCAST HEADER + KEY FORMAT SPECS */}
      <section className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] border-b-4 border-b-[#10B981] p-4 sm:p-6 shadow-md space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white">
            League Info &amp; Official Rules
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] max-w-2xl">
            Match regulations, home court details, and registration guidelines for Bowling Green Futsal in partnership with Bowling Green Parks &amp; Rec.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-white/10">
          {[
            {
              icon: Clock,
              title: '2 x 20-Min Halves',
              sub: '5-min halftime (Central Time)',
              accent: 'border-t-[#10B981] text-[#34D399]',
            },
            {
              icon: Trophy,
              title: '6v6 Hardwood',
              sub: '5 outfield + 1 GK, unlimited subs',
              accent: 'border-t-[#3B82F6] text-[#93C5FD]',
            },
            {
              icon: Activity,
              title: '5-Foul Penalty',
              sub: 'Spot kick at 5, then every 3 fouls',
              accent: 'border-t-[#10B981] text-[#34D399]',
            },
            {
              icon: Shield,
              title: 'Non-Marking Flats',
              sub: 'Covered shin guards mandatory',
              accent: 'border-t-[#3B82F6] text-[#93C5FD]',
            },
          ].map((spec) => {
            const Icon = spec.icon;
            return (
              <div
                key={spec.title}
                className={`bg-[#12223C] border border-white/10 border-t-2 ${spec.accent.split(' ')[0]} rounded-xl p-3.5 space-y-1`}
              >
                <Icon className={`w-4 h-4 ${spec.accent.split(' ')[1]}`} />
                <div className="text-sm font-black text-white">{spec.title}</div>
                <div className="text-[11px] font-medium text-[#94A3B8] leading-snug">
                  {spec.sub}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. HOME COURT SPLIT SHOWCASE */}
      <section className="bg-[#0F1E36] text-white border border-[#263E66] rounded-2xl overflow-hidden shadow-lg grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 relative h-56 sm:h-64 lg:h-[260px] bg-[#060D1A] overflow-hidden">
          <img
            src={courtPhoto.src}
            alt="F.O. Moxley Community Center court"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A1526]/90 via-transparent to-transparent" />
          <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/65 backdrop-blur-xs text-[10px] font-black uppercase tracking-wider text-[#34D399] border border-white/10">
            Official BGPR Hardwood Court
          </span>
        </div>

        <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#34D399]">
                <MapPin className="w-3.5 h-3.5" />
                <span>Home Court</span>
              </div>
              <h2 className="text-xl font-black text-white">
                F.O. Moxley Community Center
              </h2>
              <p className="text-xs sm:text-sm text-[#CBD5E1]">
                225 E 3rd Ave, Bowling Green, KY 42101. Hosted by Bowling Green{' '}
                <span className="whitespace-nowrap">Parks &amp; Rec.</span>
              </p>
            </div>

            <a
              href="https://maps.google.com/?q=F.O.+Moxley+Community+Center+225+E+3rd+Ave+Bowling+Green+KY+42101"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#10B981] text-white text-xs font-extrabold transition-colors shrink-0 self-start"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Get Directions</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-4 border-t border-white/10 text-xs">
            {[
              { label: 'Surface', val: 'Indoor Hardwood' },
              { label: 'Goals', val: 'Regulation 3m x 2m' },
              { label: 'Seating', val: 'Bleachers & Mezzanine' },
              { label: 'Playoff Ties', val: 'Best-of-5 PKs' },
            ].map((item) => (
              <div
                key={item.label}
                className="p-2.5 rounded-xl bg-[#162947] border border-white/10"
              >
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#94A3B8]">
                  {item.label}
                </span>
                <span className="font-extrabold text-white leading-snug block mt-0.5">{item.val}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. OFFICIAL RULES & FAQ ACCORDION */}
      <section className="bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden shadow-md">
        <div className="px-4 sm:px-5 py-3.5 kinetic-gradient text-white flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="text-sm sm:text-base font-black uppercase tracking-wider shrink-0">
            Rules &amp; Frequently Asked Questions
          </h2>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setFaqCategory(cat);
                  setOpenIndex(0);
                }}
                className={`px-2 sm:px-2.5 py-1 rounded-md text-[11px] sm:text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  faqCategory === cat
                    ? 'bg-white text-[#064E3B]'
                    : 'bg-black/20 text-white/90 hover:bg-black/35'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-[#EEF2F6]">
          {visibleFaqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={faq.q} className={isOpen ? 'bg-[#F4F7FB]/70' : 'bg-white'}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`hidden sm:inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 ${getFaqBadge(
                        faq.category
                      )}`}
                    >
                      {faq.category}
                    </span>
                    <span className="text-sm font-extrabold text-[#0A1526]">{faq.q}</span>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#059669] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-[#475569] leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. SEASON REGISTRATION & MATCHDAY DESK CALLOUT */}
      <section className="kinetic-gradient text-white rounded-2xl p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-base sm:text-lg font-black tracking-tight">
            Season Registration &amp; Matchday Desk
          </h2>
          <p className="text-xs sm:text-sm text-white/90 leading-relaxed">
            Team registration opens ahead of each Winter and Spring season across Division A and Division B. Check News for registration windows and deposit deadlines, or speak with league directors at the F.O. Moxley scorekeeper desk on matchdays.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigateTo(PAGE_TO_HASH.news)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#064E3B] hover:bg-[#D1FAE5] text-xs font-black transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <span>Registration Updates</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>
    </div>
  );
};
