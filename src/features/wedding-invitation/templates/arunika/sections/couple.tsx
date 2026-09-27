import React from 'react';
import type { CoupleSectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';

interface SceneProps {
  type: 'bride' | 'groom';
  name?: string;
  caption?: string;
  fatherName?: string;
  motherName?: string;
  imageUrl?: string | null;
}

function CoupleScene({ type, name, caption, fatherName, motherName, imageUrl }: SceneProps) {
  const label = type === 'bride' ? 'THE BRIDE' : 'THE GROOM';
  const defaultName = type === 'bride' ? 'Nama Mempelai Wanita' : 'Nama Mempelai Pria';

  const hasFamily = fatherName || motherName;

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

      {/* Gradient Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none" />

      {/* Content Area (Bottom Left) */}
      <div className="relative z-10 p-8 md:p-12 w-full flex flex-col justify-end text-left">
        <p className="text-stone-300 tracking-[0.2em] text-xs md:text-sm font-sans uppercase mb-3">
          {label}
        </p>

        {/* Name — larger for stronger visual hierarchy */}
        <h2 className="text-5xl md:text-6xl lg:text-7xl font-serif text-white leading-none mb-3">
          {name || defaultName}
        </h2>

        {/* Optional caption */}
        {caption && (
          <p className="text-sm md:text-base text-stone-300 font-sans italic mb-2 leading-relaxed">
            {caption}
          </p>
        )}

        {/* Family info */}
        {hasFamily && (
          <div className="mt-2">
            <p className="text-xs md:text-sm text-stone-400 tracking-wide font-sans">
              Putra/i dari
            </p>
            {fatherName && (
              <p className="text-sm md:text-base text-stone-200 font-sans mt-0.5">
                Bapak {fatherName}
              </p>
            )}
            {motherName && (
              <p className="text-sm md:text-base text-stone-200 font-sans">
                &amp; Ibu {motherName}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * getCoupleScenes
 *
 * Renders bride and groom data as independent full-screen scenes.
 * Phase 2J.6: adds optional caption, father_name, mother_name for each person.
 *
 * Backward compatible: old data without family fields renders gracefully.
 */
export function getCoupleScenes(data: Record<string, unknown>, sectionKey: string): React.ReactNode[] {
  // Cast to canonical flat type at the component boundary
  const couple = data as unknown as CoupleSectionData;

  // ── Bride ──────────────────────────────────────────────────────────────────
  const brideName = couple.bride_name;
  const brideCaption = couple.bride_caption;
  const brideFatherName = couple.bride_father_name;
  const brideMotherName = couple.bride_mother_name;

  // Prefer canonical object key; fall back to legacy nested image_url only
  const brideImageRaw =
    couple.bride_image_key ||
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (data as any)?.bride?.image_url;
  const brideImageUrl = resolveMediaUrl(brideImageRaw);

  // ── Groom ──────────────────────────────────────────────────────────────────
  const groomName = couple.groom_name;
  const groomCaption = couple.groom_caption;
  const groomFatherName = couple.groom_father_name;
  const groomMotherName = couple.groom_mother_name;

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
    scenes.push(
      <CoupleScene
        key={`${sectionKey}-bride`}
        type="bride"
        name={brideName}
        caption={brideCaption}
        fatherName={brideFatherName}
        motherName={brideMotherName}
        imageUrl={brideImageUrl}
      />
    );
  }

  if (hasGroom) {
    scenes.push(
      <CoupleScene
        key={`${sectionKey}-groom`}
        type="groom"
        name={groomName}
        caption={groomCaption}
        fatherName={groomFatherName}
        motherName={groomMotherName}
        imageUrl={groomImageUrl}
      />
    );
  }

  return scenes;
}
