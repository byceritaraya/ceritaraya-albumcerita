'use client';

import React, { useState, useEffect } from 'react';
import { resolveMediaUrl } from '../../../utils/media';

interface Props {
  data?: Record<string, unknown>;
  eventName?: string;
  recipientName?: string;
}

export function ArunikaOpeningGateSection({ data, eventName = 'Nama Event', recipientName = 'Tamu Undangan' }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [isGateRemoved, setIsGateRemoved] = useState(false);

  // Default values
  const title = (data?.title as string) || eventName;
  const greeting = (data?.greeting as string) || 'Yth.';
  const buttonText = (data?.button_text as string) || 'Buka Undangan';
  const bgUrl = resolveMediaUrl(data?.background_image_key as string);

  useEffect(() => {
    // Lock SectionNavigation scrolling globally while gate is open
    (window as Window & { __OPENING_GATE_LOCKED?: boolean }).__OPENING_GATE_LOCKED = !isOpen;
    
    return () => {
      // Clean up lock when component unmounts
      (window as Window & { __OPENING_GATE_LOCKED?: boolean }).__OPENING_GATE_LOCKED = false;
    };
  }, [isOpen]);

  const handleOpen = () => {
    setIsOpen(true);
    // Remove the gate from the DOM entirely after the fade-out transition finishes
    setTimeout(() => {
      setIsGateRemoved(true);
    }, 1000);
  };

  if (isGateRemoved) {
    return null;
  }

  return (
    <div 
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center transition-all duration-1000 ease-in-out ${
        isOpen ? 'opacity-0 pointer-events-none translate-y-[-20px] scale-105' : 'opacity-100 pointer-events-auto translate-y-0 scale-100'
      }`}
    >
      {/* Background */}
      {bgUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={bgUrl} alt="Opening Gate Background" className="absolute inset-0 w-full h-full object-cover z-0" />
          <div className="absolute inset-0 z-0 bg-stone-900/60" />
        </>
      ) : (
        <div className="absolute inset-0 z-0 bg-stone-100" />
      )}

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center w-full max-w-lg">
        {/* Event Title */}
        <h1 className={`font-serif text-3xl md:text-4xl mb-12 tracking-wide ${bgUrl ? 'text-white' : 'text-stone-800'}`}>
          {title}
        </h1>

        {/* Guest Greeting */}
        <div className="flex flex-col items-center gap-4 mb-14">
          <p className={`text-xs md:text-sm font-sans tracking-[0.2em] uppercase ${bgUrl ? 'text-white/70' : 'text-stone-500'}`}>
            {greeting}
          </p>
          <p className={`text-2xl md:text-3xl font-serif ${bgUrl ? 'text-white' : 'text-stone-800'}`}>
            {recipientName}
          </p>
        </div>

        {/* CTA */}
        <button
          onClick={handleOpen}
          className={`inline-flex items-center justify-center px-8 py-3.5 rounded-full text-xs font-sans font-medium tracking-[0.2em] uppercase transition-all duration-300 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-stone-500 ${
            bgUrl 
              ? 'bg-white/10 hover:bg-white/20 border border-white/30 text-white'
              : 'bg-stone-800 hover:bg-stone-700 text-white shadow-sm'
          }`}
        >
          {buttonText}
        </button>
      </div>
    </div>
  );
}
