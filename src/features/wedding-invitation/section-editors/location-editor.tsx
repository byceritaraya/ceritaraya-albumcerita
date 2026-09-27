'use client';

import { useState } from 'react';
import { MapPin, Plus, Trash2, GripVertical, Calendar, Clock, Type } from 'lucide-react';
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
import type { LocationSectionData, EventScheduleItem } from '../templates/types';

const generateId = () => Math.random().toString(36).substring(2, 9);

function SortableEventItem({
  item,
  index,
  onChange,
  onRemove,
  disabled,
}: {
  item: EventScheduleItem;
  index: number;
  onChange: (id: string, updates: Partial<EventScheduleItem>) => void;
  onRemove: (id: string) => void;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id!,
    disabled,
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
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={`p-1 text-gray-400 flex-shrink-0 ${
              disabled ? 'cursor-not-allowed' : 'hover:text-gray-600 cursor-grab active:cursor-grabbing'
            }`}
            {...attributes}
            {...listeners}
            disabled={disabled}
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <span className="text-xs font-semibold text-gray-500">Acara {index + 1}</span>
        </div>
        <button
          type="button"
          onClick={() => onRemove(item.id!)}
          disabled={disabled}
          className="p-1 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Hapus Acara"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div>
        <label className={labelClass}>Nama Acara</label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Type className="h-3.5 w-3.5 text-gray-400" />
          </div>
          <input
            type="text"
            value={item.event_name}
            onChange={(e) => onChange(item.id!, { event_name: e.target.value })}
            placeholder="e.g. Akad Nikah, Resepsi"
            disabled={disabled}
            className={`${inputClass} pl-9`}
            required
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>Tanggal</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Calendar className="h-3.5 w-3.5 text-gray-400" />
            </div>
            <input
              type="date"
              value={item.date || ''}
              onChange={(e) => onChange(item.id!, { date: e.target.value })}
              disabled={disabled}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Mulai</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Clock className="h-3.5 w-3.5 text-gray-400" />
            </div>
            <input
              type="time"
              value={item.start_time || ''}
              onChange={(e) => onChange(item.id!, { start_time: e.target.value })}
              disabled={disabled}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>Selesai (Opsional)</label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Clock className="h-3.5 w-3.5 text-gray-400" />
            </div>
            <input
              type="time"
              value={item.end_time || ''}
              onChange={(e) => onChange(item.id!, { end_time: e.target.value })}
              disabled={disabled}
              className={`${inputClass} pl-9`}
            />
          </div>
        </div>
      </div>

      <div>
        <label className={labelClass}>Nama Tempat (Venue)</label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <MapPin className="h-3.5 w-3.5 text-gray-400" />
          </div>
          <input
            type="text"
            value={item.venue_name || ''}
            onChange={(e) => onChange(item.id!, { venue_name: e.target.value })}
            placeholder="e.g. Gedung Serbaguna"
            disabled={disabled}
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Alamat Lengkap</label>
        <textarea
          value={item.address || ''}
          onChange={(e) => onChange(item.id!, { address: e.target.value })}
          placeholder="e.g. Jl. Sudirman No. 123"
          disabled={disabled}
          className={`${inputClass} resize-none`}
          rows={2}
        />
      </div>

      <div>
        <label className={labelClass}>Link Google Maps (Opsional)</label>
        <input
          type="url"
          value={item.google_maps_url || ''}
          onChange={(e) => onChange(item.id!, { google_maps_url: e.target.value })}
          placeholder="https://maps.app.goo.gl/..."
          disabled={disabled}
          className={inputClass}
        />
      </div>
    </div>
  );
}

export function LocationSectionEditor({
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as LocationSectionData;

  // Initialize from events array if exists, otherwise fallback to legacy flat fields
  const [events, setEvents] = useState<EventScheduleItem[]>(() => {
    if (initial.events && initial.events.length > 0) {
      return initial.events.map(e => ({ ...e, id: e.id || generateId() }));
    }
    // Backward compat with old Location section data
    if (initial.venue || initial.address || initial.google_maps_url) {
      return [{
        id: generateId(),
        event_name: 'Resepsi Pernikahan',
        venue_name: initial.venue,
        address: initial.address,
        google_maps_url: initial.google_maps_url,
      }];
    }
    return [];
  });
  
  const [saveError, setSaveError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setEvents((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleAddEvent = () => {
    setEvents([...events, { id: generateId(), event_name: '' }]);
  };

  const handleRemoveEvent = (id: string) => {
    setEvents(events.filter(e => e.id !== id));
  };

  const handleEventChange = (id: string, updates: Partial<EventScheduleItem>) => {
    setEvents(events.map(e => e.id === id ? { ...e, ...updates } : e));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setSaveError(null);

    const payload: LocationSectionData = {
      events: events.map(e => ({
        id: e.id,
        event_name: e.event_name.trim(),
        date: e.date || undefined,
        start_time: e.start_time || undefined,
        end_time: e.end_time || undefined,
        venue_name: e.venue_name?.trim() || undefined,
        address: e.address?.trim() || undefined,
        google_maps_url: e.google_maps_url?.trim() || undefined,
      })),
    };

    const result = await onSave(payload as Record<string, unknown>);

    if (!result.success) {
      setSaveError(result.error ?? 'Save failed. Please try again.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      <div className="flex-1 space-y-6 overflow-y-auto px-1">
        {saveError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
            {saveError}
          </div>
        )}

        <div>
          <label className="flex items-center justify-between text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            <span>Daftar Acara & Lokasi</span>
            <span className="text-[10px] bg-gray-100 px-2 py-0.5 rounded-full">{events.length} Acara</span>
          </label>

          {events.length === 0 ? (
            <div className="text-center py-8 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
              <p className="text-sm text-gray-500 mb-4">Belum ada acara ditambahkan.</p>
              <button
                type="button"
                onClick={handleAddEvent}
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-white border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Acara
              </button>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={events.map((e) => e.id!)} strategy={verticalListSortingStrategy}>
                <div className="space-y-4">
                  {events.map((item, index) => (
                    <SortableEventItem
                      key={item.id}
                      item={item}
                      index={index}
                      onChange={handleEventChange}
                      onRemove={handleRemoveEvent}
                      disabled={isSaving}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {events.length > 0 && (
            <button
              type="button"
              onClick={handleAddEvent}
              disabled={isSaving}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Tambah Acara Lain
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3 pt-4 border-t border-gray-100">
        <button
          type="submit"
          disabled={isSaving}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50"
        >
          {isSaving ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Saving...
            </>
          ) : (
            'Save'
          )}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isSaving}
          className="flex-1 inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
