import React from 'react';
import { ClosingSectionData } from '../../types';
import { resolveMediaUrl } from '../../../utils/media';

interface Props {
  data: Record<string, unknown>;
}

export function ArunikaClosingSection({ data }: Props) {
  const closingData = data as unknown as ClosingSectionData;
  
  // Resolve canonical media key, fall back to legacy image_url if present
  const bgUrl = resolveMediaUrl(closingData.background_image_key) || closingData.image_url;

  return (
    <div className="relative flex flex-col items-center justify-center w-full h-[100svh] text-center px-6 overflow-hidden">
      {/* Background Layer */}
      {bgUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img 
            src={bgUrl} 
            alt="Closing Background"
            className="absolute inset-0 w-full h-full object-cover z-0"
          />
          {/* Subtle cinematic gradient overlay for text readability */}
          <div className="absolute inset-0 z-0 bg-gradient-to-t from-black/60 via-black/30 to-black/10" />
        </>
      ) : (
        <div className="absolute inset-0 z-0 bg-stone-200" />
      )}
      
      {/* Content Layer */}
      <div className="relative z-10 flex flex-col items-center gap-6 max-w-xl p-8">
        <h2 className={`text-3xl md:text-4xl font-serif tracking-wide ${bgUrl ? 'text-white' : 'text-stone-800'}`}>
          {closingData.title || 'Terima Kasih'}
        </h2>
        
        {/* Subtle decorative line */}
        <div className={`w-12 h-px ${bgUrl ? 'bg-white/40' : 'bg-stone-300'}`} />

        <p className={`text-sm md:text-base leading-relaxed italic ${bgUrl ? 'text-white/80' : 'text-stone-700'}`}>
          {closingData.message || 'Merupakan suatu kehormatan dan kebahagiaan bagi kami apabila Bapak/Ibu/Saudara/i berkenan hadir untuk memberikan doa restu kepada kami.'}
        </p>
      </div>
    </div>
  );
}
