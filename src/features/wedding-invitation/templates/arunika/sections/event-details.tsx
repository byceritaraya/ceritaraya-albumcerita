import React from 'react';
import { EventDetailsSectionData, LocationSectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';
import { CountdownTimer } from './countdown-timer';

interface Props {
  data: Record<string, unknown>;
  locationData?: Record<string, unknown>;
}

export function ArunikaEventDetailsSection({ data, locationData }: Props) {
  const eventData = data as unknown as EventDetailsSectionData;
  const locData = (locationData || {}) as unknown as LocationSectionData;

  const bgUrl = resolveMediaUrl(eventData.background_image_key);
  
  // Calculate Target Epoch
  let targetEpochMs: number | null = null;
  if (eventData.date && eventData.time) {
    // Format YYYY-MM-DDTHH:mm:00+08:00 (Asia/Makassar)
    const dateStr = `${eventData.date}T${eventData.time}:00+08:00`;
    const time = new Date(dateStr).getTime();
    if (!isNaN(time)) {
      targetEpochMs = time;
    }
  }

  // Build Calendar URL
  let calendarUrl: string | null = null;
  if (targetEpochMs) {
    const startUtc = new Date(targetEpochMs);
    const endUtc = new Date(targetEpochMs + 2 * 60 * 60 * 1000); // Assume 2 hour duration

    const formatGoogleDate = (d: Date) => {
      return d.getUTCFullYear() +
        String(d.getUTCMonth() + 1).padStart(2, '0') +
        String(d.getUTCDate()).padStart(2, '0') + 'T' +
        String(d.getUTCHours()).padStart(2, '0') +
        String(d.getUTCMinutes()).padStart(2, '0') +
        String(d.getUTCSeconds()).padStart(2, '0') + 'Z';
    };

    const dates = `${formatGoogleDate(startUtc)}/${formatGoogleDate(endUtc)}`;
    
    // Resolve venue and address from locationData OR legacy eventData (field-by-field fallback)
    // We read unknown fields from eventData as a string-keyed record — safe, no mutation.
    const legacyEventData = eventData as unknown as Record<string, string | undefined>;
    const resolvedVenue = locData.venue || legacyEventData['venue'] || '';
    const resolvedAddress = locData.address || legacyEventData.address || '';
    
    let locationString = resolvedVenue;
    if (resolvedAddress) {
      locationString += locationString ? `, ${resolvedAddress}` : resolvedAddress;
    }

    const params = new URLSearchParams();
    params.append('action', 'TEMPLATE');
    params.append('text', eventData.title || 'Wedding Event');
    params.append('dates', dates);
    
    if (locationString) {
      params.append('location', locationString);
    }
    
    // Using ctz isn't strictly necessary when providing UTC times, but it sets the calendar UI timezone correctly
    params.append('ctz', 'Asia/Makassar');

    calendarUrl = `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  return (
    <div className="relative flex flex-col items-center justify-center w-full h-[100svh] overflow-hidden bg-stone-900">
      {/* Background */}
      {bgUrl ? (
        <img 
          src={bgUrl} 
          alt="Background" 
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 w-full h-full bg-stone-800" />
      )}
      
      {/* Overlay */}
      <div className="absolute inset-0 bg-black/40" />

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center justify-center w-full px-6 py-12 text-center text-white">
        <h2 className="text-2xl md:text-3xl font-serif mb-12 tracking-wide uppercase">
          {eventData.title || 'Save The Date'}
        </h2>

        {targetEpochMs && (
          <div className="mb-16 w-full">
            <CountdownTimer targetEpochMs={targetEpochMs} />
          </div>
        )}

        {calendarUrl && (
          <a
            href={calendarUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-8 py-3.5 bg-white/10 hover:bg-white/20 border border-white/30 text-white text-sm font-medium tracking-widest uppercase transition-colors"
          >
            Add to Calendar
          </a>
        )}
      </div>
    </div>
  );
}
