'use client';

import { useState } from 'react';
import { Heart, Plus, Trash2, GripVertical } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { SectionEditorProps } from './types';
import type { LoveStorySectionData, StoryItem } from '../templates/types';
import { ImageUpload } from '../components/image-upload';
import { uploadSectionMedia, deleteSectionMedia } from '../actions';

const generateId = () => Math.random().toString(36).substring(2, 9);

function SortableStoryItem({
  item,
  index,
  onChange,
  onRemove,
  onImageChange,
  isSaving,
}: {
  item: StoryItem;
  index: number;
  onChange: (id: string, updates: Partial<StoryItem>) => void;
  onRemove: (id: string) => void;
  onImageChange: (id: string, file: File | null, previewUrl: string | null) => void;
  isSaving: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id!,
    disabled: isSaving,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
  };

  const inputClass =
    'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors';
  const labelClass = 'block text-xs font-medium text-gray-600 mb-1';

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative flex flex-col gap-4 p-4 bg-gray-50 border rounded-xl transition-colors ${
        isDragging ? 'border-gray-900 shadow-md ring-2 ring-gray-900/10' : 'border-gray-200'
      }`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={`p-1 text-gray-400 flex-shrink-0 ${
              isSaving ? 'cursor-not-allowed' : 'hover:text-gray-600 cursor-grab active:cursor-grabbing'
            }`}
            {...attributes}
            {...listeners}
            disabled={isSaving}
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-gray-500">Momen {index + 1}</span>
        </div>
        <button
          type="button"
          onClick={() => onRemove(item.id!)}
          disabled={isSaving}
          className="p-1 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Hapus Momen"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Date Label */}
        <div>
          <label className={labelClass}>Tahun / Tanggal</label>
          <input
            type="text"
            value={item.date_label}
            onChange={(e) => onChange(item.id!, { date_label: e.target.value })}
            placeholder="e.g. 2019"
            disabled={isSaving}
            className={inputClass}
            required
          />
        </div>

        {/* Title */}
        <div>
          <label className={labelClass}>Judul Cerita</label>
          <input
            type="text"
            value={item.title}
            onChange={(e) => onChange(item.id!, { title: e.target.value })}
            placeholder="e.g. Pertemuan Pertama"
            disabled={isSaving}
            className={inputClass}
            required
          />
        </div>
      </div>

      {/* Description */}
      <div>
        <label className={labelClass}>Deskripsi Singkat (Opsional)</label>
        <textarea
          value={item.description ?? ''}
          onChange={(e) => onChange(item.id!, { description: e.target.value })}
          placeholder="Ceritakan sedikit tentang momen ini..."
          disabled={isSaving}
          className={`${inputClass} resize-none`}
          rows={2}
        />
      </div>

      {/* Image */}
      <div>
        <label className={labelClass}>Foto Momen (Opsional)</label>
        <ImageUpload
          value={item.image_key || undefined}
          onChange={(file, previewUrl) => onImageChange(item.id!, file, previewUrl)}
          disabled={isSaving}
        />
      </div>
    </div>
  );
}

export function LoveStorySectionEditor({
  eventId,
  sectionKey,
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as LoveStorySectionData;

  const [heading, setHeading] = useState(initial.heading ?? 'Our Story');
  
  // Ensure items have a client-side ID for list management
  const [items, setItems] = useState<StoryItem[]>(
    (initial.items || []).map(i => ({ ...i, id: i.id || generateId() }))
  );
  
  // Track pending file uploads: item.id -> File
  const [pendingFiles, setPendingFiles] = useState<Record<string, File>>({});

  const [isUploading, setIsUploading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setItems((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleAddItem = () => {
    setItems([...items, { id: generateId(), date_label: '', title: '' }]);
  };

  const handleRemoveItem = (id: string) => {
    setItems(items.filter(i => i.id !== id));
    
    // Clean up pending file if any
    const newPending = { ...pendingFiles };
    delete newPending[id];
    setPendingFiles(newPending);
  };

  const handleItemChange = (id: string, updates: Partial<StoryItem>) => {
    setItems(items.map(i => i.id === id ? { ...i, ...updates } : i));
  };

  const handleItemImageChange = (id: string, file: File | null, previewUrl: string | null) => {
    // Update preview key
    handleItemChange(id, { image_key: file && previewUrl ? previewUrl : undefined });
    
    // Track file for upload
    if (file) {
      setPendingFiles(prev => ({ ...prev, [id]: file }));
    } else {
      const newPending = { ...pendingFiles };
      delete newPending[id];
      setPendingFiles(newPending);
    }
  };

  const bestEffortDelete = (keys: string[]) => {
    for (const key of keys) {
      deleteSectionMedia(eventId, sectionKey, key).catch(err => 
        console.error('[LoveStoryEditor] best-effort S3 cleanup failed:', key, err)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploading) return;
    setSaveError(null);

    const newlyUploadedKeys: string[] = [];
    setIsUploading(true);

    try {
      // 1. Upload all pending files
      const finalItems = [...items];
      
      for (let i = 0; i < finalItems.length; i++) {
        const item = finalItems[i];
        const pendingFile = pendingFiles[item.id!];
        
        if (pendingFile) {
          const formData = new FormData();
          formData.append('file', pendingFile);
          const res = await uploadSectionMedia(eventId, sectionKey, formData);
          
          if (res.error || !res.objectKey) {
            throw new Error(res.error || `Failed to upload image for moment ${item.title}`);
          }
          
          newlyUploadedKeys.push(res.objectKey);
          item.image_key = res.objectKey;
        } else {
          // Prevent blob URLs from being saved
          if (item.image_key?.startsWith('blob:')) {
            item.image_key = undefined;
          }
        }
      }

      // 2. Build payload
      const payload: LoveStorySectionData = {
        heading: heading.trim(),
        items: finalItems.map(item => {
          // Strip internal id if needed, or keep it. It's safe to keep.
          return {
            id: item.id,
            date_label: item.date_label.trim(),
            title: item.title.trim(),
            description: item.description?.trim() || undefined,
            image_key: item.image_key,
          };
        }),
      };

      // 3. Find old keys that might need deletion (those in initial that are no longer in payload)
      const oldKeys = (initial.items || [])
        .map(i => i.image_key)
        .filter((k): k is string => typeof k === 'string' && !k.startsWith('blob:'));
      
      const newKeys = payload.items!.map(i => i.image_key).filter(Boolean);
      const keysToDelete = oldKeys.filter(k => !newKeys.includes(k));

      // 4. Save
      const result = await onSave(payload as Record<string, unknown>);

      if (result.success) {
        if (keysToDelete.length > 0) {
          bestEffortDelete(keysToDelete);
        }
      } else {
        bestEffortDelete(newlyUploadedKeys);
        setSaveError(result.error ?? 'Save failed.');
      }
    } catch (err: unknown) {
      bestEffortDelete(newlyUploadedKeys);
      setSaveError(err instanceof Error ? err.message : 'An error occurred.');
    } finally {
      setIsUploading(false);
    }
  };

  const isDisabled = isSaving || isUploading;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      <div className="flex-1 space-y-6 overflow-y-auto px-1">
        {saveError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {saveError}
          </div>
        )}

        {/* Heading */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            <Heart className="w-3.5 h-3.5" />
            Judul Section
          </label>
          <input
            type="text"
            value={heading}
            onChange={(e) => setHeading(e.target.value)}
            disabled={isDisabled}
            placeholder="Our Story"
            maxLength={100}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors"
          />
        </div>

        {/* Timeline Items */}
        <div>
          <label className="flex items-center justify-between text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            <span>Timeline Perjalanan</span>
            <span className="text-[10px] bg-gray-100 px-2 py-0.5 rounded-full">{items.length} Momen</span>
          </label>

          {items.length === 0 ? (
            <div className="text-center py-8 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
              <p className="text-sm text-gray-500 mb-4">Belum ada momen cerita ditambahkan.</p>
              <button
                type="button"
                onClick={handleAddItem}
                disabled={isDisabled}
                className="inline-flex items-center gap-2 rounded-lg bg-white border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Momen
              </button>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={items.map((i) => i.id!)} strategy={verticalListSortingStrategy}>
                <div className="space-y-4">
                  {items.map((item, index) => (
                    <SortableStoryItem
                      key={item.id}
                      item={item}
                      index={index}
                      onChange={handleItemChange}
                      onRemove={handleRemoveItem}
                      onImageChange={handleItemImageChange}
                      isSaving={isDisabled}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {items.length > 0 && (
            <button
              type="button"
              onClick={handleAddItem}
              disabled={isDisabled}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Tambah Momen Lain
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3 pt-4 border-t border-gray-100">
        <button
          type="submit"
          disabled={isDisabled}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50"
        >
          {isDisabled ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              {isUploading ? 'Uploading...' : 'Saving...'}
            </>
          ) : (
            'Save'
          )}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isDisabled}
          className="flex-1 inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
