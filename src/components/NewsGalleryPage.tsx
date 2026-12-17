import React, { useMemo, useState } from 'react';
import { ArrowRight, Camera, LayoutGrid, List, X } from 'lucide-react';
import { LEAGUE_PHOTOS, MediaPhoto } from '../data/mediaAssets';
import { NewsItem } from '../types/league';
import { formatShortDate } from '../utils/dateTime';

interface NewsGalleryPageProps {
  news: NewsItem[];
  onOpenStory: (story: NewsItem) => void;
}

export const NewsGalleryPage: React.FC<NewsGalleryPageProps> = ({ news, onOpenStory }) => {
  const [category, setCategory] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [lightboxPhoto, setLightboxPhoto] = useState<MediaPhoto | null>(null);

  const sortedNews = useMemo(
    () => [...news].sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [news]
  );

  const categories = useMemo(() => {
    const cats = Array.from(new Set(sortedNews.map((n) => n.category).filter(Boolean)));
    return ['All', ...cats];
  }, [sortedNews]);

  const filteredNews = useMemo(() => {
    if (category === 'All') return sortedNews;
    return sortedNews.filter((n) => n.category === category);
  }, [sortedNews, category]);

  return (
    <div className="space-y-12">
      {/* News Section */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0A1526]">
              News &amp; Announcements
            </h1>
            <p className="text-sm text-[#475569]">
              League recaps, registration windows, and official updates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-[#059669] text-white'
                      : 'bg-white border border-[#D5DFEC] text-[#475569] hover:text-[#0A1526]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="inline-flex p-1 rounded-xl bg-white border border-[#D5DFEC]">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-label="List view"
                title="List view"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[#0A1526] text-white'
                    : 'text-[#475569] hover:text-[#0A1526]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                title="Grid view"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[#0A1526] text-white'
                    : 'text-[#475569] hover:text-[#0A1526]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'list' ? (
          <div className="bg-white border border-[#D5DFEC] rounded-2xl divide-y divide-[#EEF2F6] overflow-hidden shadow-md">
            {filteredNews.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenStory(item)}
                className="group w-full text-left px-5 py-4 hover:bg-[#F8FAFC] transition-colors flex items-start justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-extrabold text-[#059669] uppercase tracking-wider text-[11px]">
                      {item.category}
                    </span>
                    <span className="text-[#94A3B8] tabular-nums font-semibold">
                      {formatShortDate(item.date)}
                    </span>
                  </div>
                  <h2 className="text-base font-extrabold text-[#0A1526] group-hover:text-[#059669] transition-colors leading-snug">
                    {item.title}
                  </h2>
                  {item.summary && (
                    <p className="text-xs sm:text-sm text-[#475569] leading-relaxed line-clamp-2 max-w-3xl">
                      {item.summary}
                    </p>
                  )}
                </div>

                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    className="w-24 h-16 sm:w-32 sm:h-20 rounded-xl object-cover shrink-0 border border-[#E2E8F0]"
                  />
                ) : (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs font-extrabold text-[#64748B] group-hover:text-[#059669] self-center shrink-0">
                    <span>Read</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredNews.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenStory(item)}
                className="group text-left bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden hover:border-[#059669] transition-colors flex flex-col justify-between shadow-sm cursor-pointer"
              >
                <div>
                  {item.imageUrl && (
                    <div className="aspect-[16/9] bg-[#F1F5F9] overflow-hidden border-b border-[#E2E8F0]">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                      />
                    </div>
                  )}
                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="font-extrabold text-[#059669]">{item.category}</span>
                      <span className="tabular-nums">{formatShortDate(item.date)}</span>
                    </div>
                    <h2 className="text-base font-extrabold text-[#0A1526] group-hover:text-[#059669] transition-colors leading-snug">
                      {item.title}
                    </h2>
                    {item.summary && (
                      <p className="text-xs text-[#475569] leading-relaxed line-clamp-3">
                        {item.summary}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-5 pb-4 text-xs font-extrabold text-[#0A1526] group-hover:text-[#059669] inline-flex items-center gap-1">
                  <span>Read more</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Matchday Photo Gallery */}
      <section className="space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#1E40AF]">
            <Camera className="w-3.5 h-3.5" />
            <span>Matchday Photography</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#0A1526]">
            Inside F.O. Moxley Gym
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {LEAGUE_PHOTOS.map((photo) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setLightboxPhoto(photo)}
              className="group text-left bg-white border border-[#D5DFEC] rounded-2xl overflow-hidden hover:border-[#1E40AF] transition-colors shadow-sm cursor-pointer"
            >
              <div className="aspect-[4/3] bg-[#0A1526] overflow-hidden">
                <img
                  src={photo.src}
                  alt={photo.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-104 transition-transform duration-300"
                />
              </div>
              <div className="p-4 space-y-1">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#1E40AF]">
                  {photo.categoryLabel}
                </span>
                <h3 className="text-sm font-extrabold text-[#0A1526]">{photo.title}</h3>
                <p className="text-xs text-[#64748B] line-clamp-2">{photo.caption}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0]">
              <div>
                <h3 className="text-sm font-extrabold text-[#0A1526]">{lightboxPhoto.title}</h3>
                <p className="text-xs text-[#64748B]">{lightboxPhoto.location}</p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#0A1526] max-h-[70vh] flex items-center justify-center">
              <img
                src={lightboxPhoto.src}
                alt={lightboxPhoto.title}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
            <div className="px-5 py-3.5 text-xs text-[#475569] leading-relaxed">
              {lightboxPhoto.caption}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
