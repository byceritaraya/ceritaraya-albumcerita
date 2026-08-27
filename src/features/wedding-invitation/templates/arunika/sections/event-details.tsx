import React from 'react';
import { EventDetailsSectionData } from '../../types';

interface Props {
  data: Record<string, unknown>;
}

/**
 * Formats a YYYY-MM-DD date string into Indonesian long-form date.
 *
 * Parsing approach to avoid timezone-shift bugs:
 *   - Split the string into year/month/day integers directly.
 *   - Construct a Date using the Date.UTC() form so the date object
 *     represents midnight UTC on that calendar date.
 *   - Format with Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', ... })
 *     so the formatter reads back the UTC date, not a local-shifted date.
 *
 * Result: "Sabtu, 27 September 2026"
 * Returns null if the input is absent, empty, or malformed.
 */
function formatDateIndonesian(dateStr: string | undefined): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;

  // Must match YYYY-MM-DD exactly
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1; // Date.UTC months are 0-indexed
  const day = parseInt(match[3], 10);

  const utcMs = Date.UTC(year, month, day);
  if (isNaN(utcMs)) return null;

  const date = new Date(utcMs);

  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'UTC',        // Read the UTC date, not local time
      weekday: 'long',        // "Sabtu"
      day: 'numeric',         // "27"
      month: 'long',          // "September"
      year: 'numeric',        // "2026"
    }).format(date);
  } catch {
    // Intl not available in this environment — fall back to raw string
    return trimmed;
  }
}

export function ArunikaEventDetailsSection({ data }: Props) {
  const eventData = data as unknown as EventDetailsSectionData;

  const formattedDate = formatDateIndonesian(eventData.date);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-center px-6 py-12">
      <h2 className="text-xl md:text-2xl font-serif text-stone-800 mb-6">
        {eventData.title || 'Acara Pernikahan'}
      </h2>

      <div className="flex flex-col gap-4 text-stone-700 max-w-md w-full">
        {/* Date — only rendered when a date is present */}
        {formattedDate && (
          <div>
            <h3 className="text-sm font-semibold tracking-wider uppercase text-stone-400 mb-1">Tanggal</h3>
            <p className="text-lg font-serif">{formattedDate}</p>
          </div>
        )}

        {/* Venue + Address */}
        <div>
          <h3 className="text-sm font-semibold tracking-wider uppercase text-stone-400 mb-1">Tempat</h3>
          <p className="text-lg font-serif font-medium">{eventData.venue || 'Nama Venue'}</p>
          <p className="text-sm text-stone-500 mt-1">{eventData.address || 'Alamat Venue'}</p>
        </div>

        {/* Google Maps CTA — only rendered when a URL is present */}
        {eventData.google_maps_url && (
          <div className="mt-2">
            <a
              href={eventData.google_maps_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors"
            >
              {/* Map-pin icon — inline SVG so no extra dependency is needed */}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4 text-stone-500 flex-shrink-0"
                aria-hidden="true"
              >
                <path d="M20 10c0 6-8 13-8 13s-8-7-8-13a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              Buka Rute di Google Maps
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
