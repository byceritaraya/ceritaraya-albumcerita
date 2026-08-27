'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

export type GalleryImage = {
  key: string;
  src: string;
};

interface Props {
  images: GalleryImage[];
}

const getLayoutClasses = (index: number) => {
  const collageClasses = [
    'col-span-2 md:col-span-2 md:row-span-2 aspect-[4/5] md:aspect-[3/4]',
    'col-span-2 md:col-span-2 aspect-[16/9]',
    'col-span-1 md:col-span-1 aspect-[3/4]',
    'col-span-1 md:col-span-1 aspect-square',
    'col-span-2 md:col-span-2 aspect-[4/3] md:aspect-[16/10]',
    'col-span-2 md:col-span-2 aspect-square md:aspect-[4/5]',
  ];
  return collageClasses[index % collageClasses.length];
};

export function GalleryCollageClient({ images }: Props) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll refs
  const rafRef = useRef<number | null>(null);
  const isInteracting = useRef(false);
  const isVisible = useRef(false);
  const idleTimeout = useRef<NodeJS.Timeout | null>(null);
  const lastTime = useRef<number>(0);

  const startAutoScroll = useCallback((timestamp: number) => {
    if (!lastTime.current) lastTime.current = timestamp;
    const dt = timestamp - lastTime.current;
    lastTime.current = timestamp;

    const el = containerRef.current;
    // Stop loop if hidden or unmounted
    if (!el || !isVisible.current) {
      rafRef.current = null;
      return;
    }
    
    // Pause movement but keep loop alive if interacting or lightbox open
    if (isInteracting.current || activeIndex !== null) {
      rafRef.current = requestAnimationFrame(startAutoScroll);
      return;
    }

    const speed = 12 / 1000; // ~12px per second
    const scrollBottom = el.scrollTop + el.clientHeight;
    
    // Only scroll if we haven't reached the bottom
    if (scrollBottom < el.scrollHeight - 1) {
      el.scrollTop += speed * dt;
      rafRef.current = requestAnimationFrame(startAutoScroll);
    } else {
      rafRef.current = null; // Reached bottom, stop loop
    }
  }, [activeIndex]);

  const resetIdleTimer = useCallback(() => {
    isInteracting.current = true;
    lastTime.current = 0; // Reset delta time calculation so we don't jump on resume

    if (idleTimeout.current) clearTimeout(idleTimeout.current);

    idleTimeout.current = setTimeout(() => {
      isInteracting.current = false;
      if (!rafRef.current && isVisible.current) {
         rafRef.current = requestAnimationFrame(startAutoScroll);
      }
    }, 3000); // 3 seconds idle delay
  }, [startAutoScroll]);

  // Setup interaction listeners and Intersection Observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible.current = entry.isIntersecting;
        if (entry.isIntersecting) {
           resetIdleTimer();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);

    const handleInteraction = () => resetIdleTimer();
    
    el.addEventListener('touchstart', handleInteraction, { passive: true });
    el.addEventListener('mousedown', handleInteraction, { passive: true });
    el.addEventListener('wheel', handleInteraction, { passive: true });
    el.addEventListener('scroll', handleInteraction, { passive: true });

    return () => {
      observer.disconnect();
      el.removeEventListener('touchstart', handleInteraction);
      el.removeEventListener('mousedown', handleInteraction);
      el.removeEventListener('wheel', handleInteraction);
      el.removeEventListener('scroll', handleInteraction);
      
      if (idleTimeout.current) clearTimeout(idleTimeout.current);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [resetIdleTimer]);

  const handleNext = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev !== null ? (prev + 1) % images.length : null));
  }, [images.length]);

  const handlePrev = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex((prev) => (prev !== null ? (prev - 1 + images.length) % images.length : null));
  }, [images.length]);

  const handleClose = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    setActiveIndex(null);
    resetIdleTimer(); // Ensure we wait for idle delay before scrolling again
  }, [resetIdleTimer]);

  // Lightbox keyboard and scroll locking
  useEffect(() => {
    if (activeIndex === null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };

    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [activeIndex, handleClose, handleNext, handlePrev]);

  if (images.length === 0) {
    return (
      <div className="flex-1 w-full min-h-0 flex items-center justify-center p-8 px-4 md:px-8 pb-24">
         <div className="flex flex-col items-center justify-center p-8 border-2 border-dashed border-stone-300 rounded-lg text-stone-400 w-full max-w-4xl">
          <p className="text-sm italic">Belum ada foto galeri.</p>
        </div>
      </div>
    );
  }

  const lightboxOverlay = activeIndex !== null && typeof document !== 'undefined'
    ? createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={handleClose}
        >
          {/* Main Image */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={images[activeIndex].src}
            alt={`Fullscreen gallery ${activeIndex + 1}`}
            className="max-w-full max-h-[100svh] object-contain select-none"
            onClick={(e) => e.stopPropagation()}
            loading="eager"
          />

          {/* Close Button */}
          <button
            type="button"
            className="absolute top-4 right-4 md:top-6 md:right-6 p-3 text-white/70 hover:text-white bg-black/40 hover:bg-black/60 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-white z-[10000]"
            onClick={handleClose}
            aria-label="Close gallery"
          >
            <X className="w-6 h-6" />
          </button>

          {/* Prev Button */}
          {images.length > 1 && (
            <button
              type="button"
              className="absolute left-2 md:left-6 top-1/2 -translate-y-1/2 p-3 text-white/70 hover:text-white bg-black/40 hover:bg-black/60 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-white z-[10000]"
              onClick={handlePrev}
              aria-label="Previous image"
            >
              <ChevronLeft className="w-8 h-8" />
            </button>
          )}

          {/* Next Button */}
          {images.length > 1 && (
            <button
              type="button"
              className="absolute right-2 md:right-6 top-1/2 -translate-y-1/2 p-3 text-white/70 hover:text-white bg-black/40 hover:bg-black/60 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-white z-[10000]"
              onClick={handleNext}
              aria-label="Next image"
            >
              <ChevronRight className="w-8 h-8" />
            </button>
          )}

          {/* Counter */}
          <div className="absolute bottom-6 md:bottom-8 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-black/60 rounded-full text-white/90 text-sm tracking-widest pointer-events-none z-[10000]">
            {activeIndex + 1} / {images.length}
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <div 
      ref={containerRef}
      className="flex-1 w-full min-h-0 overflow-y-auto px-4 md:px-8 pb-24 touch-pan-y"
      style={{ overscrollBehaviorY: 'auto' }}
    >
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 w-full max-w-5xl mx-auto">
        {images.map((image, idx) => (
          <button
            key={image.key}
            type="button"
            className={`group relative bg-stone-200 overflow-hidden w-full focus:outline-none focus:ring-2 focus:ring-stone-400 focus:ring-offset-2 ${getLayoutClasses(idx)}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveIndex(idx);
            }}
            aria-label={`View full gallery image ${idx + 1}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.src}
              alt={`Gallery ${idx + 1}`}
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
          </button>
        ))}
      </div>
      {lightboxOverlay}
    </div>
  );
}
