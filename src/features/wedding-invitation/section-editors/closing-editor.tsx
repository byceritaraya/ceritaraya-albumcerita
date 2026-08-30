'use client';

import { useState } from 'react';
import { Type, AlignLeft } from 'lucide-react';
import type { SectionEditorProps } from './types';
import type { ClosingSectionData } from '../templates/types';
import { ImageUpload } from '../components/image-upload';
import { uploadSectionMedia, deleteSectionMedia } from '../actions';

/**
 * Closing Section Editor
 *
 * Edits the canonical ClosingSectionData fields:
 *   - title                (string, optional)
 *   - message              (string, optional)
 *   - background_image_key (S3 object key, optional)
 */
export function ClosingSectionEditor({
  eventId,
  sectionKey,
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as ClosingSectionData;

  const [title, setTitle] = useState(initial.title ?? '');
  const [message, setMessage] = useState(initial.message ?? '');

  // bgImageKey holds the *display* value
  const [bgImageKey, setBgImageKey] = useState<string | null>(
    initial.background_image_key ?? null
  );
  
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const bestEffortDelete = (keys: string[]) => {
    for (const key of keys) {
      deleteSectionMedia(eventId, sectionKey, key).catch((err) =>
        console.error('[ClosingSectionEditor] best-effort S3 cleanup failed:', key, err)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploading) return;

    setUploadError(null);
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
        setUploadError(uploadResult.error ?? 'Upload failed. Please try again.');
        return;
      }

      newlyUploadedKeys.push(uploadResult.objectKey);
      finalObjectKey = uploadResult.objectKey;
    } else {
      finalObjectKey = bgImageKey?.startsWith('blob:') ? null : bgImageKey;
    }

    const payload: ClosingSectionData = {};
    if (title.trim()) payload.title = title.trim();
    if (message.trim()) payload.message = message.trim();
    if (finalObjectKey && !finalObjectKey.startsWith('blob:')) {
      payload.background_image_key = finalObjectKey;
    }

    // Capture old persisted key
    const oldPersistedKey =
      typeof initial.background_image_key === 'string' && initial.background_image_key
        ? initial.background_image_key
        : null;

    const result = await onSave(payload as Record<string, unknown>);

    if (result.success) {
      if (oldPersistedKey && oldPersistedKey !== payload.background_image_key) {
        deleteSectionMedia(eventId, sectionKey, oldPersistedKey).catch((err) =>
          console.error('[ClosingSectionEditor] post-save old-file cleanup failed:', oldPersistedKey, err)
        );
      }
    } else {
      bestEffortDelete(newlyUploadedKeys);
      setUploadError(result.error ?? 'Save failed. Please try again.');
    }
  };

  const handleImageChange = (file: File | null, previewUrl: string | null) => {
    setPendingFile(file);
    setUploadError(null);
    if (file && previewUrl) {
      setBgImageKey(previewUrl);
    } else {
      setBgImageKey(null);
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
            htmlFor="closing-title"
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2"
          >
            <Type className="w-3.5 h-3.5" />
            Title
          </label>
          <input
            id="closing-title"
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            disabled={isDisabled}
            placeholder="Terima Kasih"
            maxLength={200}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
          />
          <p className="mt-1 text-xs text-gray-400">
            Main closing heading. Defaults to &quot;Terima Kasih&quot;.
          </p>
        </div>

        {/* Message */}
        <div>
          <label
            htmlFor="closing-message"
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2"
          >
            <AlignLeft className="w-3.5 h-3.5" />
            Message
          </label>
          <textarea
            id="closing-message"
            rows={4}
            value={message}
            onChange={e => setMessage(e.target.value)}
            disabled={isDisabled}
            placeholder="Merupakan suatu kehormatan..."
            maxLength={1000}
            className="w-full resize-none rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
          />
          <p className="mt-1 text-xs text-gray-400">
            Closing message to the guests.
          </p>
        </div>

        {/* Background Image Upload */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            Background Image
          </label>
          <ImageUpload
            value={bgImageKey || undefined}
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
