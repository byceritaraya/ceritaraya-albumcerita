import React from 'react';
import type { LocationSectionData, EventScheduleItem } from '../../types';
import { MapPin, Calendar, Clock } from 'lucide-react';

interface Props {
  data: Record<string, unknown>;
  legacyEventDetailsData?: Record<string, unknown>;
}

/**
 * Formats YYYY-MM-DD to Indonesian long date.
 * e.g. "2026-09-12" → "12 September 2026"
 */
function formatDate(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T00:00:00`);
    if (isNaN(d.getTime())) return dateStr;
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

/**
 * Formats HH:mm time to display form.
 * e.g. "10:00" → "10:00 WIB"
 */
function formatTime(timeStr: string): string {
  return `${timeStr} WIB`;
}

interface EventCardProps {
  item: EventScheduleItem;
}

function EventCard({ item }: EventCardProps) {
  return (
    <div className="w-full max-w-sm mx-auto text-center">
      {/* Event name */}
      <h3 className="text-xs md:text-sm font-sans tracking-[0.25em] uppercase text-stone-400 mb-3">
        {item.event_name}
      </h3>

      {/* Date */}
      {item.date && (
        <div className="flex items-center justify-center gap-2 text-stone-700 mb-1">
          <Calendar className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
          <p className="text-sm md:text-base font-serif">
            {formatDate(item.date)}
          </p>
        </div>
      )}

      {/* Time */}
      {item.start_time && (
        <div className="flex items-center justify-center gap-2 text-stone-500 mb-4">
          <Clock className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
          <p className="text-sm font-sans">
            {formatTime(item.start_time)}
            {item.end_time && ` – ${formatTime(item.end_time)}`}
          </p>
        </div>
      )}

      {/* Venue */}
      {item.venue_name && (
        <div className="mb-1">
          <p className="text-base md:text-lg font-serif font-medium text-stone-800">
            {item.venue_name}
          </p>
        </div>
      )}

      {/* Address */}
      {item.address && (
        <p className="text-sm text-stone-500 leading-relaxed mb-4">
          {item.address}
        </p>
      )}

      {/* Google Maps CTA */}
      {item.google_maps_url && (
        <a
          href={item.google_maps_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-stone-800 text-white text-xs font-medium rounded-full hover:bg-stone-700 transition-colors tracking-wide"
        >
          <MapPin className="w-3.5 h-3.5" />
          Lihat di Google Maps
        </a>
      )}
    </div>
  );
}

/**
 * Event Details (formerly Location) section renderer.
 *
 * Phase 2J.6: supports multiple event schedule entries.
 *
 * Backward compatibility:
 * - If data.events[] exists, renders each entry as an EventCard.
 * - If data.events is absent, falls back to legacy flat fields (venue, address, google_maps_url).
 * - legacyEventDetailsData fallback still supported for oldest invitations.
 */
export function ArunikaLocationSection({ data, legacyEventDetailsData }: Props) {
  const locData = data as unknown as LocationSectionData;
  const legacyData = (legacyEventDetailsData || {}) as Record<string, string | undefined>;

  // Determine rendering mode
  const hasMultipleEvents = locData.events && locData.events.length > 0;

  return (
    <div className="flex flex-col items-center justify-start w-full min-h-[100svh] bg-stone-50 text-center px-6 py-16 overflow-y-auto">
      {/* Section header */}
      <div className="mb-10">
        <div className="w-10 h-10 rounded-full bg-stone-200 flex items-center justify-center mx-auto mb-5">
          <MapPin className="w-5 h-5 text-stone-600" />
        </div>
        <h2 className="text-2xl md:text-3xl font-serif text-stone-800">
          Detail Acara
        </h2>
        <div className="w-10 h-px bg-stone-300 mx-auto mt-3" />
      </div>

      {hasMultipleEvents ? (
        // ── Multi-event mode ──────────────────────────────────────────────────
        <div className="w-full max-w-xl space-y-12">
          {locData.events!.map((item, idx) => (
            <React.Fragment key={item.id || idx}>
              <EventCard item={item} />
              {idx < locData.events!.length - 1 && (
                <div className="w-16 h-px bg-stone-200 mx-auto" />
              )}
            </React.Fragment>
          ))}
        </div>
      ) : (
        // ── Legacy single-location mode ───────────────────────────────────────
        <div className="max-w-md">
          <p className="text-lg font-serif font-medium text-stone-800">
            {locData.venue || legacyData['venue'] || 'Nama Venue'}
          </p>
          <p className="text-sm text-stone-500 mt-2 leading-relaxed mb-8">
            {locData.address || legacyData['address'] || 'Alamat Venue'}
          </p>
          {(locData.google_maps_url || legacyData['google_maps_url']) ? (
            <a
              href={locData.google_maps_url || legacyData['google_maps_url']}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 bg-stone-800 text-white text-sm font-medium rounded-full hover:bg-stone-700 transition-colors"
            >
              <MapPin className="w-4 h-4" />
              Buka Peta
            </a>
          ) : (
            <button disabled className="inline-flex items-center gap-2 px-6 py-3 bg-stone-300 text-stone-500 text-sm font-medium rounded-full opacity-50 cursor-not-allowed">
              Peta Belum Tersedia
            </button>
          )}
        </div>
      )}
    </div>
  );
}
