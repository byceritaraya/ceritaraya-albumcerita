'use client';

import { useState } from 'react';
import { Calendar, Type, Clock } from 'lucide-react';
import type { SectionEditorProps } from './types';
import type { EventDetailsSectionData } from '../templates/types';
import { ImageUpload } from '../components/image-upload';
import { uploadSectionMedia, deleteSectionMedia } from '../actions';

/**
 * Event Details Section Editor (Countdown)
 *
 * Edits the canonical EventDetailsSectionData fields:
 * Edits the canonical EventDetailsSectionData fields:
 *   - caption              (string, optional)
 *   - date                 (string, optional) — YYYY-MM-DD
 *   - time                 (string, optional) — HH:mm
 *   - timezone             (string, default Asia/Makassar)
 *   - background_image_key (S3 object key, optional)
 *
 * Transactional save flow:
 * 1. Guard against double-submit (isSaving || isUploading).
 * 2. Upload pending new file → track its key in newlyUploadedKeys.
 * 3. If upload fails: best-effort delete newlyUploadedKeys, show error, abort.
 * 4. Build canonical EventDetailsSectionData payload.
 * 5. Await onSave(payload) → get SectionEditorSaveResult.
 * 6. If result.success: best-effort delete old replaced/removed object key.
 * 7. If result.success === false: best-effort delete newlyUploadedKeys,
 *    show result.error, keep editor open.
 */
export function EventDetailsSectionEditor({
  eventId,
  sectionKey,
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as EventDetailsSectionData;

  const [caption, setCaption] = useState(initial.caption ?? '');
  const [date, setDate] = useState(initial.date ?? '');
  const [time, setTime] = useState(initial.time ?? '');
  
  // Background Image
  const [coverImageKey, setCoverImageKey] = useState<string | null>(
    initial.background_image_key ?? null
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const bestEffortDelete = (keys: string[]) => {
    for (const key of keys) {
      deleteSectionMedia(eventId, sectionKey, key).catch((err) =>
        console.error('[EventDetailsSectionEditor] best-effort S3 cleanup failed:', key, err)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploading) return;

    setSaveError(null);

    const newlyUploadedKeys: string[] = [];
    let finalObjectKey: string | null;

    if (pendingFile) {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('file', pendingFile);

      const uploadResult = await uploadSectionMedia(eventId, sectionKey, formData);
      setIsUploading(false);

      if (uploadResult.error || !uploadResult.objectKey) {
        bestEffortDelete(newlyUploadedKeys);
        setSaveError(uploadResult.error ?? 'Upload failed. Please try again.');
        return;
      }

      newlyUploadedKeys.push(uploadResult.objectKey);
      finalObjectKey = uploadResult.objectKey;
    } else {
      finalObjectKey = coverImageKey?.startsWith('blob:') ? null : coverImageKey;
    }

    const payload: EventDetailsSectionData = {
      timezone: 'Asia/Makassar', // Default timezone for this phase
    };

    if (caption.trim()) payload.caption = caption.trim();
    if (date.trim()) payload.date = date.trim();
    if (time.trim()) payload.time = time.trim();
    if (finalObjectKey && !finalObjectKey.startsWith('blob:')) {
      payload.background_image_key = finalObjectKey;
    }

    const oldPersistedKey =
      typeof initial.background_image_key === 'string' && initial.background_image_key
        ? initial.background_image_key
        : null;

    const result = await onSave(payload as Record<string, unknown>);

    if (result.success) {
      if (oldPersistedKey && oldPersistedKey !== payload.background_image_key) {
        deleteSectionMedia(eventId, sectionKey, oldPersistedKey).catch((err) =>
          console.error('[EventDetailsSectionEditor] post-save old-file cleanup failed:', oldPersistedKey, err)
        );
      }
    } else {
      bestEffortDelete(newlyUploadedKeys);
      setSaveError(result.error ?? 'Save failed. Please try again.');
    }
  };

  const handleImageChange = (file: File | null, previewUrl: string | null) => {
    setPendingFile(file);
    setSaveError(null);
    if (file && previewUrl) {
      setCoverImageKey(previewUrl);
    } else {
      setCoverImageKey(null);
    }
  };

  const isDisabled = isSaving || isUploading;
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

        {/* Background Image Upload */}
        <div>
          <label className={labelClass}>
            Background Image
          </label>
          <ImageUpload
            value={coverImageKey || undefined}
            onChange={handleImageChange}
            disabled={isDisabled}
          />
          <p className="mt-1 text-xs text-gray-400">
            JPEG, PNG, or WebP up to 5 MB. Will be displayed as a full-screen background behind the countdown.
          </p>
        </div>

        {/* Caption */}
        <div>
          <label htmlFor="event-details-caption" className={labelClass}>
            <Type className="w-3.5 h-3.5" />
            Caption (Opsional)
          </label>
          <input
            id="event-details-caption"
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            disabled={isDisabled}
            placeholder="e.g. Catat tanggal pernikahan kami"
            maxLength={200}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            Teks tambahan yang ditampilkan di bawah tulisan &quot;SAVE THE DATE&quot;.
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
            disabled={isDisabled}
            className={inputClass}
          />
        </div>

        {/* Time */}
        <div>
          <label htmlFor="event-details-time" className={labelClass}>
            <Clock className="w-3.5 h-3.5" />
            Time
          </label>
          <input
            id="event-details-time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            disabled={isDisabled}
            className={inputClass}
          />
          <p className="mt-1 text-xs text-gray-400">
            The exact time the countdown will tick down to. Timezone is locked to Asia/Makassar for this event.
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-6 flex items-center gap-3 pt-4 border-t border-gray-100">
        <button
          type="submit"
          disabled={isDisabled}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isDisabled ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              {isUploading ? 'Uploading…' : 'Saving…'}
            </>
          ) : (
            'Save'
          )}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isDisabled}
          className="flex-1 inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
