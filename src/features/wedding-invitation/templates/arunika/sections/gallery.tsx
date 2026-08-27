import React from 'react';
import { GallerySectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';
import { GalleryCollageClient, type GalleryImage } from './gallery-collage-client';

interface Props {
  data: Record<string, unknown>;
}

export function ArunikaGallerySection({ data }: Props) {
  // Support both canonical image_keys and legacy images fallback
  const galleryData = data as unknown as GallerySectionData & { images?: string[] };
  const canonicalImageKeys = galleryData.image_keys ?? [];
  const legacyImages = galleryData.images ?? [];

  // Prefer canonical keys, fallback to legacy URLs
  const itemsToRender: GalleryImage[] = canonicalImageKeys.length > 0
    ? canonicalImageKeys.map((key) => ({ src: resolveMediaUrl(key) ?? '', key }))
    : legacyImages.map((url) => ({ src: url, key: url }));

  return (
    <div className="flex flex-col items-center justify-start w-full h-[100svh] bg-stone-100 overflow-hidden">
      <div className="flex-none pt-12 pb-6 md:pt-16 md:pb-8 px-4 w-full text-center z-10 bg-gradient-to-b from-stone-100 to-stone-100/90">
        <h2 className="text-2xl md:text-3xl font-serif text-stone-800 flex-shrink-0">
          Galeri
        </h2>
      </div>
      
      <GalleryCollageClient images={itemsToRender} />
    </div>
  );
}
