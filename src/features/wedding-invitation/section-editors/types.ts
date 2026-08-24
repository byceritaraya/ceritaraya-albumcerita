import type React from 'react';

/**
 * Contract for every section editor component.
 *
 * Each editor receives the current persisted data for the section
 * and two callbacks: save and cancel.
 *
 * The editor is responsible for:
 * - Rendering its own form fields
 * - Calling onSave with the updated data payload
 * - Calling onCancel to close without saving
 *
 * The host (SectionEditorSheet) is responsible for:
 * - Calling the server action
 * - Handling loading / error states
 * - Closing on success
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
  /** Submit the updated data payload for persistence */
  onSave: (data: Record<string, unknown>) => void;
  /** Close the editor without saving */
  onCancel: () => void;
}

export type SectionEditorComponent = React.ComponentType<SectionEditorProps>;
