import React, { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { NewsItem } from '../types/league';
import { formatShortDate } from '../utils/dateTime';

interface StoryModalProps {
  story: NewsItem | null;
  onClose: () => void;
}

export const StoryModal: React.FC<StoryModalProps> = ({ story, onClose }) => {
  useEffect(() => {
    if (!story) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [story, onClose]);

  if (!story) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#060D1A]/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-[#1E3252]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-[#0A1526] text-white px-6 py-4 border-b-2 border-[#10B981] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded bg-[#10B981] text-[#04121D] font-black uppercase tracking-wider text-[10px]">
              {story.category}
            </span>
            <span className="text-[#CBD5E1] font-semibold tabular-nums">
              {formatShortDate(story.date)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close article"
            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#162947] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-black text-[#0A1526] leading-snug">
              {story.title}
            </h2>
            <p className="text-xs font-bold text-[#64748B]">By {story.author}</p>
          </div>

          {story.imageUrl && (
            <div className="rounded-xl overflow-hidden border border-[#D5DFEC] bg-[#0F1E36] flex items-center justify-center">
              <img
                src={story.imageUrl}
                alt={story.title}
                className="w-full max-h-80 object-contain sm:object-cover"
              />
            </div>
          )}

          {story.summary && (
            <p className="text-sm font-semibold text-[#0A1526] leading-relaxed">
              {story.summary}
            </p>
          )}

          {story.content && (
            <div className="text-sm text-[#475569] leading-relaxed whitespace-pre-line">
              {story.content}
            </div>
          )}

          {story.ctaUrl && (
            <div className="pt-2">
              <a
                href={story.ctaUrl}
                target={
                  story.ctaUrl.startsWith('http') && !story.ctaUrl.includes('bgfutsal.com')
                    ? '_blank'
                    : undefined
                }
                rel="noopener noreferrer"
                onClick={() => {
                  if (story.ctaUrl.includes('#/')) onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-extrabold transition-colors shadow-xs"
              >
                <span>Open Link</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
