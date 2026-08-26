import React from 'react';
import type { CoupleSectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';

interface SceneProps {
  type: 'bride' | 'groom';
  name?: string;
  imageUrl?: string | null;
}

function CoupleScene({ type, name, imageUrl }: SceneProps) {
  const label = type === 'bride' ? 'THE BRIDE' : 'THE GROOM';
  const defaultName = type === 'bride' ? 'Nama Mempelai Wanita' : 'Nama Mempelai Pria';

  return (
    <div className="relative w-full h-full min-h-[100svh] bg-stone-900 flex flex-col justify-end overflow-hidden">
      {/* Background Image */}
      {imageUrl && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={imageUrl}
          alt={name || label}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {/* Gradient Overlay for Text Readability */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />

      {/* Content Area (Bottom Left) */}
      <div className="relative z-10 p-8 md:p-12 w-full flex flex-col justify-end text-left">
        <p className="text-stone-300 tracking-[0.2em] text-xs md:text-sm font-sans uppercase mb-2">
          {label}
        </p>
        <h2 className="text-4xl md:text-5xl lg:text-6xl font-serif text-white">
          {name || defaultName}
        </h2>
      </div>
    </div>
  );
}

/**
 * getCoupleScenes
 *
 * Renders bride and groom data as independent full-screen scenes from the canonical flat CoupleSectionData:
 *   - bride_name, bride_image_key
 *   - groom_name, groom_image_key
 *
 * Image keys are resolved to browser-accessible URLs via resolveMediaUrl.
 *
 * Legacy fallback (read-only, never written by the editor):
 *   If bride_image_key is absent, falls back to the old bride.image_url field.
 *   If groom_image_key is absent, falls back to the old groom.image_url field.
 *
 * All fields are independently optional — partial data renders gracefully
 * and never crashes the renderer.
 */
export function getCoupleScenes(data: Record<string, unknown>, sectionKey: string): React.ReactNode[] {
  // Cast to canonical flat type at the component boundary
  const couple = data as unknown as CoupleSectionData;

  // ── Bride ──────────────────────────────────────────────────────────────────
  const brideName = couple.bride_name;

  // Prefer canonical object key; fall back to legacy nested image_url only
  const brideImageRaw =
    couple.bride_image_key ||
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (data as any)?.bride?.image_url;
  const brideImageUrl = resolveMediaUrl(brideImageRaw);

  // ── Groom ──────────────────────────────────────────────────────────────────
  const groomName = couple.groom_name;

  const groomImageRaw =
    couple.groom_image_key ||
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (data as any)?.groom?.image_url;
  const groomImageUrl = resolveMediaUrl(groomImageRaw);

  const hasBride = brideName || brideImageUrl;
  const hasGroom = groomName || groomImageUrl;
  const hasAny = hasBride || hasGroom;

  const scenes: React.ReactNode[] = [];

  if (!hasAny) {
    return [];
  }

  if (hasBride) {
    scenes.push(<CoupleScene key={`${sectionKey}-bride`} type="bride" name={brideName} imageUrl={brideImageUrl} />);
  }

  if (hasGroom) {
    scenes.push(<CoupleScene key={`${sectionKey}-groom`} type="groom" name={groomName} imageUrl={groomImageUrl} />);
  }

  return scenes;
}
