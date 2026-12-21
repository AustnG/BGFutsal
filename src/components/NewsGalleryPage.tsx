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
import { LEAGUE_LOGOS, LEAGUE_PHOTOS } from '../data/mediaAssets';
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
    return { bar: 'border-l-[#2563EB]', badge: 'bg-[#DBEAFE] text-[#1E3A8A]' };
  }
  return { bar: 'border-l-[#D97706]', badge: 'bg-[#FEF3C7] text-[#92400E]' };
}

export const NewsGalleryPage: React.FC<NewsGalleryPageProps> = ({ news, onOpenStory }) => {
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [page, setPage] = useState<number>(1);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const sortedNews = useMemo(
    () => [...news].reverse().sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [news]
  );

  const leadStory = sortedNews[0] || null;
  const archiveStories = leadStory ? sortedNews.slice(1) : [];
  const totalPages = Math.max(1, Math.ceil(archiveStories.length / STORIES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageStories = archiveStories.slice(
    (safePage - 1) * STORIES_PER_PAGE,
    safePage * STORIES_PER_PAGE
  );

  const activePhoto = LEAGUE_PHOTOS[activePhotoIndex % LEAGUE_PHOTOS.length] || LEAGUE_PHOTOS[0];
  const lightboxPhoto =
    lightboxIndex !== null ? LEAGUE_PHOTOS[lightboxIndex % LEAGUE_PHOTOS.length] || null : null;

  const stepPhoto = (delta: number) => {
    setActivePhotoIndex((prev) => (prev + delta + LEAGUE_PHOTOS.length) % LEAGUE_PHOTOS.length);
  };

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      else if (e.key === 'ArrowRight') {
        setLightboxIndex((i) => (i === null ? null : (i + 1) % LEAGUE_PHOTOS.length));
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) =>
          i === null ? null : (i - 1 + LEAGUE_PHOTOS.length) % LEAGUE_PHOTOS.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex]);

  return (
    <div className="space-y-8">
      {/* 1. CLEAN DARK HEADER BAR */}
      <section className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] border-b-4 border-b-[#10B981] p-4 sm:p-5 shadow-md flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            News &amp; Matchday Gallery
          </h1>
          <p className="text-xs text-[#94A3B8]">
            League dispatches, recaps, and matchday photography from F.O. Moxley Gym
          </p>
        </div>

        <div className="hidden md:inline-flex p-0.5 rounded-lg bg-[#12223C] border border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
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
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-white text-[#0A1526]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Grid</span>
          </button>
        </div>
      </section>

      {/* 2. UNIFIED NEWS FLOW: Featured Lead Story -> All Stories directly below */}
      <section className="space-y-5">
        {leadStory && (
          <article
            onClick={() => onOpenStory(leadStory)}
            className={`group relative bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] overflow-hidden shadow-lg cursor-pointer hover:border-[#10B981] transition-all flex flex-col justify-end ${
              leadStory.imageUrl
                ? 'min-h-[260px] sm:min-h-[340px]'
                : 'min-h-[220px] sm:min-h-[270px]'
            }`}
          >
            {leadStory.imageUrl ? (
              <img
                src={leadStory.imageUrl}
                alt={leadStory.title}
                className="absolute inset-0 w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#0A1526] via-[#102542] to-[#063326] flex items-center justify-end pr-6 sm:pr-12">
                <img
                  src={LEAGUE_LOGOS.whiteSquare}
                  alt="BG Futsal"
                  className="w-28 h-28 sm:w-44 sm:h-44 object-contain opacity-20 sm:opacity-30 group-hover:scale-105 transition-transform duration-500"
                />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#06181A] via-[#0A1526]/75 to-[#0A1526]/20" />

            <div className="relative z-10 p-5 sm:p-7 space-y-2.5 max-w-3xl">
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-0.5 rounded-md bg-[#10B981] text-[#04121D] text-[11px] font-black uppercase tracking-wider">
                  Featured · {leadStory.category}
                </span>
                <span className="text-[#CBD5E1] tabular-nums">
                  {formatShortDate(leadStory.date)}
                </span>
              </div>
              <h2 className="text-xl sm:text-3xl font-black tracking-tight leading-snug group-hover:text-[#6EE7B7] transition-colors">
                {leadStory.title}
              </h2>
              {leadStory.summary && (
                <p className="text-xs sm:text-sm text-[#E2E8F0] line-clamp-2 max-w-2xl">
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

        {archiveStories.length > 0 && (
          <div className="space-y-4">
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
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                {pageStories.map((item) => {
                  const accent = getCategoryAccent(item.category);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenStory(item)}
                      className={`group h-full text-left bg-white border border-[#D5DFEC] border-t-4 ${accent.bar.replace('border-l-', 'border-t-')} rounded-2xl overflow-hidden hover:shadow-md hover:-translate-y-0.5 transition-all flex flex-col justify-between cursor-pointer`}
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
          </div>
        )}
      </section>

      {/* 3. DEDICATED MATCHDAY PHOTOGRAPHY SHOWCASE (Cleanly separated below news on all viewports) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#1E40AF]" />
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-[#0A1526]">
                Matchday Photo Gallery
              </h2>
              <p className="text-xs text-[#64748B]">
                Tap any frame to view full-screen photography from F.O. Moxley Gym.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => stepPhoto(-1)}
              aria-label="Previous photo"
              className="p-1.5 rounded-lg bg-[#0A1526] hover:bg-[#059669] text-white transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-extrabold text-[#475569] tabular-nums px-1.5 whitespace-nowrap shrink-0">
              {(activePhotoIndex % LEAGUE_PHOTOS.length) + 1} / {LEAGUE_PHOTOS.length}
            </span>
            <button
              type="button"
              onClick={() => stepPhoto(1)}
              aria-label="Next photo"
              className="p-1.5 rounded-lg bg-[#0A1526] hover:bg-[#059669] text-white transition-colors cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="bg-[#0A1526] text-white rounded-2xl border border-[#1E3252] overflow-hidden shadow-lg grid grid-cols-1 lg:grid-cols-12">
          {/* Active Large Frame */}
          <div
            onClick={() => setLightboxIndex(activePhotoIndex % LEAGUE_PHOTOS.length)}
            className="lg:col-span-8 relative aspect-[16/10] lg:aspect-auto lg:min-h-[340px] bg-[#060D1A] overflow-hidden cursor-pointer group"
          >
            <img
              src={activePhoto.src}
              alt={activePhoto.title}
              className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#060D1A]/95 via-transparent to-transparent" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex(activePhotoIndex % LEAGUE_PHOTOS.length);
              }}
              aria-label="Expand full screen"
              className="absolute top-3 right-3 p-2 rounded-lg bg-black/55 hover:bg-[#059669] text-white transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <div className="absolute bottom-0 inset-x-0 p-4 sm:p-5 space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#34D399]">
                {activePhoto.categoryLabel} · {activePhoto.location}
              </span>
              <h3 className="text-base sm:text-lg font-black text-white leading-snug">
                {activePhoto.title}
              </h3>
              <p className="text-xs text-[#CBD5E1] line-clamp-2 hidden sm:block">
                {activePhoto.caption}
              </p>
            </div>
          </div>

          {/* Thumbnail Grid */}
          <div className="lg:col-span-4 p-3 sm:p-4 bg-[#0F1E36] border-t lg:border-t-0 lg:border-l border-white/10 grid grid-cols-3 lg:grid-cols-2 gap-2 content-start">
            {LEAGUE_PHOTOS.map((photo, idx) => {
              const selected = idx === activePhotoIndex % LEAGUE_PHOTOS.length;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setActivePhotoIndex(idx)}
                  className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                    selected
                      ? 'border-[#10B981] opacity-100 ring-1 ring-[#10B981]/50'
                      : 'border-transparent opacity-60 hover:opacity-100'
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

      {/* Lightbox Modal */}
      {lightboxPhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.title}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E8F0] gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#0A1526] truncate">{lightboxPhoto.title}</h3>
                <p className="text-xs text-[#64748B] truncate">{lightboxPhoto.location}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) =>
                      i === null ? null : (i - 1 + LEAGUE_PHOTOS.length) % LEAGUE_PHOTOS.length
                    )
                  }
                  aria-label="Previous photo"
                  className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-bold text-[#64748B] tabular-nums whitespace-nowrap">
                  {(lightboxIndex % LEAGUE_PHOTOS.length) + 1} / {LEAGUE_PHOTOS.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((i) =>
                      i === null ? null : (i + 1) % LEAGUE_PHOTOS.length
                    )
                  }
                  aria-label="Next photo"
                  className="p-1.5 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Close photo"
                  className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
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
