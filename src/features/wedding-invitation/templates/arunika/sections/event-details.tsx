import React from 'react';
import { EventDetailsSectionData, LocationSectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';
import { CountdownTimer } from './countdown-timer';

interface Props {
  data: Record<string, unknown>;
  locationData?: Record<string, unknown>;
}

/**
 * Formats a YYYY-MM-DD date string into Indonesian long-form:
 * e.g. "2026-09-27" → "Sabtu, 27 September 2026"
 * Falls back to the raw string if parsing fails.
 */
function formatEventDate(dateStr: string): string {
  try {
    // Parse in local time by appending T00:00:00 (avoids UTC-day-shift)
    const d = new Date(`${dateStr}T00:00:00`);
    if (isNaN(d.getTime())) return dateStr;

    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];

    return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

export function ArunikaEventDetailsSection({ data, locationData }: Props) {
  const eventData = data as unknown as EventDetailsSectionData;
  const locData = (locationData || {}) as unknown as LocationSectionData;

  const bgUrl = resolveMediaUrl(eventData.background_image_key);

  // ── Countdown target epoch ─────────────────────────────────────────────────
  let targetEpochMs: number | null = null;
  if (eventData.date && eventData.time) {
    // Construct an ISO-8601 string anchored to Asia/Makassar (UTC+8)
    const dateStr = `${eventData.date}T${eventData.time}:00+08:00`;
    const time = new Date(dateStr).getTime();
    if (!isNaN(time)) {
      targetEpochMs = time;
    }
  }

  // ── Google Calendar URL ────────────────────────────────────────────────────
  let calendarUrl: string | null = null;
  if (targetEpochMs) {
    const startUtc = new Date(targetEpochMs);
    const endUtc = new Date(targetEpochMs + 2 * 60 * 60 * 1000); // assume 2-hour ceremony

    const formatGoogleDate = (d: Date) =>
      d.getUTCFullYear() +
      String(d.getUTCMonth() + 1).padStart(2, '0') +
      String(d.getUTCDate()).padStart(2, '0') + 'T' +
      String(d.getUTCHours()).padStart(2, '0') +
      String(d.getUTCMinutes()).padStart(2, '0') +
      String(d.getUTCSeconds()).padStart(2, '0') + 'Z';

    const dates = `${formatGoogleDate(startUtc)}/${formatGoogleDate(endUtc)}`;

    // Venue + address: canonical location section takes priority, then legacy event_details fields
    const legacyEventData = eventData as unknown as Record<string, string | undefined>;
    const resolvedVenue = locData.venue || legacyEventData['venue'] || '';
    const resolvedAddress = locData.address || legacyEventData['address'] || '';
    let locationString = resolvedVenue;
    if (resolvedAddress) {
      locationString += locationString ? `, ${resolvedAddress}` : resolvedAddress;
    }

    const params = new URLSearchParams();
    params.append('action', 'TEMPLATE');
    params.append('text', eventData.title || 'Wedding Event');
    params.append('dates', dates);
    if (locationString) params.append('location', locationString);
    // ctz sets the Google Calendar UI timezone correctly even though UTC times are provided
    params.append('ctz', 'Asia/Makassar');

    calendarUrl = `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  // ── Formatted display date ─────────────────────────────────────────────────
  const displayDate = eventData.date ? formatEventDate(eventData.date) : null;

  return (
    <div className="relative flex flex-col items-center justify-center w-full h-[100svh] overflow-hidden bg-stone-900">

      {/* ── Background image ── */}
      {bgUrl ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={bgUrl}
          alt="Background"
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 w-full h-full bg-stone-800" />
      )}

      {/* ── Cinematic overlay — same gradient language as the Couple scenes ── */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10 pointer-events-none" />

      {/* ── Content ── */}
      <div className="relative z-10 flex flex-col items-center justify-center w-full px-6 text-center text-white">

        {/* Title — mirrors the Couple section label hierarchy: serif, generous tracking */}
        <h2 className="font-serif text-3xl md:text-4xl text-white mb-4 tracking-wide">
          {eventData.title || 'Save The Date'}
        </h2>

        {/* Thin decorative rule — understated Arunika separator language */}
        <div className="w-12 h-px bg-white/40 mb-5" />

        {/* Date — secondary; uses the same sans + tracking-[0.2em] uppercase voice as labels */}
        {displayDate && (
          <p className="text-xs md:text-sm font-sans tracking-[0.2em] text-white/70 uppercase mb-10 md:mb-12">
            {displayDate}
          </p>
        )}

        {/* Countdown */}
        {targetEpochMs && (
          <div className="mb-10 md:mb-12 w-full">
            <CountdownTimer targetEpochMs={targetEpochMs} />
          </div>
        )}

        {/* Add to Calendar CTA — matches the Location section's dark pill style,
            translated to white-on-dark for the overlay context */}
        {calendarUrl && (
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/30 text-white text-xs font-sans font-medium tracking-[0.2em] uppercase transition-colors"
          >
            Add to Calendar
          </a>
        )}
      </div>
    </div>
  );
}
