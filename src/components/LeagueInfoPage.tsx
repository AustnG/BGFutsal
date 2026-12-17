import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Shield,
  Trophy,
} from 'lucide-react';

interface FaqItem {
  q: string;
  a: string;
  category: string;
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

export const LeagueInfoPage: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="space-y-10">
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0A1526]">
          Rules, Venue &amp; League Info
        </h1>
        <p className="text-sm text-[#475569] max-w-2xl">
          Official BG Futsal regulations, match format standards, and home court details at F.O. Moxley Community Center in partnership with Bowling Green Parks &amp; Rec.
        </p>
      </div>

      {/* Key Match Format Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            icon: Clock,
            title: '2 x 20-Min Halves',
            body: '5-minute halftime intermission. All kickoff times are Central Time (CT).',
            accent: 'emerald',
          },
          {
            icon: Trophy,
            title: '6v6 Hardwood Play',
            body: '5 outfield players plus 1 goalkeeper with unlimited flying substitutions.',
            accent: 'blue',
          },
          {
            icon: Activity,
            title: '5-Foul Penalty Rule',
            body: 'Penalty kick at 5 team fouls in a half, then every 3 additional fouls.',
            accent: 'emerald',
          },
          {
            icon: Shield,
            title: 'Non-Marking Shoes',
            body: 'Futsal flats or non-marking indoor shoes and covered shin guards required.',
            accent: 'blue',
          },
        ].map((card) => {
          const Icon = card.icon;
          const isEmerald = card.accent === 'emerald';
          return (
            <div
              key={card.title}
              className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-2.5"
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                  isEmerald
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : 'bg-[#EFF6FF] text-[#2563EB]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-extrabold text-[#0A1526]">{card.title}</h2>
              <p className="text-xs text-[#475569] leading-relaxed">{card.body}</p>
            </div>
          );
        })}
      </section>

      {/* Venue Card */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#059669]">
              <MapPin className="w-3.5 h-3.5" />
              <span>Home Court</span>
            </div>
            <h2 className="text-lg font-extrabold text-[#0A1526]">
              F.O. Moxley Community Center
            </h2>
            <p className="text-sm text-[#475569]">
              225 E 3rd Ave, Bowling Green, KY 42101. Hosted by Bowling Green Parks &amp; Rec.
            </p>
          </div>

          <a
            href="https://maps.google.com/?q=F.O.+Moxley+Community+Center+225+E+3rd+Ave+Bowling+Green+KY+42101"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors self-start sm:self-auto"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Get Directions</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#F1F5F9] text-xs">
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span className="block text-[11px] font-bold uppercase text-[#64748B]">Surface</span>
            <span className="font-bold text-[#0A1526]">Indoor Hardwood</span>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span className="block text-[11px] font-bold uppercase text-[#64748B]">Goals</span>
            <span className="font-bold text-[#0A1526]">Regulation 3m x 2m</span>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span className="block text-[11px] font-bold uppercase text-[#64748B]">Seating</span>
            <span className="font-bold text-[#0A1526]">Bleachers &amp; Mezzanine</span>
          </div>
          <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span className="block text-[11px] font-bold uppercase text-[#64748B]">Tiebreaker</span>
            <span className="font-bold text-[#0A1526]">Best-of-5 PKs (Playoffs)</span>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold tracking-tight text-[#0A1526]">
          Frequently Asked Questions
        </h2>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl divide-y divide-[#F1F5F9] overflow-hidden">
          {FAQS.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={faq.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[11px] font-bold text-[#475569] shrink-0">
                      {faq.category}
                    </span>
                    <span className="text-sm font-bold text-[#0A1526]">{faq.q}</span>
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

      {/* Registration & Operations */}
      <section className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl p-6 space-y-2">
        <h2 className="text-base font-extrabold text-[#064E3B]">
          Season Registration &amp; Matchday Desk
        </h2>
        <p className="text-sm text-[#065F46] leading-relaxed">
          Team registration opens ahead of each Winter and Spring season (Division A and Division B). Watch the News page for open registration windows and deposit deadlines, or speak with league directors at the F.O. Moxley scorekeeper desk on matchdays.
        </p>
      </section>
    </div>
  );
};
