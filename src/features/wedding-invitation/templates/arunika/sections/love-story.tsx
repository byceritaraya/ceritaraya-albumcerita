import React from 'react';
import type { LoveStorySectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';
import { Heart } from 'lucide-react';

interface Props {
  data: Record<string, unknown>;
}

/**
 * Our Story section renderer for the Arunika template.
 * Renders a vertical timeline of the couple's journey.
 * Handles empty state gracefully.
 * Backward compatible: if no items, shows empty state.
 */
export function ArunikaLoveStorySection({ data }: Props) {
  const storyData = data as unknown as LoveStorySectionData;
  const heading = storyData.heading || 'Our Story';
  const items = storyData.items || [];

  return (
    <div className="flex flex-col items-center w-full min-h-[100svh] bg-stone-50 px-6 py-16 overflow-y-auto">
      <div className="w-full max-w-lg mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center mx-auto mb-5">
            <Heart className="w-5 h-5 text-rose-500 fill-rose-500" />
          </div>
          <h2 className="text-2xl md:text-3xl font-serif text-stone-800">
            {heading}
          </h2>
          <div className="w-10 h-px bg-stone-300 mx-auto mt-3" />
        </div>

        {items.length === 0 ? (
          // Empty state
          <div className="text-center text-stone-400 py-12">
            <p className="font-serif text-lg mb-1">Belum ada cerita</p>
            <p className="text-sm">Tambahkan momen perjalanan cinta kalian di sini.</p>
          </div>
        ) : (
          // Timeline
          <div className="relative">
            {/* Vertical connector line */}
            <div className="absolute left-4 top-2 bottom-2 w-px bg-stone-200" />

            <div className="space-y-10">
              {items.map((item, idx) => {
                const imageUrl = resolveMediaUrl(item.image_key);
                return (
                  <div key={item.id || idx} className="flex gap-6">
                    {/* Timeline dot */}
                    <div className="flex flex-col items-center flex-shrink-0">
                      <div className="w-8 h-8 rounded-full bg-stone-800 border-4 border-stone-50 flex items-center justify-center shadow-sm z-10">
                        <div className="w-2 h-2 rounded-full bg-white" />
                      </div>
                    </div>

                    {/* Content */}
                    <div className="flex-1 pb-2">
                      {/* Date label */}
                      <p className="text-xs font-sans tracking-[0.2em] uppercase text-stone-400 mb-1">
                        {item.date_label}
                      </p>

                      {/* Title */}
                      <h3 className="text-base md:text-lg font-serif text-stone-800 mb-1 leading-snug">
                        {item.title}
                      </h3>

                      {/* Description */}
                      {item.description && (
                        <p className="text-sm text-stone-500 leading-relaxed mb-3">
                          {item.description}
                        </p>
                      )}

                      {/* Optional image */}
                      {imageUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={imageUrl}
                          alt={item.title}
                          className="w-full max-h-56 object-cover rounded-xl border border-stone-100 shadow-sm"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
