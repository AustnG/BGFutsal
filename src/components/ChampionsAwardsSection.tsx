import React, { useMemo, useState } from 'react';
import { Award, Shield, Trophy } from 'lucide-react';
import { Division, Honor } from '../types/league';
import {
  AwardRaceGroup,
  formatCleanHonorStat,
  formatHonorRecipient,
  formatRankBadge,
  getHonorRank,
  groupDivisionAwardRaces,
  isGenericGoalkeeperLabel,
} from '../utils/honors';
import { navigateTo, teamHash } from '../utils/router';
import { resolveTeamColor, resolveTeamId, TeamLookupIndex } from '../utils/standings';

interface ChampionsAwardsSectionProps {
  division: Division;
  honors: Honor[];
  teamLookup: TeamLookupIndex;
}

function getAwardMeta(awardType: string) {
  if (awardType === 'division_winner') {
    return {
      label: 'Champion',
      subtitle: 'Division Winner',
      accentBg: 'bg-[#F59E0B]',
      accentText: 'text-[#0A1526]',
      borderTop: 'border-t-[#F59E0B]',
      badgeClasses: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
      rankPillClasses: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
      gradientFrom: '#1C1917',
      gradientTo: '#78350F',
      icon: Trophy,
    };
  }
  if (awardType === 'golden_boot') {
    return {
      label: 'Golden Boot',
      subtitle: 'Top Scorer',
      accentBg: 'bg-[#059669]',
      accentText: 'text-white',
      borderTop: 'border-t-[#059669]',
      badgeClasses: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
      rankPillClasses: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
      gradientFrom: '#06241C',
      gradientTo: '#065F46',
      icon: Award,
    };
  }
  if (awardType === 'golden_glove') {
    return {
      label: 'Golden Glove',
      subtitle: 'Top Goalkeeper',
      accentBg: 'bg-[#2563EB]',
      accentText: 'text-white',
      borderTop: 'border-t-[#2563EB]',
      badgeClasses: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
      rankPillClasses: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
      gradientFrom: '#0A1526',
      gradientTo: '#1E3A8A',
      icon: Shield,
    };
  }
  return {
    label: awardType.replace(/_/g, ' '),
    subtitle: 'Season Honor',
    accentBg: 'bg-[#0A1526]',
    accentText: 'text-white',
    borderTop: 'border-t-[#0A1526]',
    badgeClasses: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
    rankPillClasses: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]',
    gradientFrom: '#0A1526',
    gradientTo: '#1E3252',
    icon: Award,
  };
}

function getInitials(name: string, fallbackTeamName?: string): string {
  const cleaned = name
    .replace(/^#\d+\s*/, '')
    .replace(/[()]/g, ' ')
    .trim();
  const isGeneric = isGenericGoalkeeperLabel(cleaned);
  const source = cleaned && !isGeneric ? cleaned : (fallbackTeamName || '').trim();
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'BG';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function extractJerseyNumber(recipient: string): string | null {
  const match = recipient.trim().match(/^#(\d+)\b/);
  return match ? `#${match[1]}` : null;
}

function formatCompactRunnerUpStat(raw: string): string | null {
  const clean = formatCleanHonorStat(raw);
  if (!clean) return null;
  return clean.replace(/\s*Goals Against$/i, ' GA').replace(/\s*Goals Allowed$/i, ' GA');
}

interface AwardCardProps {
  race: AwardRaceGroup;
  division: Division;
  teamLookup: TeamLookupIndex;
}

const AwardCard: React.FC<AwardCardProps> = ({ race, division, teamLookup }) => {
  const { winner: honor, runnersUp, tiedRanks } = race;
  const [imgFailed, setImgFailed] = useState(false);
  const meta = getAwardMeta(honor.awardType);
  const Icon = meta.icon;

  const teamNameForColor = honor.teamName || honor.recipient;
  const teamColor = resolveTeamColor(teamLookup, teamNameForColor, division.seasonId);
  const teamId = resolveTeamId(teamLookup, teamNameForColor);
  const hasPhoto = Boolean(honor.photoUrl && honor.photoUrl.trim() && !imgFailed);
  const displayRecipient = formatHonorRecipient(honor);
  const initials = getInitials(displayRecipient, honor.teamName);
  const jerseyNum = extractJerseyNumber(displayRecipient);
  const isChampion = honor.awardType === 'division_winner';
  const cleanWinnerStat = formatCleanHonorStat(honor.statDetail);
  const isWinnerTied = tiedRanks.has(getHonorRank(honor));

  return (
    <article
      className={`bg-white border border-[#D5DFEC] border-t-4 ${meta.borderTop} rounded-2xl overflow-hidden shadow-xs flex flex-col`}
    >
      {/* Visual Header: Real Photo or Styled Broadcast Fallback */}
      <div className="relative h-40 sm:h-44 w-full overflow-hidden bg-[#0A1526]">
        {hasPhoto ? (
          <>
            <img
              src={honor.photoUrl}
              alt={`${meta.label}: ${displayRecipient}`}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1526]/80 via-[#0A1526]/20 to-transparent" />
          </>
        ) : (
          <div
            className="w-full h-full relative flex items-center justify-center overflow-hidden"
            style={{
              background: `linear-gradient(135deg, ${meta.gradientFrom} 0%, ${meta.gradientTo} 65%, ${teamColor} 100%)`,
            }}
          >
            {/* Subtle court/pitch ring pattern */}
            <div className="absolute -right-8 -bottom-8 w-36 h-36 rounded-full border border-white/10" />
            <div className="absolute -left-6 -top-6 w-24 h-24 rounded-full border border-white/10" />

            {/* Crest / Monogram Medallion */}
            <div className="relative z-10 flex flex-col items-center gap-2">
              <div
                className="w-16 h-16 rounded-2xl border-2 border-white/30 shadow-lg flex items-center justify-center relative"
                style={{ backgroundColor: teamColor }}
              >
                <span className="text-xl font-black tracking-tight text-white drop-shadow-xs">
                  {initials}
                </span>
                <span
                  className={`absolute -bottom-2 -right-2 w-7 h-7 rounded-lg ${meta.accentBg} ${meta.accentText} flex items-center justify-center shadow-md border border-white/20`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              {jerseyNum && !isChampion && (
                <span className="px-2 py-0.5 rounded-full bg-black/35 border border-white/15 text-[11px] font-black text-white tabular-nums">
                  {jerseyNum}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Top-left Award Pill */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider shadow-sm ${meta.accentBg} ${meta.accentText}`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{meta.label}</span>
          </span>
          {isWinnerTied && (
            <span className="px-2 py-0.5 rounded-full bg-[#0A1526]/80 text-white text-[10px] font-black uppercase tracking-wider border border-white/20 tabular-nums">
              T-1st
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            {meta.subtitle}
          </p>
          <h3 className="text-base sm:text-lg font-black text-[#0A1526] leading-tight truncate">
            {displayRecipient}
          </h3>

          {honor.teamName && !isChampion && (
            <div className="flex items-center gap-1.5 pt-0.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                style={{ backgroundColor: teamColor }}
              />
              {teamId ? (
                <button
                  type="button"
                  onClick={() => navigateTo(teamHash(teamId))}
                  className="text-xs font-extrabold text-[#334155] hover:text-[#059669] truncate cursor-pointer"
                >
                  {honor.teamName}
                </button>
              ) : (
                <span className="text-xs font-bold text-[#475569] truncate">
                  {honor.teamName}
                </span>
              )}
            </div>
          )}

          {isChampion && teamId && (
            <button
              type="button"
              onClick={() => navigateTo(teamHash(teamId))}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#059669] hover:text-[#047857] pt-0.5 cursor-pointer"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                style={{ backgroundColor: teamColor }}
              />
              <span>View Team Profile</span>
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {cleanWinnerStat && (
            <div className="pt-2 border-t border-[#E2E8F0]">
              <span
                className={`inline-block px-2.5 py-0.5 rounded-md border text-[11px] font-extrabold tabular-nums ${meta.badgeClasses}`}
              >
                {cleanWinnerStat}
              </span>
            </div>
          )}

          {runnersUp.length > 0 && (
            <div className="pt-2.5 border-t border-[#E2E8F0] space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-[#64748B]">
                Runners-Up &amp; Honorable Mention
              </p>
              <ul className="space-y-1.5">
                {runnersUp.map((entry) => {
                  const rank = getHonorRank(entry);
                  const badge = formatRankBadge(rank, tiedRanks.has(rank));
                  const entryTeamId = entry.teamName
                    ? resolveTeamId(teamLookup, entry.teamName)
                    : null;
                  const entryColor = entry.teamName
                    ? resolveTeamColor(teamLookup, entry.teamName, division.seasonId)
                    : '#64748B';
                  const isTeamOnlyGk =
                    entry.awardType === 'golden_glove' &&
                    isGenericGoalkeeperLabel(entry.recipient) &&
                    Boolean(entry.teamName);
                  const compactStat = formatCompactRunnerUpStat(entry.statDetail);

                  return (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-2 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-black tabular-nums shrink-0 ${meta.rankPillClasses}`}
                        >
                          {badge}
                        </span>
                        <div className="min-w-0 leading-tight">
                          {isTeamOnlyGk ? (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0 border border-black/15"
                                style={{ backgroundColor: entryColor }}
                              />
                              {entryTeamId ? (
                                <button
                                  type="button"
                                  onClick={() => navigateTo(teamHash(entryTeamId))}
                                  className="font-extrabold text-[#0A1526] hover:text-[#059669] truncate cursor-pointer"
                                >
                                  {entry.teamName}
                                </button>
                              ) : (
                                <span className="font-extrabold text-[#0A1526] truncate">
                                  {entry.teamName}
                                </span>
                              )}
                              <span className="text-[10px] font-bold text-[#64748B] shrink-0">
                                GK
                              </span>
                            </div>
                          ) : (
                            <>
                              <span className="block font-extrabold text-[#0A1526] truncate">
                                {formatHonorRecipient(entry)}
                              </span>
                              {entry.teamName && (
                                <span className="flex items-center gap-1 text-[11px] font-semibold text-[#475569] truncate">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: entryColor }}
                                  />
                                  {entryTeamId ? (
                                    <button
                                      type="button"
                                      onClick={() => navigateTo(teamHash(entryTeamId))}
                                      className="hover:text-[#059669] truncate cursor-pointer"
                                    >
                                      {entry.teamName}
                                    </button>
                                  ) : (
                                    <span className="truncate">{entry.teamName}</span>
                                  )}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {compactStat && (
                        <span
                          title={entry.statDetail}
                          className="text-[11px] font-extrabold text-[#334155] tabular-nums shrink-0 whitespace-nowrap"
                        >
                          {compactStat}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

export const ChampionsAwardsSection: React.FC<ChampionsAwardsSectionProps> = ({
  division,
  honors,
  teamLookup,
}) => {
  const awardRaces = useMemo(() => groupDivisionAwardRaces(honors), [honors]);

  if (awardRaces.length === 0) return null;

  const hasChampion = awardRaces.some((r) => r.awardType === 'division_winner');

  return (
    <section
      className="space-y-3"
      aria-label={hasChampion ? 'Champions and Awards' : 'Regular Season Awards'}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {hasChampion ? (
            <Trophy className="w-4 h-4 text-[#D97706]" />
          ) : (
            <Award className="w-4 h-4 text-[#059669]" />
          )}
          <h2 className="text-base sm:text-lg font-black tracking-tight text-[#0A1526]">
            {hasChampion ? 'Champions & Awards' : 'Regular Season Awards'}
          </h2>
        </div>
        <span className="text-xs font-bold text-[#64748B]">{division.name}</span>
      </div>

      <div
        className={`grid grid-cols-1 gap-4 items-start ${
          awardRaces.length === 1
            ? 'sm:grid-cols-1 max-w-md'
            : awardRaces.length === 2
              ? 'sm:grid-cols-2'
              : 'sm:grid-cols-3'
        }`}
      >
        {awardRaces.map((race) => (
          <AwardCard
            key={race.winner.id}
            race={race}
            division={division}
            teamLookup={teamLookup}
          />
        ))}
      </div>
    </section>
  );
};
