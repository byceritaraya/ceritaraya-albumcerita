'use client';

import { useState } from 'react';
import { Calendar, Link, MapPin, Type } from 'lucide-react';
import type { SectionEditorProps } from './types';
import type { EventDetailsSectionData } from '../templates/types';

/**
 * Event Details Section Editor
 *
 * Edits the canonical EventDetailsSectionData fields:
 *   - title          (string, optional) — ceremony/event name
 *   - date           (string, optional) — stored as YYYY-MM-DD from <input type="date">
 *                    The renderer formats this into Indonesian long date for display.
 *   - venue          (string, optional) — venue/location name
 *   - address        (string, optional) — venue address
 *   - google_maps_url (string, optional) — full Google Maps URL for directions CTA
 *
 * No media uploads. The save flow is synchronous (no file upload step):
 * 1. Guard against double-submit (isSaving).
 * 2. Build canonical EventDetailsSectionData payload (omit empty fields).
 * 3. Await onSave(payload) → SectionEditorSaveResult.
 * 4. On failure: surface result.error, keep editor open.
 * 5. On success: editor closes via SectionManagerList.
 *
 * Date contract:
 *   <input type="date"> produces "YYYY-MM-DD" (ISO 8601 date only, no timezone).
 *   Stored verbatim. The Arunika renderer formats it as Indonesian long date
 *   ("Sabtu, 27 September 2026") using Intl.DateTimeFormat('id-ID').
 *   No timezone conversion occurs in the editor.
 */
export function EventDetailsSectionEditor({
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as EventDetailsSectionData;

  const [title, setTitle] = useState(initial.title ?? '');
  const [date, setDate] = useState(initial.date ?? '');
  const [venue, setVenue] = useState(initial.venue ?? '');
  const [address, setAddress] = useState(initial.address ?? '');
  const [googleMapsUrl, setGoogleMapsUrl] = useState(initial.google_maps_url ?? '');

  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setSaveError(null);

    // Build canonical payload — omit empty optional fields
    const payload: EventDetailsSectionData = {};
    if (title.trim()) payload.title = title.trim();
    if (date.trim()) payload.date = date.trim();
    if (venue.trim()) payload.venue = venue.trim();
    if (address.trim()) payload.address = address.trim();
    if (googleMapsUrl.trim()) payload.google_maps_url = googleMapsUrl.trim();

    const result = await onSave(payload as Record<string, unknown>);

    if (!result.success) {
      setSaveError(result.error ?? 'Save failed. Please try again.');
    }
    // On success: SectionManagerList closes the editor automatically.
  };

  const inputClass =
    'w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors';
  const labelClass =
    'flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2';

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      <div className="flex-1 space-y-6 overflow-y-auto">
        {saveError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {saveError}
          </div>
        )}

        {/* Title */}
        <div>
          <label htmlFor="event-details-title" className={labelClass}>
            <Type className="w-3.5 h-3.5" />
            Event Title
          </label>
          <input
            id="event-details-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={isSaving}
            placeholder="e.g. Resepsi Pernikahan"
            maxLength={200}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            The ceremony or reception name shown as the section heading.
          </p>
        </div>

        {/* Date */}
        <div>
          <label htmlFor="event-details-date" className={labelClass}>
            <Calendar className="w-3.5 h-3.5" />
            Date
          </label>
          <input
            id="event-details-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            disabled={isSaving}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            Will be displayed as &quot;Sabtu, 27 September 2026&quot; on the invitation.
          </p>
        </div>

        {/* Venue */}
        <div>
          <label htmlFor="event-details-venue" className={labelClass}>
            <MapPin className="w-3.5 h-3.5" />
            Venue
          </label>
          <input
            id="event-details-venue"
            type="text"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            disabled={isSaving}
            placeholder="e.g. Gedung Serbaguna Nusantara"
            maxLength={300}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            Venue or location name displayed prominently.
          </p>
        </div>

        {/* Address */}
        <div>
          <label htmlFor="event-details-address" className={labelClass}>
            <MapPin className="w-3.5 h-3.5" />
            Address
          </label>
          <textarea
            id="event-details-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            disabled={isSaving}
            placeholder="e.g. Jl. Sudirman No. 123, Jakarta Selatan"
            maxLength={500}
            rows={3}
            className={`${inputClass} resize-none`}
          />
          <p className="mt-1 text-xs text-gray-400">
            Full venue address shown in smaller text beneath the venue name.
          </p>
        </div>

        {/* Google Maps URL */}
        <div>
          <label htmlFor="event-details-maps-url" className={labelClass}>
            <Link className="w-3.5 h-3.5" />
            Link Google Maps
          </label>
          <input
            id="event-details-maps-url"
            type="url"
            value={googleMapsUrl}
            onChange={(e) => setGoogleMapsUrl(e.target.value)}
            disabled={isSaving}
            placeholder="https://maps.app.goo.gl/..."
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            Paste link lokasi dari Google Maps agar tamu dapat membuka rute langsung.
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-6 flex items-center gap-3 pt-4 border-t border-gray-100">
        <button
          type="submit"
          disabled={isSaving}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Saving…
            </>
          ) : (
            'Save'
          )}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="flex-1 inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
