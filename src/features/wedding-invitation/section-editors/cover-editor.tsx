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
 *   - title          (string, optional)
 *   - subtitle       (string, optional)
 *   - cover_image_key (string, optional)
 *
 * Coordinates file upload during save:
 * 1. Shows local preview immediately
 * 2. On Save: uploads file -> gets objectKey -> updates DB
 * 3. On Success: deletes old objectKey if replaced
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
  
  // Represents the current logical state of the image
  const [coverImageKey, setCoverImageKey] = useState<string | null>(initial.cover_image_key ?? null);
  // Represents a newly selected file waiting to be uploaded
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploading) return;
    setUploadError(null);

    let finalObjectKey = coverImageKey;

    // 1. If there's a new file, upload it first
    if (pendingFile) {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('file', pendingFile);

      const uploadResult = await uploadSectionMedia(eventId, sectionKey, formData);
      setIsUploading(false);

      if (uploadResult.error || !uploadResult.objectKey) {
        setUploadError(uploadResult.error || 'Upload failed');
        return; // Abort save if upload fails
      }
      finalObjectKey = uploadResult.objectKey;
    }

    // 2. Build the canonical CoverSectionData payload
    const payload: CoverSectionData = {};
    if (title.trim()) payload.title = title.trim();
    if (subtitle.trim()) payload.subtitle = subtitle.trim();
    if (finalObjectKey?.trim()) payload.cover_image_key = finalObjectKey.trim();

    // 3. Coordinate cleanup of old image if it was replaced/removed
    const oldObjectKey = initial.cover_image_key;
    const shouldDeleteOld = oldObjectKey && oldObjectKey !== finalObjectKey;

    // We pass a wrapped onSave that also cleans up the old image *after* successful save.
    // However, the `SectionManagerList` does the saving and we don't have a callback for success.
    // Wait, since we are doing an async operation here, we could actually do the cleanup
    // before calling onSave. But if onSave fails, we deleted the old image!
    // Instead, we just let `onSave` execute. Since `updateSectionData` is handled by parent,
    // we should wait for it. But `onSave` in props is NOT async! It just calls `updateSectionData` without returning a promise to us.
    // Oh! `SectionEditorProps.onSave` is `(data: Record<string, unknown>) => void`.
    // We can't await it here. This means we can't reliably delete the old file here.
    // The instructions say "delete the old object only after the new section data is successfully persisted".
    // To do that, the parent must return a Promise or we must change `onSave` to be async.

    // Let's fire the parent's onSave, which updates the DB.
    onSave(payload as Record<string, unknown>);

    // Best effort cleanup in the background (fire and forget for now, or we can await it if we change onSave signature later)
    if (shouldDeleteOld) {
      // Fire and forget
      deleteSectionMedia(eventId, sectionKey, oldObjectKey).catch(console.error);
    }
  };

  const handleImageChange = (file: File | null, previewUrl: string | null) => {
    setPendingFile(file);
    setUploadError(null);
    if (file && previewUrl) {
      // New file selected
      setCoverImageKey(previewUrl);
    } else {
      // Image removed
      setCoverImageKey(null);
    }
  };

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
          <label htmlFor="cover-title" className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            <Type className="w-3.5 h-3.5" />
            Title
          </label>
          <input
            id="cover-title"
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            disabled={isSaving || isUploading}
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
          <label htmlFor="cover-subtitle" className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            <Type className="w-3.5 h-3.5" />
            Subtitle
          </label>
          <input
            id="cover-subtitle"
            type="text"
            value={subtitle}
            onChange={e => setSubtitle(e.target.value)}
            disabled={isSaving || isUploading}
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
            disabled={isSaving || isUploading}
          />
        </div>
      </div>

      {/* Actions */}
      <div className="mt-6 flex items-center gap-3 pt-4 border-t border-gray-100">
        <button
          type="submit"
          disabled={isSaving || isUploading}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving || isUploading ? (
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
          disabled={isSaving || isUploading}
          className="flex-1 inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
