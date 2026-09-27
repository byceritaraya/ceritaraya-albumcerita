import React from 'react';
import { EventDetailsSectionData, LocationSectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';
import { CountdownTimer } from './countdown-timer';

interface Props {
  data: Record<string, unknown>;
  locationData?: Record<string, unknown>;
}

/**
 * Save the Date / Countdown section.
 *
 * Phase 2J.6 changes:
 * - Section heading is FIXED to "SAVE THE DATE" — not user-editable.
 * - Admin can set an optional `caption` field below the heading.
 * - Legacy `title` field is still read for backward compat but ignored as heading.
 */
export function ArunikaEventDetailsSection({ data, locationData }: Props) {
  const eventData = data as unknown as EventDetailsSectionData;
  const locData = (locationData || {}) as unknown as LocationSectionData;

  const bgUrl = resolveMediaUrl(eventData.background_image_key);

  // Optional custom caption below the fixed heading
  const caption = eventData.caption;

  // ── Countdown target epoch ─────────────────────────────────────────────────
  let targetEpochMs: number | null = null;
  if (eventData.date && eventData.time) {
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

    // Build location string from the new multi-event location section or legacy fields
    const legacyEventData = eventData as unknown as Record<string, string | undefined>;
    // For single venue: use first event from location section, fall back to flat fields
    const firstEvent = (locData as LocationSectionData).events?.[0];
    const resolvedVenue =
      firstEvent?.venue_name ||
      (locData as LocationSectionData).venue ||
      legacyEventData['venue'] || '';
    const resolvedAddress =
      firstEvent?.address ||
      (locData as LocationSectionData).address ||
      legacyEventData['address'] || '';
    let locationString = resolvedVenue;
    if (resolvedAddress) {
      locationString += locationString ? `, ${resolvedAddress}` : resolvedAddress;
    }

    const params = new URLSearchParams();
    params.append('action', 'TEMPLATE');
    params.append('text', 'Wedding Event');
    params.append('dates', dates);
    if (locationString) params.append('location', locationString);
    params.append('ctz', 'Asia/Makassar');

    calendarUrl = `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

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

      {/* ── Cinematic overlay ── */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/10 pointer-events-none" />

      {/* ── Content ── */}
      <div className="relative z-10 flex flex-col items-center justify-center w-full px-6 text-center text-white">

        {/* Fixed heading — not editable */}
        <h2 className="font-serif text-3xl md:text-4xl text-white mb-3 tracking-wide">
          Save The Date
        </h2>

        {/* Thin decorative rule */}
        <div className="w-12 h-px bg-white/40 mb-4" />

        {/* Optional admin caption */}
        {caption && (
          <p className="text-sm md:text-base text-white/80 font-sans mb-6 max-w-sm leading-relaxed">
            {caption}
          </p>
        )}

        {/* Countdown */}
        {targetEpochMs && (
          <div className="mb-10 md:mb-12 w-full">
            <CountdownTimer targetEpochMs={targetEpochMs} />
          </div>
        )}

        {/* Add to Calendar CTA */}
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
