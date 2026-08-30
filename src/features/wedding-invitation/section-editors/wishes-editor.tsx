'use client';

import { useState } from 'react';
import { MessageSquare } from 'lucide-react';
import type { SectionEditorProps } from './types';
import type { WishesSectionData } from '../templates/types';

/**
 * Wishes Section Editor
 *
 * Edits the canonical WishesSectionData display-configuration fields:
 *   - heading   (string, optional) — section title shown to guests
 *   - subtitle  (string, optional) — tagline below the heading
 *
 * Guest wishes (ucapan tamu) are stored in the wedding_wishes table and
 * are NOT managed here. This editor only configures how the section looks.
 */
export function WishesSectionEditor({
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as WishesSectionData;

  const [heading, setHeading] = useState(initial.heading ?? '');
  const [subtitle, setSubtitle] = useState(initial.subtitle ?? '');

  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    setSaveError(null);

    const payload: WishesSectionData = {};
    if (heading.trim()) payload.heading = heading.trim();
    if (subtitle.trim()) payload.subtitle = subtitle.trim();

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

        {/* Heading */}
        <div>
          <label htmlFor="wishes-heading" className={labelClass}>
            <MessageSquare className="w-3.5 h-3.5" />
            Heading
          </label>
          <input
            id="wishes-heading"
            type="text"
            value={heading}
            onChange={(e) => setHeading(e.target.value)}
            disabled={isSaving}
            placeholder="Ucapan & Doa"
            maxLength={200}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            Section title displayed to guests. Leave blank to use the default &ldquo;Ucapan &amp; Doa&rdquo;.
          </p>
        </div>

        {/* Subtitle */}
        <div>
          <label htmlFor="wishes-subtitle" className={labelClass}>
            <MessageSquare className="w-3.5 h-3.5" />
            Subtitle
          </label>
          <textarea
            id="wishes-subtitle"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            disabled={isSaving}
            placeholder="Sampaikan ucapan dan doa terbaik kalian untuk kami."
            maxLength={300}
            rows={2}
            className={`${inputClass} resize-none`}
          />
          <p className="mt-1 text-xs text-gray-400">
            Optional tagline shown below the section heading.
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
              Saving&hellip;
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
