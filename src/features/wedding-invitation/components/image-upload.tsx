'use client';

import React, { useRef, useState, useEffect } from 'react';
import { UploadCloud, X, RefreshCw } from 'lucide-react';
import { resolveMediaUrl } from '../utils/media';

interface ImageUploadProps {
  /** The currently selected or persisted image (objectKey or local blob URL) */
  value?: string;
  /**
   * Called when a new file is selected.
   * Passing `null` means the user removed the image.
   */
  onChange: (file: File | null, previewUrl: string | null) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Reusable image upload component for Wedding Invitation section editors.
 * Handles drag-and-drop, local file previews, and removal.
 * Does NOT perform the actual upload to S3; that is coordinated by the parent editor.
 */
export function ImageUpload({ value, onChange, disabled, className = '' }: ImageUploadProps) {
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // If `value` is an object key, resolve it for display. If it's already a blob URL, use it directly.
  const displayUrl = value?.startsWith('blob:') ? value : resolveMediaUrl(value);

  // Cleanup blob URLs on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (value?.startsWith('blob:')) {
        URL.revokeObjectURL(value);
      }
    };
  }, [value]);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (disabled) return;
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (disabled) return;
    
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleFile = (file: File) => {
    // Validate file type locally (server also validates)
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('Only JPEG, PNG, and WebP images are allowed.');
      return;
    }
    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('File size must be under 5MB.');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    onChange(file, previewUrl);
  };

  const onRemoveClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    onChange(null, null);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className={`w-full ${className}`}>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleChange}
        className="hidden"
        disabled={disabled}
      />
      
      {displayUrl ? (
        <div className="relative group rounded-xl overflow-hidden border border-gray-200 bg-gray-50 h-48">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={displayUrl}
            alt="Upload preview"
            className={`w-full h-full object-cover transition-opacity ${disabled ? 'opacity-50' : ''}`}
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
          
          {!disabled && (
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 backdrop-blur-[2px]">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex items-center gap-2 bg-white/90 hover:bg-white text-gray-900 px-3 py-1.5 rounded-lg text-sm font-medium shadow-sm transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Replace
              </button>
              <button
                type="button"
                onClick={onRemoveClick}
                className="flex items-center justify-center bg-red-500/90 hover:bg-red-500 text-white p-1.5 rounded-lg shadow-sm transition-colors"
                aria-label="Remove image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          disabled={disabled}
          className={`
            w-full flex flex-col items-center justify-center h-48 border-2 border-dashed rounded-xl transition-colors
            ${disabled ? 'opacity-50 cursor-not-allowed border-gray-200 bg-gray-50' : 
              dragActive ? 'border-gray-900 bg-gray-50' : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50/50 bg-white'}
          `}
        >
          <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mb-3">
            <UploadCloud className={`w-5 h-5 ${dragActive ? 'text-gray-900' : 'text-gray-500'}`} />
          </div>
          <span className="text-sm font-medium text-gray-900">
            {dragActive ? 'Drop image here' : 'Click or drag image to upload'}
          </span>
          <span className="text-xs text-gray-500 mt-1">JPEG, PNG, WebP up to 5MB</span>
        </button>
      )}
    </div>
  );
}
