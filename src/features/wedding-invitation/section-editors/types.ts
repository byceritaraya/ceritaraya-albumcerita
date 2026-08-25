import type React from 'react';

/**
 * The result returned by onSave after the DB persistence attempt completes.
 *
 * Editors use this to decide whether to:
 * - On success: clean up replaced/removed old S3 files
 * - On failure: roll back (delete) any newly uploaded S3 files and keep the
 *               editor open so the user can retry
 */
export interface SectionEditorSaveResult {
  success: boolean;
  error?: string;
}

/**
 * Contract for every section editor component.
 *
 * Each editor receives the current persisted data for the section
 * and two callbacks: save and cancel.
 *
 * The editor is responsible for:
 * - Rendering its own form fields
 * - Uploading any new media files before calling onSave
 * - Calling onSave with the updated data payload and awaiting its result
 * - On onSave success: best-effort cleanup of old S3 objects
 * - On onSave failure: rollback (delete) any newly uploaded S3 objects,
 *   keep the editor open, and surface the error to the user
 * - Calling onCancel to close without saving
 *
 * The host (SectionEditorSheet / SectionManagerList) is responsible for:
 * - Calling the server action (updateSectionData)
 * - Returning a Promise<SectionEditorSaveResult> so the editor can coordinate
 *   S3 cleanup with confirmed DB persistence
 * - Closing the sheet on success
 */
export interface SectionEditorProps {
  /** The public event identifier used for API resolution */
  eventId: string;
  /** The section key (e.g. 'cover') */
  sectionKey: string;
  /** Current persisted data for this section (from wedding_invitation_sections.data) */
  initialData: Record<string, unknown>;
  /** Whether a save operation is currently in flight */
  isSaving: boolean;
  /**
   * Submit the updated data payload for persistence.
   * Returns a Promise that resolves once the DB update completes.
   * The editor must await this before performing any S3 cleanup.
   */
  onSave: (data: Record<string, unknown>) => Promise<SectionEditorSaveResult>;
  /** Close the editor without saving */
  onCancel: () => void;
}

export type SectionEditorComponent = React.ComponentType<SectionEditorProps>;
