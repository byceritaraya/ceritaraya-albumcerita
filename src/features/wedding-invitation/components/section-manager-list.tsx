'use client';

import React, { useState, useRef, useCallback } from 'react';
import { 
  DndContext, 
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Eye, EyeOff, Loader2, Pencil, Lock } from 'lucide-react';
import { toggleSectionVisibility, reorderSections, updateSectionData } from '../actions';
import { SectionEditorSheet } from '../section-editors/section-editor-sheet';
import type { SectionEditorSaveResult } from '../section-editors/types';

interface SectionRecord {
  id: string;
  section_key: string;
  enabled: boolean;
  sort_order: number;
  data: Record<string, unknown>;
}

interface SectionManagerListProps {
  eventId: string;
  initialSections: SectionRecord[];
}

/** State for the currently open editor sheet */
interface EditorSheetState {
  sectionId: string;
  sectionKey: string;
  sectionLabel: string;
  initialData: Record<string, unknown>;
}

function SortableItem({ 
  section,
  disabled,
  onToggle,
  onEdit,
}: { 
  section: SectionRecord;
  disabled: boolean;
  onToggle: (id: string, enabled: boolean) => void;
  onEdit: (section: SectionRecord) => void;
}) {
  const isOpeningGate = section.section_key === 'opening_gate';
  // Disable drag and drop functionality if it's the opening gate
  const effectiveDisabled = disabled || isOpeningGate;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: section.id, disabled: effectiveDisabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : isOpeningGate ? 5 : 1,
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`flex items-center justify-between p-4 mb-2 bg-white border rounded-xl shadow-sm transition-colors ${
        isDragging 
          ? 'border-gray-900 shadow-md ring-2 ring-gray-900/10' 
          : disabled 
            ? 'border-gray-100 opacity-60' 
            : 'border-gray-200'
      }`}
    >
      {/* Left: drag handle + section name */}
      <div className="flex items-center gap-3 min-w-0">
        <button 
          type="button"
          className={`p-1 text-gray-400 transition-colors flex-shrink-0 ${
            isOpeningGate ? 'cursor-default text-gray-300' : 
            disabled ? 'cursor-not-allowed' : 'hover:text-gray-600 cursor-grab active:cursor-grabbing'
          }`}
          {...attributes} 
          {...listeners}
          aria-label={isOpeningGate ? "Locked section" : "Drag handle"}
          disabled={effectiveDisabled}
        >
          {isOpeningGate ? <Lock className="w-4 h-4 ml-0.5" /> : <GripVertical className="w-5 h-5" />}
        </button>
        <span className="font-semibold text-gray-900 capitalize truncate flex items-center gap-2">
          {section.section_key === 'love_story' ? 'Our Story' 
            : section.section_key === 'gift' ? 'Wedding Gift'
            : section.section_key === 'event_details' ? 'Save the Date'
            : section.section_key === 'location' ? 'Event Details'
            : section.section_key.replace(/_/g, ' ')}
          {isOpeningGate && <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full">Locked First</span>}
        </span>
      </div>
      
      {/* Right: visibility toggle + edit button */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {/* Edit button */}
        <button
          type="button"
          onClick={() => onEdit(section)}
          disabled={disabled}
          aria-label={`Edit ${section.section_key} section`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit
        </button>

        {/* Visibility toggle */}
        <button
          type="button"
          onClick={() => onToggle(section.id, !section.enabled)}
          disabled={disabled || isOpeningGate}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-colors disabled:cursor-not-allowed ${
            isOpeningGate
              ? 'bg-gray-50 text-gray-400 border border-gray-100'
              : section.enabled 
                ? 'bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 disabled:opacity-60' 
                : 'bg-gray-100 text-gray-500 hover:bg-gray-200 border border-gray-200 disabled:opacity-60'
          }`}
          title={isOpeningGate ? "Opening Gate must always be visible" : undefined}
        >
          {section.enabled || isOpeningGate ? (
            <>
              <Eye className="w-4 h-4" /> Visible
            </>
          ) : (
            <>
              <EyeOff className="w-4 h-4" /> Hidden
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function SectionManagerList({ eventId, initialSections }: SectionManagerListProps) {
  const [sections, setSections] = useState(initialSections);
  const [isMutating, setIsMutating] = useState(false);

  // Editor sheet state — null = closed
  const [editorSheet, setEditorSheet] = useState<EditorSheetState | null>(null);
  const [isSavingContent, setIsSavingContent] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Always points to the current committed sections for correct rollback.
  // Using a ref avoids stale closure capture in async callbacks.
  const committedSectionsRef = useRef(initialSections);

  // Keep local state and ref in sync when server re-renders the parent
  // (e.g. after a successful revalidatePath)
  React.useEffect(() => {
    setSections(initialSections);
    committedSectionsRef.current = initialSections;
  }, [initialSections]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      }
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  /**
   * Handles section visibility toggle.
   *
   * Concurrency: guarded by isMutating lock. While any mutation is pending,
   * the toggle button is disabled at the UI level and the handler returns early.
   *
   * Rollback: rolls back to committedSectionsRef.current (not a stale closure),
   * so rollbacks are always based on the last server-confirmed state.
   */
  const handleToggle = useCallback(async (sectionId: string, newEnabled: boolean) => {
    if (isMutating) return;

    // Client-side guard
    const targetSection = sections.find(s => s.id === sectionId);
    if (targetSection?.section_key === 'opening_gate') return;

    setIsMutating(true);

    // Snapshot current committed state for safe rollback
    const snapshot = committedSectionsRef.current;

    // Optimistic UI update
    setSections(current => 
      current.map(s => s.id === sectionId ? { ...s, enabled: newEnabled } : s)
    );

    const result = await toggleSectionVisibility(eventId, sectionId, newEnabled);

    if (result.error) {
      alert(`Gagal menyimpan perubahan: ${result.error}`);
      // Rollback to last confirmed state (not stale closure)
      setSections(snapshot);
    } else {
      // Update the committed ref to reflect the new confirmed state
      committedSectionsRef.current = committedSectionsRef.current.map(
        s => s.id === sectionId ? { ...s, enabled: newEnabled } : s
      );
    }

    setIsMutating(false);
  }, [eventId, isMutating, sections]);

  /**
   * Handles drag-and-drop reordering.
   *
   * Concurrency: guarded by isMutating lock. DndContext receives disabled items
   * and onDragEnd returns early while a mutation is pending, preventing
   * interleaved reorder requests.
   *
   * Rollback: rolls back to committedSectionsRef.current — always the last
   * server-confirmed state regardless of prior optimistic updates.
   */
  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) return;
    if (isMutating) return;

    const activeSection = sections.find(s => s.id === active.id);
    const overSection = sections.find(s => s.id === over.id);

    // Client-side guard to prevent dragging Opening Gate or dropping something else before it
    if (activeSection?.section_key === 'opening_gate' || overSection?.section_key === 'opening_gate') {
      return;
    }

    const oldIndex = sections.findIndex((s) => s.id === active.id);
    const newIndex = sections.findIndex((s) => s.id === over.id);

    const newSections = arrayMove(sections, oldIndex, newIndex);

    setIsMutating(true);
    setSections(newSections);

    const orderedIds = newSections.map(s => s.id);
    const result = await reorderSections(eventId, orderedIds);

    if (result.error) {
      alert(`Gagal menyimpan urutan: ${result.error}`);
      // Rollback to last confirmed state
      setSections(committedSectionsRef.current);
    } else {
      // Update committed ref to reflect new confirmed order
      committedSectionsRef.current = newSections;
    }

    setIsMutating(false);
  }, [eventId, isMutating, sections]);

  /** Open the editor sheet for the given section */
  const handleEdit = useCallback((section: SectionRecord) => {
    if (isMutating) return;
    setSaveError(null);
    setEditorSheet({
      sectionId: section.id,
      sectionKey: section.section_key,
      sectionLabel: section.section_key,
      initialData: section.data,
    });
  }, [isMutating]);

  /** Close the editor sheet without saving */
  const handleEditorClose = useCallback(() => {
    if (isSavingContent) return;
    setEditorSheet(null);
    setSaveError(null);
  }, [isSavingContent]);

  /**
   * Persist updated section data.
   * No optimistic update — explicit save with clear loading state.
   *
   * Returns a Promise<SectionEditorSaveResult> so the editor can:
   * - On success: delete old replaced/removed S3 objects
   * - On failure: roll back (delete) any newly uploaded S3 objects
   *
   * The sheet only closes after this function confirms success and
   * updates local state. On failure the editor stays open.
   */
  const handleEditorSave = useCallback(async (
    data: Record<string, unknown>
  ): Promise<SectionEditorSaveResult> => {
    if (!editorSheet || isSavingContent) {
      return { success: false, error: 'Save already in progress or editor not open.' };
    }

    setIsSavingContent(true);
    setSaveError(null);

    const result = await updateSectionData(eventId, editorSheet.sectionId, data);

    if (result.error) {
      setSaveError(result.error);
      setIsSavingContent(false);
      // Return failure — editor will roll back newly uploaded S3 files
      return { success: false, error: result.error };
    }

    // Persistence confirmed — update local state immediately so the list
    // reflects new content even before server revalidation propagates.
    setSections(current =>
      current.map(s =>
        s.id === editorSheet.sectionId ? { ...s, data } : s
      )
    );
    committedSectionsRef.current = committedSectionsRef.current.map(s =>
      s.id === editorSheet.sectionId ? { ...s, data } : s
    );
    setIsSavingContent(false);
    setEditorSheet(null);

    // Return success — editor will now clean up old replaced/removed S3 objects
    return { success: true };
  }, [editorSheet, eventId, isSavingContent]);

  return (
    <div className="w-full relative">
      {isMutating && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/50 backdrop-blur-sm rounded-xl pointer-events-none">
          <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
        </div>
      )}
      <DndContext 
        id="section-manager-dnd"
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext 
          items={sections.map(s => s.id)}
          strategy={verticalListSortingStrategy}
        >
          {sections.map((section) => (
            <SortableItem 
              key={section.id} 
              section={section}
              disabled={isMutating}
              onToggle={handleToggle}
              onEdit={handleEdit}
            />
          ))}
        </SortableContext>
      </DndContext>

      {/* Section editor sheet — rendered outside the DnD tree */}
      {editorSheet && (
        <SectionEditorSheet
          eventId={eventId}
          sectionKey={editorSheet.sectionKey}
          sectionLabel={editorSheet.sectionLabel}
          initialData={editorSheet.initialData}
          isSaving={isSavingContent}
          saveError={saveError}
          onSave={handleEditorSave}
          onClose={handleEditorClose}
        />
      )}
    </div>
  );
}
