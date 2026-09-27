'use client';

import { useState } from 'react';
import { Gift, Plus, Trash2, GripVertical } from 'lucide-react';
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
import type { GiftSectionData, GiftAccountItem } from '../templates/types';

const generateId = () => Math.random().toString(36).substring(2, 9);

function SortableAccountItem({
  item,
  index,
  onChange,
  onRemove,
  disabled,
}: {
  item: GiftAccountItem;
  index: number;
  onChange: (id: string, updates: Partial<GiftAccountItem>) => void;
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
          <span className="text-xs font-semibold text-gray-500">Akun {index + 1}</span>
        </div>
        <button
          type="button"
          onClick={() => onRemove(item.id!)}
          disabled={disabled}
          className="p-1 text-gray-400 hover:text-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          title="Hapus Akun"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Nama Bank / Dompet Digital</label>
          <input
            type="text"
            value={item.bank_name}
            onChange={(e) => onChange(item.id!, { bank_name: e.target.value })}
            placeholder="e.g. BCA, OVO, dll."
            disabled={disabled}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Nama Pemilik Rekening</label>
          <input
            type="text"
            value={item.account_holder}
            onChange={(e) => onChange(item.id!, { account_holder: e.target.value })}
            placeholder="e.g. Andi Pratama"
            disabled={disabled}
            className={inputClass}
            required
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Nomor Rekening</label>
        <input
          type="text"
          value={item.account_number}
          onChange={(e) => onChange(item.id!, { account_number: e.target.value })}
          placeholder="e.g. 1234567890"
          disabled={disabled}
          className={inputClass}
          required
        />
        <p className="text-[10px] text-gray-400 mt-1">Gunakan angka saja, tanpa spasi atau tanda hubung.</p>
      </div>
    </div>
  );
}

export function GiftSectionEditor({
  initialData,
  isSaving,
  onSave,
  onCancel,
}: SectionEditorProps) {
  const initial = initialData as GiftSectionData;

  const [intro, setIntro] = useState(initial.intro ?? '');
  const [accounts, setAccounts] = useState<GiftAccountItem[]>(
    (initial.accounts || []).map(a => ({ ...a, id: a.id || generateId() }))
  );
  
  const [saveError, setSaveError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setAccounts((items) => {
        const oldIndex = items.findIndex((i) => i.id === active.id);
        const newIndex = items.findIndex((i) => i.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleAddAccount = () => {
    setAccounts([...accounts, { id: generateId(), account_holder: '', bank_name: '', account_number: '' }]);
  };

  const handleRemoveAccount = (id: string) => {
    setAccounts(accounts.filter(a => a.id !== id));
  };

  const handleAccountChange = (id: string, updates: Partial<GiftAccountItem>) => {
    setAccounts(accounts.map(a => a.id === id ? { ...a, ...updates } : a));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setSaveError(null);

    const payload: GiftSectionData = {
      intro: intro.trim(),
      accounts: accounts.map(a => ({
        id: a.id,
        account_holder: a.account_holder.trim(),
        bank_name: a.bank_name.trim(),
        account_number: a.account_number.trim(),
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

        {/* Intro */}
        <div>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            <Gift className="w-3.5 h-3.5" />
            Teks Pengantar (Opsional)
          </label>
          <textarea
            value={intro}
            onChange={(e) => setIntro(e.target.value)}
            disabled={isSaving}
            placeholder="Kehadiran kalian adalah hadiah terbesar bagi kami..."
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none focus:ring-1 focus:ring-gray-900 disabled:opacity-50 transition-colors resize-none"
            rows={3}
          />
        </div>

        {/* Accounts List */}
        <div>
          <label className="flex items-center justify-between text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">
            <span>Daftar Rekening / Dompet Digital</span>
            <span className="text-[10px] bg-gray-100 px-2 py-0.5 rounded-full">{accounts.length} Akun</span>
          </label>

          {accounts.length === 0 ? (
            <div className="text-center py-8 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
              <p className="text-sm text-gray-500 mb-4">Belum ada rekening ditambahkan.</p>
              <button
                type="button"
                onClick={handleAddAccount}
                disabled={isSaving}
                className="inline-flex items-center gap-2 rounded-lg bg-white border border-gray-200 px-3 py-2 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Rekening
              </button>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={accounts.map((a) => a.id!)} strategy={verticalListSortingStrategy}>
                <div className="space-y-4">
                  {accounts.map((item, index) => (
                    <SortableAccountItem
                      key={item.id}
                      item={item}
                      index={index}
                      onChange={handleAccountChange}
                      onRemove={handleRemoveAccount}
                      disabled={isSaving}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {accounts.length > 0 && (
            <button
              type="button"
              onClick={handleAddAccount}
              disabled={isSaving}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-3 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Tambah Rekening Lain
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
