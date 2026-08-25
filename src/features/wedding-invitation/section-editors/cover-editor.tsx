'use client';

import { useState } from 'react';
import { Type } from 'lucide-react';
import type { SectionEditorProps } from './types';
import type { CoverSectionData } from '../templates/types';
import { ImageUpload } from '../components/image-upload';
import { uploadSectionMedia, deleteSectionMedia } from '../actions';

/**
 * Cover Section Editor
 *
 * Edits the canonical CoverSectionData fields:
 *   - title           (string, optional)
 *   - subtitle        (string, optional)
 *   - cover_image_key (S3 object key, optional)
 *
 * Transactional save flow:
 * 1. Guard against double-submit (isSaving || isUploading).
 * 2. Upload pending new file → track its key in newlyUploadedKeys.
 * 3. If upload fails: best-effort delete newlyUploadedKeys, show error, abort.
 * 4. Build canonical CoverSectionData payload.
 * 5. Await onSave(payload) → get SectionEditorSaveResult.
 * 6. If result.success: best-effort delete old replaced/removed object key.
 * 7. If result.success === false: best-effort delete newlyUploadedKeys,
 *    show result.error, keep editor open.
 *
 * Old object keys come ONLY from initialData.cover_image_key (the persisted
 * DB value). Never from blob URLs, preview URLs, or /api/media/download URLs.
 */
export function CoverSectionEditor({
  eventId,
  sectionKey,
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as CoverSectionData;

  const [title, setTitle] = useState(initial.title ?? '');
  const [subtitle, setSubtitle] = useState(initial.subtitle ?? '');

  // coverImageKey holds the *display* value:
  //   - null            → no image
  //   - blob: URL       → user picked a new file (local preview)
  //   - object key str  → existing persisted key
  const [coverImageKey, setCoverImageKey] = useState<string | null>(
    initial.cover_image_key ?? null
  );
  // pendingFile is the File object waiting to be uploaded on Save.
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  /**
   * Best-effort delete a list of S3 object keys.
   * Failures are logged but never surfaced to the user or thrown.
   */
  const bestEffortDelete = (keys: string[]) => {
    for (const key of keys) {
      deleteSectionMedia(eventId, sectionKey, key).catch((err) =>
        console.error('[CoverSectionEditor] best-effort S3 cleanup failed:', key, err)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Guard: prevent double-submit
    if (isSaving || isUploading) return;

    setUploadError(null);

    // Track every newly uploaded key so we can roll them back on DB failure.
    const newlyUploadedKeys: string[] = [];

    // ── Step 1: Upload pending file if present ──────────────────────────────
    let finalObjectKey: string | null;

    if (pendingFile) {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('file', pendingFile);

      const uploadResult = await uploadSectionMedia(eventId, sectionKey, formData);
      setIsUploading(false);

      if (uploadResult.error || !uploadResult.objectKey) {
        // Upload failed — clean up anything we managed to upload (none here yet)
        // and abort without calling onSave.
        bestEffortDelete(newlyUploadedKeys);
        setUploadError(uploadResult.error ?? 'Upload failed. Please try again.');
        return;
      }

      newlyUploadedKeys.push(uploadResult.objectKey);
      finalObjectKey = uploadResult.objectKey;
    } else {
      // No new file — use current logical state.
      // If coverImageKey is a blob: URL, the user had a pending file that was
      // cleared somehow; treat as no image. Object keys are never blob: URLs.
      finalObjectKey = coverImageKey?.startsWith('blob:') ? null : coverImageKey;
    }

    // ── Step 2: Build canonical payload ─────────────────────────────────────
    // Never put blob URLs, preview URLs, or /api/ URLs into the payload.
    const payload: CoverSectionData = {};
    if (title.trim()) payload.title = title.trim();
    if (subtitle.trim()) payload.subtitle = subtitle.trim();
    if (finalObjectKey && !finalObjectKey.startsWith('blob:')) {
      payload.cover_image_key = finalObjectKey;
    }

    // ── Step 3: Capture old persisted key BEFORE calling onSave ─────────────
    // Source: persisted DB data only. Never a blob/preview URL.
    const oldPersistedKey =
      typeof initial.cover_image_key === 'string' && initial.cover_image_key
        ? initial.cover_image_key
        : null;

    // ── Step 4: Await DB persistence ─────────────────────────────────────────
    const result = await onSave(payload as Record<string, unknown>);

    if (result.success) {
      // ── Step 5a: DB saved → clean up old object if it was replaced/removed ─
      // Only delete if the old key is no longer referenced by the new payload.
      if (oldPersistedKey && oldPersistedKey !== payload.cover_image_key) {
        deleteSectionMedia(eventId, sectionKey, oldPersistedKey).catch((err) =>
          console.error('[CoverSectionEditor] post-save old-file cleanup failed:', oldPersistedKey, err)
        );
      }
      // Editor closes because SectionManagerList sets editorSheet to null on success.
    } else {
      // ── Step 5b: DB failed → roll back newly uploaded files ─────────────────
      bestEffortDelete(newlyUploadedKeys);
      setUploadError(result.error ?? 'Save failed. Please try again.');
    }
  };

  const handleImageChange = (file: File | null, previewUrl: string | null) => {
    setPendingFile(file);
    setUploadError(null);
    if (file && previewUrl) {
      // New file selected — show local blob preview
      setCoverImageKey(previewUrl);
    } else {
      // Image removed
      setCoverImageKey(null);
    }
  };

  const isDisabled = isSaving || isUploading;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      <div className="flex-1 space-y-6 overflow-y-auto">
        {uploadError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {uploadError}
          </div>
        )}

        {/* Title */}
        <div>
          <label
            htmlFor="cover-title"
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2"
          >
            <Type className="w-3.5 h-3.5" />
            Title
          </label>
          <input
            id="cover-title"
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            disabled={isDisabled}
            placeholder="e.g. Budi & Sari"
            maxLength={200}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
          />
          <p className="mt-1 text-xs text-gray-400">
            Couple names displayed as the main heading.
          </p>
        </div>

        {/* Subtitle */}
        <div>
          <label
            htmlFor="cover-subtitle"
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2"
          >
            <Type className="w-3.5 h-3.5" />
            Subtitle
          </label>
          <input
            id="cover-subtitle"
            type="text"
            value={subtitle}
            onChange={e => setSubtitle(e.target.value)}
            disabled={isDisabled}
            placeholder="e.g. The Wedding Of"
            maxLength={200}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
          />
          <p className="mt-1 text-xs text-gray-400">
            Tagline displayed above the couple names.
          </p>
        </div>

        {/* Cover Image Upload */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            Background Image
          </label>
          <ImageUpload
            value={coverImageKey || undefined}
            onChange={handleImageChange}
            disabled={isDisabled}
          />
          <p className="mt-1 text-xs text-gray-400">
            JPEG, PNG, or WebP up to 5 MB.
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
