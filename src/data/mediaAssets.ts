export interface MediaPhoto {
  id: string;
  src: string;
  title: string;
  caption: string;
  category: 'action' | 'championship' | 'community' | 'goalkeeping';
  categoryLabel: string;
  location: string;
  date: string;
}

export const LEAGUE_LOGOS = {
  whiteSquare: '/logos/bgfutsal-white.png',
  blackSquare: '/logos/bgfutsal-black.png',
  icon: '/logos/bgfutsal-icon.png',
  wide: '/logos/bgfutsal-wide.png',
} as const;

export const LEAGUE_PHOTOS: MediaPhoto[] = [
  {
    id: 'photo-champ-01',
    src: '/images/gallery/championship-trophy.jpg',
    title: 'Championship Trophy Ceremony',
    caption:
      'Championship winners celebrating with the season trophy alongside teammates, family, and supporters in front of the goal at F.O. Moxley Community Center.',
    category: 'championship',
    categoryLabel: 'Championships',
    location: 'F.O. Moxley Community Center',
    date: 'Postseason Finals',
  },
  {
    id: 'photo-action-01',
    src: '/images/gallery/matchday-duel.jpg',
    title: '1v1 Matchday Intensity',
    caption:
      'High-speed duel for possession on the indoor hardwood court, showcasing quick turns and close ball control in tight spaces.',
    category: 'action',
    categoryLabel: 'Match Action',
    location: 'Main Court, F.O. Moxley',
    date: 'Regular Season',
  },
  {
    id: 'photo-action-02',
    src: '/images/gallery/hardwood-battle.jpg',
    title: 'BGPR Hardwood Battle',
    caption:
      'Physical contest for possession near the Bowling Green Parks & Rec wall padding during weekend league play.',
    category: 'action',
    categoryLabel: 'Match Action',
    location: 'F.O. Moxley Community Center',
    date: 'League Matchday',
  },
  {
    id: 'photo-keeper-01',
    src: '/images/gallery/goalkeeper-ready.jpg',
    title: 'Shot-Stopper Locked In',
    caption:
      'Focused futsal goalkeeper in position defending the net, ready for rapid-fire reaction saves and quick distribution.',
    category: 'goalkeeping',
    categoryLabel: 'Goalkeeping',
    location: 'Main Goal, F.O. Moxley Gym',
    date: 'Playoff Tournament',
  },
  {
    id: 'photo-action-03',
    src: '/images/gallery/dribble-attack.jpg',
    title: 'Dribble Attack & Crowd Atmosphere',
    caption:
      'Attacking midfielder taking on a defender with spectators packing the sidelines and bleachers.',
    category: 'action',
    categoryLabel: 'Match Action',
    location: 'F.O. Moxley Main Gym',
    date: 'Evening Showcase',
  },
  {
    id: 'photo-community-01',
    src: '/images/gallery/sideline-community.jpg',
    title: 'Sideline Camaraderie & Fan Spirit',
    caption:
      'Post-goal celebration and vibrant local community atmosphere in front of the packed spectator bleachers.',
    category: 'community',
    categoryLabel: 'Community',
    location: 'Spectator Bleachers, F.O. Moxley',
    date: 'Matchday Sideline',
  },
];
