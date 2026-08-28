'use client';

import { useState } from 'react';
import { Link, MapPin } from 'lucide-react';
import type { SectionEditorProps } from './types';
import type { LocationSectionData } from '../templates/types';

export function LocationSectionEditor({
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as LocationSectionData;

  const [venue, setVenue] = useState(initial.venue ?? '');
  const [address, setAddress] = useState(initial.address ?? '');
  const [googleMapsUrl, setGoogleMapsUrl] = useState(initial.google_maps_url ?? '');

  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setSaveError(null);

    const payload: LocationSectionData = {};
    if (venue.trim()) payload.venue = venue.trim();
    if (address.trim()) payload.address = address.trim();
    if (googleMapsUrl.trim()) payload.google_maps_url = googleMapsUrl.trim();

    const result = await onSave(payload as Record<string, unknown>);

    if (!result.success) {
      setSaveError(result.error ?? 'Save failed. Please try again.');
    }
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

        {/* Venue */}
        <div>
          <label htmlFor="location-venue" className={labelClass}>
            <MapPin className="w-3.5 h-3.5" />
            Venue
          </label>
          <input
            id="location-venue"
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
          <label htmlFor="location-address" className={labelClass}>
            <MapPin className="w-3.5 h-3.5" />
            Address
          </label>
          <textarea
            id="location-address"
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
          <label htmlFor="location-maps-url" className={labelClass}>
            <Link className="w-3.5 h-3.5" />
            Link Google Maps
          </label>
          <input
            id="location-maps-url"
            type="url"
            value={googleMapsUrl}
            onChange={(e) => setGoogleMapsUrl(e.target.value)}
            disabled={isSaving}
            placeholder="https://maps.app.goo.gl/..."
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            Paste full Google Maps place or directions URL here (https://).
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
