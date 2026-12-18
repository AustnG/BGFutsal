import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Maximize2,
  X,
} from 'lucide-react';
import { LEAGUE_PHOTOS, MediaPhoto } from '../data/mediaAssets';
import { NewsItem } from '../types/league';
import { formatShortDate, parseIsoDateParts } from '../utils/dateTime';

interface NewsGalleryPageProps {
  news: NewsItem[];
  onOpenStory: (story: NewsItem) => void;
}

const STORIES_PER_PAGE = 6;
const SHORT_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function getCategoryAccent(category: string): { bar: string; badge: string } {
  const c = category.toLowerCase();
  if (c.includes('recap') || c.includes('match')) {
    return { bar: 'border-l-[#059669]', badge: 'bg-[#D1FAE5] text-[#065F46]' };
  }
  if (c.includes('reg')) {
    return { bar: 'border-l-[#1E40AF]', badge: 'bg-[#DBEAFE] text-[#1E3A8A]' };
  }
  return { bar: 'border-l-[#D97706]', badge: 'bg-[#FEF3C7] text-[#92400E]' };
}

export const NewsGalleryPage: React.FC<NewsGalleryPageProps> = ({ news, onOpenStory }) => {
  const [category, setCategory] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [page, setPage] = useState<number>(1);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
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

  useEffect(() => {
    setPage(1);
  }, [category]);

  const leadStory = filteredNews[0] || null;
  const archiveStories = leadStory ? filteredNews.slice(1) : [];
  const totalPages = Math.max(1, Math.ceil(archiveStories.length / STORIES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStories = archiveStories.slice(
    (safePage - 1) * STORIES_PER_PAGE,
    safePage * STORIES_PER_PAGE
  );

  const activePhoto = LEAGUE_PHOTOS[activePhotoIndex % LEAGUE_PHOTOS.length] || LEAGUE_PHOTOS[0];

  const stepPhoto = (delta: number) => {
    setActivePhotoIndex((prev) => (prev + delta + LEAGUE_PHOTOS.length) % LEAGUE_PHOTOS.length);
  };

  return (
    <div className="space-y-7">
      {/* 1. COMPACT DARK HEADER BAR */}
      <section className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] border-b-4 border-b-[#10B981] p-4 sm:p-5 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            News &amp; Matchday Gallery
          </h1>
          <p className="text-xs text-[#94A3B8]">
            Featured updates, photography from F.O. Moxley Gym, and the league archive
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-[#059669] text-white'
                    : 'bg-[#12223C] text-[#CBD5E1] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-[#12223C] border border-white/10">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-[#0A1526]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-[#0A1526]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. CONSOLIDATED TOP SHOWCASE: Featured Story (7 cols) + Matchday Photography Cinema (5 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Featured Story */}
        {leadStory && (
          <article
            onClick={() => onOpenStory(leadStory)}
            className="lg:col-span-7 group relative bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] overflow-hidden shadow-lg cursor-pointer hover:border-[#10B981] transition-all flex flex-col justify-end min-h-[300px] sm:min-h-[340px]"
          >
            <img
              src={leadStory.imageUrl || LEAGUE_PHOTOS[0].src}
              alt={leadStory.title}
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#06181A] via-[#0A1526]/75 to-[#0A1526]/20" />

            <div className="relative z-10 p-5 sm:p-6 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-0.5 rounded-md bg-[#10B981] text-[#04121D] text-[11px] font-black uppercase tracking-wider">
                  Featured · {leadStory.category}
                </span>
                <span className="text-[#CBD5E1] tabular-nums">
                  {formatShortDate(leadStory.date)}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-snug group-hover:text-[#6EE7B7] transition-colors">
                {leadStory.title}
              </h2>
              {leadStory.summary && (
                <p className="text-xs sm:text-sm text-[#E2E8F0] line-clamp-2 max-w-xl">
                  {leadStory.summary}
                </p>
              )}
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#34D399] group-hover:text-white transition-colors">
                  <span>Read Full Story</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </article>
        )}

        {/* Matchday Photography Cinema Box */}
        <div className="lg:col-span-5 bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] overflow-hidden shadow-lg flex flex-col">
          <div className="px-4 py-2.5 bg-[#0F1E36] border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#93C5FD]">
              <Camera className="w-3.5 h-3.5" />
              <span>Matchday Photos</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepPhoto(-1)}
                aria-label="Previous photo"
                className="p-1 rounded-md bg-[#162947] hover:bg-[#059669] text-white transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-bold text-[#94A3B8] tabular-nums px-1">
                {(activePhotoIndex % LEAGUE_PHOTOS.length) + 1}/{LEAGUE_PHOTOS.length}
              </span>
              <button
                type="button"
                onClick={() => stepPhoto(1)}
                aria-label="Next photo"
                className="p-1 rounded-md bg-[#162947] hover:bg-[#059669] text-white transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightboxPhoto(activePhoto)}
                aria-label="Expand full screen"
                className="ml-1 p-1 rounded-md bg-[#162947] hover:bg-[#1E40AF] text-white transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            onClick={() => setLightboxPhoto(activePhoto)}
            className="relative flex-1 min-h-[190px] bg-[#060D1A] overflow-hidden cursor-pointer group"
          >
            <img
              src={activePhoto.src}
              alt={activePhoto.title}
              className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060D1A]/95 via-transparent to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-3.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#34D399]">
                {activePhoto.categoryLabel}
              </span>
              <h3 className="text-sm font-black text-white leading-snug">
                {activePhoto.title}
              </h3>
            </div>
          </div>

          {/* Compact Filmstrip Thumbnails */}
          <div className="p-2.5 bg-[#0F1E36] border-t border-white/10 grid grid-cols-6 gap-1.5">
            {LEAGUE_PHOTOS.map((photo, idx) => {
              const selected = idx === activePhotoIndex % LEAGUE_PHOTOS.length;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setActivePhotoIndex(idx)}
                  className={`aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                    selected
                      ? 'border-[#10B981] opacity-100'
                      : 'border-transparent opacity-55 hover:opacity-95'
                  }`}
                >
                  <img
                    src={photo.src}
                    alt={photo.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. STYLED, PAGINATED NEWS ARCHIVE */}
      {archiveStories.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-black tracking-tight text-[#0A1526]">
              League Stories
            </h2>
            <span className="text-xs font-bold text-[#64748B] tabular-nums">
              Page {safePage} of {totalPages} ({archiveStories.length} stories)
            </span>
          </div>

          {viewMode === 'list' ? (
            <div className="space-y-3">
              {pageStories.map((item) => {
                const accent = getCategoryAccent(item.category);
                const dateParts = parseIsoDateParts(item.date);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenStory(item)}
                    className={`group w-full text-left bg-white border border-[#D5DFEC] border-l-4 ${accent.bar} rounded-2xl p-4 hover:shadow-md hover:border-[#0A1526] transition-all flex items-center justify-between gap-4 cursor-pointer`}
                  >
                    {/* Calendar Date Block */}
                    {dateParts && (
                      <div className="hidden sm:flex flex-col items-center justify-center w-14 h-14 rounded-xl bg-[#0F1E36] text-white shrink-0 tabular-nums">
                        <span className="text-[10px] font-black uppercase text-[#34D399] leading-none">
                          {SHORT_MONTHS[dateParts.month - 1]}
                        </span>
                        <span className="text-lg font-black leading-tight">
                          {dateParts.day}
                        </span>
                        <span className="text-[9px] font-bold text-[#94A3B8] leading-none">
                          {dateParts.year}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider ${accent.badge}`}
                        >
                          {item.category}
                        </span>
                        <span className="sm:hidden text-[#64748B] font-semibold tabular-nums">
                          {formatShortDate(item.date)}
                        </span>
                        <span className="text-[#94A3B8] text-[11px] font-semibold hidden sm:inline">
                          {item.author}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-black text-[#0A1526] group-hover:text-[#059669] transition-colors leading-snug">
                        {item.title}
                      </h3>
                      {item.summary && (
                        <p className="text-xs text-[#475569] leading-relaxed line-clamp-2">
                          {item.summary}
                        </p>
                      )}
                    </div>

                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-20 h-16 sm:w-28 sm:h-20 rounded-xl object-cover shrink-0 border border-[#E2E8F0] bg-[#0F1E36]"
                      />
                    ) : (
                      <span className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F4F7FB] text-[#475569] group-hover:bg-[#059669] group-hover:text-white transition-colors shrink-0">
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {pageStories.map((item) => {
                const accent = getCategoryAccent(item.category);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onOpenStory(item)}
                    className={`group text-left bg-white border border-[#D5DFEC] border-t-4 ${accent.bar.replace('border-l-', 'border-t-')} rounded-2xl overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer`}
                  >
                    <div>
                      {item.imageUrl && (
                        <div className="aspect-[16/9] bg-[#0F1E36] overflow-hidden border-b border-[#E2E8F0]">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            loading="lazy"
                            className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                          />
                        </div>
                      )}
                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${accent.badge}`}
                          >
                            {item.category}
                          </span>
                          <span className="text-[#64748B] font-semibold tabular-nums">
                            {formatShortDate(item.date)}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-black text-[#0A1526] group-hover:text-[#059669] transition-colors leading-snug">
                          {item.title}
                        </h3>
                        {item.summary && (
                          <p className="text-xs text-[#475569] leading-relaxed line-clamp-3">
                            {item.summary}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="px-4 pb-4 text-xs font-extrabold text-[#0A1526] group-hover:text-[#059669] inline-flex items-center gap-1">
                      <span>Read story</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors ${
                  safePage <= 1
                    ? 'bg-white/60 border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                    : 'bg-white border-[#D5DFEC] text-[#0A1526] hover:border-[#059669] cursor-pointer shadow-xs'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>

              <span className="sm:hidden text-xs font-extrabold text-[#475569] tabular-nums">
                Page {safePage} / {totalPages}
              </span>

              <div className="hidden sm:flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPage(num)}
                    className={`w-8 h-8 rounded-lg text-xs font-extrabold tabular-nums transition-colors cursor-pointer ${
                      num === safePage
                        ? 'bg-[#0A1526] text-white'
                        : 'bg-white border border-[#D5DFEC] text-[#475569] hover:border-[#059669]'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors ${
                  safePage >= totalPages
                    ? 'bg-white/60 border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                    : 'bg-white border-[#D5DFEC] text-[#0A1526] hover:border-[#059669] cursor-pointer shadow-xs'
                }`}
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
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
            <div className="bg-[#0A1526] max-h-[72vh] flex items-center justify-center">
              <img
                src={lightboxPhoto.src}
                alt={lightboxPhoto.title}
                className="max-h-[72vh] w-auto object-contain"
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
