'use client';

import { useState } from 'react';
import { User } from 'lucide-react';
import type { SectionEditorProps } from './types';
import type { CoupleSectionData } from '../templates/types';
import { ImageUpload } from '../components/image-upload';
import { uploadSectionMedia, deleteSectionMedia } from '../actions';

/**
 * Couple Section Editor
 *
 * Edits the canonical CoupleSectionData fields:
 *   - bride_name       (string, optional)
 *   - bride_image_key  (S3 object key, optional)
 *   - groom_name       (string, optional)
 *   - groom_image_key  (S3 object key, optional)
 *
 * Each image slot may independently:
 *   - remain unchanged (pendingFile === null, current key preserved)
 *   - be replaced     (pendingFile set, new key will be uploaded)
 *   - be removed      (pendingFile === null, display key set to null)
 *
 * Transactional save flow:
 * 1. Guard double-submit (isSaving || isUploading).
 * 2. Upload bride pending file if present → track key in newlyUploadedKeys.
 * 3. Upload groom pending file if present → track key in newlyUploadedKeys.
 *    If groom upload fails: delete already-uploaded bride key, abort.
 * 4. Build canonical CoupleSectionData payload.
 * 5. Await result = onSave(payload).
 * 6. If result.success: best-effort delete old bride/groom keys that were
 *    replaced or removed (old key sourced from initialData only).
 * 7. If result.success === false: best-effort delete all newlyUploadedKeys,
 *    preserve old files, show error, keep editor open.
 *
 * Critical invariant: old S3 keys come ONLY from initialData.bride_image_key
 * and initialData.groom_image_key (persisted DB values). Never from blob URLs,
 * preview URLs, or /api/media/download URLs.
 */
export function CoupleSectionEditor({
  eventId,
  sectionKey,
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as CoupleSectionData;

  // ── Bride state ────────────────────────────────────────────────────────────
  const [brideName, setBrideName] = useState(initial.bride_name ?? '');
  const [brideCaption, setBrideCaption] = useState(initial.bride_caption ?? '');
  const [brideFatherName, setBrideFatherName] = useState(initial.bride_father_name ?? '');
  const [brideMotherName, setBrideMotherName] = useState(initial.bride_mother_name ?? '');
  // brideImageKey: null = no image, blob: URL = local preview, string = persisted key
  const [brideImageKey, setBrideImageKey] = useState<string | null>(
    initial.bride_image_key ?? null
  );
  const [bridePendingFile, setBridePendingFile] = useState<File | null>(null);

  // ── Groom state ────────────────────────────────────────────────────────────
  const [groomName, setGroomName] = useState(initial.groom_name ?? '');
  const [groomCaption, setGroomCaption] = useState(initial.groom_caption ?? '');
  const [groomFatherName, setGroomFatherName] = useState(initial.groom_father_name ?? '');
  const [groomMotherName, setGroomMotherName] = useState(initial.groom_mother_name ?? '');
  const [groomImageKey, setGroomImageKey] = useState<string | null>(
    initial.groom_image_key ?? null
  );
  const [groomPendingFile, setGroomPendingFile] = useState<File | null>(null);

  // ── Upload/error state ─────────────────────────────────────────────────────
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  /**
   * Best-effort delete a list of S3 object keys.
   * Failures are logged but never surfaced to the user or thrown.
   */
  const bestEffortDelete = (keys: string[]) => {
    for (const key of keys) {
      deleteSectionMedia(eventId, sectionKey, key).catch((err) =>
        console.error('[CoupleSectionEditor] best-effort S3 cleanup failed:', key, err)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Guard: prevent double-submit
    if (isSaving || isUploading) return;

    setUploadError(null);

    // Track every key uploaded in this transaction for rollback on DB failure.
    const newlyUploadedKeys: string[] = [];

    // Resolved final object keys for the payload (null = remove/absent).
    let finalBrideKey: string | null;
    let finalGroomKey: string | null;

    setIsUploading(true);

    // ── Step 1: Upload bride file if pending ─────────────────────────────────
    if (bridePendingFile) {
      const formData = new FormData();
      formData.append('file', bridePendingFile);

      const uploadResult = await uploadSectionMedia(eventId, sectionKey, formData);

      if (uploadResult.error || !uploadResult.objectKey) {
        setIsUploading(false);
        // Nothing uploaded yet — no rollback needed
        setUploadError(uploadResult.error ?? 'Bride image upload failed. Please try again.');
        return;
      }

      newlyUploadedKeys.push(uploadResult.objectKey);
      finalBrideKey = uploadResult.objectKey;
    } else {
      // Keep existing persisted key, or null if removed.
      // Never propagate blob: URLs as object keys.
      finalBrideKey = brideImageKey?.startsWith('blob:') ? null : brideImageKey;
    }

    // ── Step 2: Upload groom file if pending ─────────────────────────────────
    if (groomPendingFile) {
      const formData = new FormData();
      formData.append('file', groomPendingFile);

      const uploadResult = await uploadSectionMedia(eventId, sectionKey, formData);

      if (uploadResult.error || !uploadResult.objectKey) {
        setIsUploading(false);
        // Roll back the bride upload that already succeeded
        bestEffortDelete(newlyUploadedKeys);
        setUploadError(uploadResult.error ?? 'Groom image upload failed. Please try again.');
        return;
      }

      newlyUploadedKeys.push(uploadResult.objectKey);
      finalGroomKey = uploadResult.objectKey;
    } else {
      finalGroomKey = groomImageKey?.startsWith('blob:') ? null : groomImageKey;
    }

    setIsUploading(false);

    // ── Step 3: Build canonical payload ──────────────────────────────────────
    // Only include non-empty fields. Never include blob/preview URLs.
    const payload: CoupleSectionData = {};
    const trimmedBrideName = brideName.trim();
    const trimmedGroomName = groomName.trim();

    if (trimmedBrideName) payload.bride_name = trimmedBrideName;
    if (brideCaption.trim()) payload.bride_caption = brideCaption.trim();
    if (brideFatherName.trim()) payload.bride_father_name = brideFatherName.trim();
    if (brideMotherName.trim()) payload.bride_mother_name = brideMotherName.trim();
    if (finalBrideKey && !finalBrideKey.startsWith('blob:')) {
      payload.bride_image_key = finalBrideKey;
    }
    
    if (trimmedGroomName) payload.groom_name = trimmedGroomName;
    if (groomCaption.trim()) payload.groom_caption = groomCaption.trim();
    if (groomFatherName.trim()) payload.groom_father_name = groomFatherName.trim();
    if (groomMotherName.trim()) payload.groom_mother_name = groomMotherName.trim();
    if (finalGroomKey && !finalGroomKey.startsWith('blob:')) {
      payload.groom_image_key = finalGroomKey;
    }

    // ── Step 4: Capture old persisted keys BEFORE calling onSave ─────────────
    // Source: persisted DB data only. Never blob/preview URLs.
    const oldBrideKey =
      typeof initial.bride_image_key === 'string' && initial.bride_image_key
        ? initial.bride_image_key
        : null;
    const oldGroomKey =
      typeof initial.groom_image_key === 'string' && initial.groom_image_key
        ? initial.groom_image_key
        : null;

    // ── Step 5: Await DB persistence ─────────────────────────────────────────
    const result = await onSave(payload as Record<string, unknown>);

    if (result.success) {
      // ── Step 6: DB confirmed → clean up old keys that were replaced/removed ─
      // Only delete an old key if the new payload does NOT still reference it.
      const keysToDelete: string[] = [];

      if (oldBrideKey && oldBrideKey !== payload.bride_image_key) {
        keysToDelete.push(oldBrideKey);
      }
      if (oldGroomKey && oldGroomKey !== payload.groom_image_key) {
        keysToDelete.push(oldGroomKey);
      }

      if (keysToDelete.length > 0) {
        bestEffortDelete(keysToDelete);
      }
      // Editor closes because SectionManagerList sets editorSheet to null on success.
    } else {
      // ── Step 7: DB failed → roll back all newly uploaded files ────────────
      bestEffortDelete(newlyUploadedKeys);
      setUploadError(result.error ?? 'Save failed. Please try again.');
    }
  };

  const handleBrideImageChange = (file: File | null, previewUrl: string | null) => {
    setBridePendingFile(file);
    setUploadError(null);
    setBrideImageKey(file && previewUrl ? previewUrl : null);
  };

  const handleGroomImageChange = (file: File | null, previewUrl: string | null) => {
    setGroomPendingFile(file);
    setUploadError(null);
    setGroomImageKey(file && previewUrl ? previewUrl : null);
  };

  const isDisabled = isSaving || isUploading;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      <div className="flex-1 space-y-8 overflow-y-auto">
        {uploadError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {uploadError}
          </div>
        )}

        {/* ── Bride ─────────────────────────────────────────────────────────── */}
        <section aria-label="Bride details">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-md bg-rose-100 flex items-center justify-center flex-shrink-0">
              <User className="w-3.5 h-3.5 text-rose-600" />
            </div>
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Mempelai Wanita (Bride)
            </h3>
          </div>

          <div className="space-y-4">
            {/* Bride name */}
            <div>
              <label
                htmlFor="couple-bride-name"
                className="block text-xs font-medium text-gray-600 mb-1.5"
              >
                Name
              </label>
              <input
                id="couple-bride-name"
                type="text"
                value={brideName}
                onChange={e => setBrideName(e.target.value)}
                disabled={isDisabled}
                placeholder="e.g. Sari"
                maxLength={200}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
              />
            </div>

            {/* Bride Caption */}
            <div>
              <label
                htmlFor="couple-bride-caption"
                className="block text-xs font-medium text-gray-600 mb-1.5"
              >
                Caption (Opsional)
              </label>
              <input
                id="couple-bride-caption"
                type="text"
                value={brideCaption}
                onChange={e => setBrideCaption(e.target.value)}
                disabled={isDisabled}
                placeholder="Anak pertama dari..."
                maxLength={200}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Bride Father */}
              <div>
                <label
                  htmlFor="couple-bride-father"
                  className="block text-xs font-medium text-gray-600 mb-1.5"
                >
                  Nama Ayah (Opsional)
                </label>
                <input
                  id="couple-bride-father"
                  type="text"
                  value={brideFatherName}
                  onChange={e => setBrideFatherName(e.target.value)}
                  disabled={isDisabled}
                  placeholder="e.g. Budi"
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
                />
              </div>

              {/* Bride Mother */}
              <div>
                <label
                  htmlFor="couple-bride-mother"
                  className="block text-xs font-medium text-gray-600 mb-1.5"
                >
                  Nama Ibu (Opsional)
                </label>
                <input
                  id="couple-bride-mother"
                  type="text"
                  value={brideMotherName}
                  onChange={e => setBrideMotherName(e.target.value)}
                  disabled={isDisabled}
                  placeholder="e.g. Siti"
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
                />
              </div>
            </div>

            {/* Bride image */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">
                Photo
              </label>
              <ImageUpload
                value={brideImageKey || undefined}
                onChange={handleBrideImageChange}
                disabled={isDisabled}
              />
              <p className="mt-1 text-xs text-gray-400">JPEG, PNG, or WebP up to 5 MB.</p>
            </div>
          </div>
        </section>

        {/* Divider */}
        <div className="border-t border-gray-100" />

        {/* ── Groom ─────────────────────────────────────────────────────────── */}
        <section aria-label="Groom details">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-6 h-6 rounded-md bg-blue-100 flex items-center justify-center flex-shrink-0">
              <User className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Mempelai Pria (Groom)
            </h3>
          </div>

          <div className="space-y-4">
            {/* Groom name */}
            <div>
              <label
                htmlFor="couple-groom-name"
                className="block text-xs font-medium text-gray-600 mb-1.5"
              >
                Name
              </label>
              <input
                id="couple-groom-name"
                type="text"
                value={groomName}
                onChange={e => setGroomName(e.target.value)}
                disabled={isDisabled}
                placeholder="e.g. Budi"
                maxLength={200}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
              />
            </div>

            {/* Groom Caption */}
            <div>
              <label
                htmlFor="couple-groom-caption"
                className="block text-xs font-medium text-gray-600 mb-1.5"
              >
                Caption (Opsional)
              </label>
              <input
                id="couple-groom-caption"
                type="text"
                value={groomCaption}
                onChange={e => setGroomCaption(e.target.value)}
                disabled={isDisabled}
                placeholder="Anak pertama dari..."
                maxLength={200}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Groom Father */}
              <div>
                <label
                  htmlFor="couple-groom-father"
                  className="block text-xs font-medium text-gray-600 mb-1.5"
                >
                  Nama Ayah (Opsional)
                </label>
                <input
                  id="couple-groom-father"
                  type="text"
                  value={groomFatherName}
                  onChange={e => setGroomFatherName(e.target.value)}
                  disabled={isDisabled}
                  placeholder="e.g. Budi"
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
                />
              </div>

              {/* Groom Mother */}
              <div>
                <label
                  htmlFor="couple-groom-mother"
                  className="block text-xs font-medium text-gray-600 mb-1.5"
                >
                  Nama Ibu (Opsional)
                </label>
                <input
                  id="couple-groom-mother"
                  type="text"
                  value={groomMotherName}
                  onChange={e => setGroomMotherName(e.target.value)}
                  disabled={isDisabled}
                  placeholder="e.g. Siti"
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
                />
              </div>
            </div>

            {/* Groom image */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5">
                Photo
              </label>
              <ImageUpload
                value={groomImageKey || undefined}
                onChange={handleGroomImageChange}
                disabled={isDisabled}
              />
              <p className="mt-1 text-xs text-gray-400">JPEG, PNG, or WebP up to 5 MB.</p>
            </div>
          </div>
        </section>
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
