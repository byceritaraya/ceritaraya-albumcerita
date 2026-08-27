'use client';

import React, { useState, useEffect } from 'react';
import { GripVertical, X, Image as ImageIcon, UploadCloud } from 'lucide-react';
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
  rectSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import type { SectionEditorProps } from './types';
import type { GallerySectionData } from '../templates/types';
import { uploadSectionMedia, deleteSectionMedia } from '../actions';
import { resolveMediaUrl } from '../utils/media';

type GalleryItem =
  | { localId: string; type: 'persisted'; key: string }
  | { localId: string; type: 'pending'; file: File; previewUrl: string };

function SortableGalleryItem({
  item,
  disabled,
  onRemove,
}: {
  item: GalleryItem;
  disabled: boolean;
  onRemove: (id: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.localId, disabled });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
  };

  const displayUrl = item.type === 'pending' ? item.previewUrl : resolveMediaUrl(item.key);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative group aspect-square rounded-xl overflow-hidden bg-gray-50 border transition-all ${
        isDragging ? 'border-gray-900 shadow-md ring-2 ring-gray-900/10' : 'border-gray-200'
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={displayUrl}
        alt="Gallery item"
        className={`w-full h-full object-cover transition-opacity ${disabled ? 'opacity-50' : ''}`}
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = 'none';
        }}
      />

      {!disabled && (
        <>
          {/* Drag Handle Overlay */}
          <div
            {...attributes}
            {...listeners}
            className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors cursor-grab active:cursor-grabbing flex items-center justify-center opacity-0 group-hover:opacity-100"
          >
            <div className="bg-white/90 p-1.5 rounded-lg shadow-sm backdrop-blur-[2px]">
              <GripVertical className="w-5 h-5 text-gray-700" />
            </div>
          </div>

          {/* Remove Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(item.localId);
            }}
            className="absolute top-2 right-2 bg-white/90 hover:bg-red-50 text-gray-700 hover:text-red-600 p-1.5 rounded-full shadow-sm backdrop-blur-[2px] transition-colors z-20"
            aria-label="Remove image"
          >
            <X className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}

export function GallerySectionEditor({
  eventId,
  sectionKey,
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as GallerySectionData;
  const initialKeys = initial.image_keys || [];

  const [localItems, setLocalItems] = useState<GalleryItem[]>(
    initialKeys.map((key) => ({
      localId: `persisted-${key}`,
      type: 'persisted',
      key,
    }))
  );

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      localItems.forEach((item) => {
        if (item.type === 'pending') {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
    };
  }, [localItems]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || isSaving || isUploading) return;

    setLocalItems((items) => {
      const oldIndex = items.findIndex((item) => item.localId === active.id);
      const newIndex = items.findIndex((item) => item.localId === over.id);
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (localItems.length + files.length > 20) {
      setUploadError('A gallery can have a maximum of 20 images.');
      return;
    }

    setUploadError(null);
    const newItems: GalleryItem[] = [];
    let hasInvalidFiles = false;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        hasInvalidFiles = true;
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        hasInvalidFiles = true;
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      newItems.push({
        localId: `pending-${Date.now()}-${Math.random().toString(36).substring(7)}`,
        type: 'pending',
        file,
        previewUrl,
      });
    }

    if (hasInvalidFiles) {
      setUploadError('Some files were skipped. Only JPEG/PNG/WebP under 5MB are allowed.');
    }

    setLocalItems((prev) => [...prev, ...newItems]);
    
    // Reset input so the same files can be selected again if removed
    e.target.value = '';
  };

  const handleRemove = (localId: string) => {
    setLocalItems((prev) => {
      const item = prev.find((i) => i.localId === localId);
      if (item?.type === 'pending') {
        URL.revokeObjectURL(item.previewUrl);
      }
      return prev.filter((i) => i.localId !== localId);
    });
  };

  const bestEffortDelete = (keys: string[]) => {
    for (const key of keys) {
      deleteSectionMedia(eventId, sectionKey, key).catch((err) =>
        console.error('[GallerySectionEditor] best-effort S3 cleanup failed:', key, err)
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploading) return;

    setUploadError(null);
    setIsUploading(true);

    const newlyUploadedKeys: string[] = [];
    const finalKeys: string[] = [];

    // 1. Upload all pending files sequentially
    for (const item of localItems) {
      if (item.type === 'persisted') {
        finalKeys.push(item.key);
      } else if (item.type === 'pending') {
        const formData = new FormData();
        formData.append('file', item.file);

        const uploadResult = await uploadSectionMedia(eventId, sectionKey, formData);
        
        if (uploadResult.error || !uploadResult.objectKey) {
          // Upload failed — rollback what we managed to upload so far
          setIsUploading(false);
          bestEffortDelete(newlyUploadedKeys);
          setUploadError(uploadResult.error ?? 'Failed to upload an image. Please try again.');
          return;
        }

        newlyUploadedKeys.push(uploadResult.objectKey);
        finalKeys.push(uploadResult.objectKey);
      }
    }

    setIsUploading(false);

    // 2. Build the payload preserving exact order
    const payload: GallerySectionData = {
      image_keys: finalKeys,
    };

    // 3. Await DB persistence
    const result = await onSave(payload as Record<string, unknown>);

    if (result.success) {
      // 4a. DB saved → clean up old objects that were removed
      const removedKeys = initialKeys.filter((oldKey) => !finalKeys.includes(oldKey));
      if (removedKeys.length > 0) {
        bestEffortDelete(removedKeys);
      }
    } else {
      // 4b. DB failed → roll back all newly uploaded files
      bestEffortDelete(newlyUploadedKeys);
      setUploadError(result.error ?? 'Save failed. Please try again.');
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

        {/* Gallery Info Header */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="w-6 h-6 rounded-md bg-stone-100 flex items-center justify-center flex-shrink-0">
              <ImageIcon className="w-3.5 h-3.5 text-stone-600" />
            </div>
            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Gallery Images
            </h3>
          </div>
          <p className="text-xs text-gray-400">
            Add up to 20 photos. Drag and drop to reorder.
          </p>
        </div>

        {/* Upload Button */}
        <div>
          <input
            id="gallery-upload"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFileChange}
            className="hidden"
            disabled={isDisabled || localItems.length >= 20}
          />
          <label
            htmlFor="gallery-upload"
            className={`
              w-full flex flex-col items-center justify-center h-24 border-2 border-dashed rounded-xl transition-colors
              ${
                isDisabled || localItems.length >= 20
                  ? 'opacity-50 cursor-not-allowed border-gray-200 bg-gray-50'
                  : 'cursor-pointer border-gray-300 hover:border-gray-400 hover:bg-gray-50/50 bg-white'
              }
            `}
          >
            <UploadCloud className="w-5 h-5 text-gray-500 mb-2" />
            <span className="text-sm font-medium text-gray-900">
              {localItems.length >= 20 ? 'Maximum 20 images reached' : '+ Add photos'}
            </span>
          </label>
        </div>

        {/* Image Grid */}
        {localItems.length > 0 && (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={localItems.map((item) => item.localId)}
              strategy={rectSortingStrategy}
            >
              <div className="grid grid-cols-2 gap-3">
                {localItems.map((item) => (
                  <SortableGalleryItem
                    key={item.localId}
                    item={item}
                    disabled={isDisabled}
                    onRemove={handleRemove}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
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
