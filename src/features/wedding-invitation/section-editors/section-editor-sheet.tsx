'use client';

import { useEffect, useRef, useCallback } from 'react';
import { X, Pencil, Clock } from 'lucide-react';
import { getSectionEditor } from './registry';
import type { SectionEditorSaveResult } from './types';

interface SectionEditorSheetProps {
  /** The public event identifier */
  eventId: string;
  /** section_key of the section being edited */
  sectionKey: string;
  /** Display-friendly section name */
  sectionLabel: string;
  /** Current persisted data for the section */
  initialData: Record<string, unknown>;
  /** Whether a save is in progress */
  isSaving: boolean;
  /** Error from the last save attempt, if any */
  saveError: string | null;
  /**
   * Call with updated data to persist.
   * Returns a Promise resolving to the persistence result so the editor
   * can coordinate S3 cleanup after confirmed DB success/failure.
   */
  onSave: (data: Record<string, unknown>) => Promise<SectionEditorSaveResult>;
  /** Close without saving */
  onClose: () => void;
}

/**
 * SectionEditorSheet
 *
 * A slide-in panel (right-side sheet) that hosts a section-specific editor.
 * Resolves the correct editor component from the registry based on section_key.
 * Shows a "Coming Soon" state for unregistered sections.
 *
 * No external UI library — uses Tailwind CSS + CSS transitions.
 * Traps focus and closes on Escape key.
 */
export function SectionEditorSheet({
  eventId,
  sectionKey,
  sectionLabel,
  initialData,
  isSaving,
  saveError,
  onSave,
  onClose,
}: SectionEditorSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isSaving]);

  // Focus the panel when opened
  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  // Close on backdrop click
  const handleBackdropClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && !isSaving) onClose();
  }, [onClose, isSaving]);

  const Editor = getSectionEditor(sectionKey);
  const formattedLabel = sectionLabel.replace(/_/g, ' ');

  return (
    /* Full-screen backdrop */
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-end"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${formattedLabel} section`}
    >
      {/* Semi-transparent backdrop */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" />

      {/* Sheet panel */}
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative z-10 w-full max-w-md bg-white shadow-2xl flex flex-col outline-none"
        style={{ borderRadius: 'var(--radius-modal) 0 0 var(--radius-modal)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gray-900 flex items-center justify-center flex-shrink-0">
              <Pencil className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900 capitalize">
                {formattedLabel}
              </h2>
              <p className="text-xs text-gray-400">Edit section content</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close editor"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body — scrollable */}
        <div className="flex-1 overflow-y-auto px-6 py-6">

          {/* Persistent save error banner */}
          {saveError && (
            <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              <span className="font-medium">Save failed:</span> {saveError}
            </div>
          )}

          {Editor ? (
            <Editor
              eventId={eventId}
              sectionKey={sectionKey}
              initialData={initialData}
              isSaving={isSaving}
              onSave={onSave}
              onCancel={onClose}
            />
          ) : (
            /* Unregistered section — safe fallback */
            <div className="flex flex-col items-center justify-center text-center py-16 px-4">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
                <Clock className="w-6 h-6 text-gray-400" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900 mb-1 capitalize">
                {formattedLabel} Editor
              </h3>
              <p className="text-xs text-gray-500 leading-relaxed max-w-xs">
                Editing support for this section is coming in the next phase. Check back soon.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-6 inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
