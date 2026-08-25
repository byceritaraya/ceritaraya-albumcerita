import React from 'react';
import type { CoupleSectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';

interface Props {
  data: Record<string, unknown>;
}

/**
 * ArunikaCoupleSection
 *
 * Renders bride and groom data from the canonical flat CoupleSectionData:
 *   - bride_name, bride_image_key
 *   - groom_name, groom_image_key
 *
 * Image keys are resolved to browser-accessible URLs via resolveMediaUrl.
 *
 * Legacy fallback (read-only, never written by the editor):
 *   If bride_image_key is absent, falls back to the old bride.image_url field.
 *   If groom_image_key is absent, falls back to the old groom.image_url field.
 *   This prevents broken rendering for any rows created before the flat schema.
 *
 * All fields are independently optional — partial data renders gracefully
 * and never crashes the renderer.
 */
export function ArunikaCoupleSection({ data }: Props) {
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

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-stone-50 text-center px-6 py-12">
      <h2 className="text-xl md:text-2xl font-serif text-stone-800 mb-8">
        Mempelai
      </h2>

      {hasAny ? (
        <div className="flex flex-col md:flex-row items-center gap-12 w-full max-w-3xl justify-center">
          {/* Bride */}
          {hasBride && (
            <div className="flex flex-col items-center flex-1">
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-full bg-stone-200 mb-4 overflow-hidden">
                {brideImageUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={brideImageUrl}
                    alt={brideName || 'Bride'}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <h3 className="text-lg font-serif text-stone-900">
                {brideName || 'Nama Mempelai Wanita'}
              </h3>
            </div>
          )}

          {/* Separator — only shown when both sides present */}
          {hasBride && hasGroom && (
            <div className="text-2xl font-serif text-stone-400 italic">&amp;</div>
          )}

          {/* Groom */}
          {hasGroom && (
            <div className="flex flex-col items-center flex-1">
              <div className="w-32 h-32 md:w-40 md:h-40 rounded-full bg-stone-200 mb-4 overflow-hidden">
                {groomImageUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={groomImageUrl}
                    alt={groomName || 'Groom'}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <h3 className="text-lg font-serif text-stone-900">
                {groomName || 'Nama Mempelai Pria'}
              </h3>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-stone-400 italic">Data mempelai belum diisi.</p>
      )}
    </div>
  );
}
