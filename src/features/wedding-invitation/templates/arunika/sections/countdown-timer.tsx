'use client';

import React, { useState, useEffect } from 'react';

interface CountdownTimerProps {
  targetEpochMs: number;
}

export function CountdownTimer({ targetEpochMs }: CountdownTimerProps) {
  const [timeLeft, setTimeLeft] = useState(() => calculateTimeLeft(targetEpochMs));
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);

    // Re-calculate immediately after mount to avoid hydration-to-client gap
    setTimeLeft(calculateTimeLeft(targetEpochMs));

    const timer = setInterval(() => {
      const next = calculateTimeLeft(targetEpochMs);
      setTimeLeft(next);

      // Stop interval once the event has arrived
      if (next.days === 0 && next.hours === 0 && next.minutes === 0 && next.seconds === 0) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [targetEpochMs]);

  // Render static zeros during SSR to avoid hydration mismatch
  if (!isMounted) {
    return <TimerDisplay days={0} hours={0} minutes={0} seconds={0} />;
  }

  return (
    <TimerDisplay
      days={timeLeft.days}
      hours={timeLeft.hours}
      minutes={timeLeft.minutes}
      seconds={timeLeft.seconds}
    />
  );
}

// ── Pure calculation — untouched per the non-regression requirement ──────────

function calculateTimeLeft(targetEpochMs: number) {
  const now = Date.now();
  const difference = targetEpochMs - now;

  if (difference <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0 };
  }

  return {
    days: Math.floor(difference / (1000 * 60 * 60 * 24)),
    hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((difference / 1000 / 60) % 60),
    seconds: Math.floor((difference / 1000) % 60),
  };
}

// ── Presentation ─────────────────────────────────────────────────────────────

function TimerDisplay({
  days,
  hours,
  minutes,
  seconds,
}: {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}) {
  return (
    /**
     * Arunika design language:
     * - Generous but proportional horizontal spacing
     * - Thin white/40 vertical separators between units (editorial, not card-based)
     * - No boxes, no shadows, no rounded cards
     * - Numbers in serif, labels in narrow sans with wide tracking
     */
    <div className="flex items-start justify-center gap-0 text-white w-full max-w-sm md:max-w-lg mx-auto">
      <TimeUnit value={days} label="Days" />
      <Separator />
      <TimeUnit value={hours} label="Hours" />
      <Separator />
      <TimeUnit value={minutes} label="Minutes" />
      <Separator />
      <TimeUnit value={seconds} label="Seconds" />
    </div>
  );
}

/** Thin vertical line separator between countdown units */
function Separator() {
  return (
    <div className="self-stretch flex items-center mx-3 md:mx-5">
      <div className="w-px h-8 md:h-10 bg-white/25" />
    </div>
  );
}

function TimeUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center flex-1">
      {/* Number — serif for elegance, restrained size to keep the photo as hero */}
      <span className="font-serif text-3xl md:text-4xl text-white leading-none mb-1.5">
        {value.toString().padStart(2, '0')}
      </span>
      {/* Label — sans, wide tracking, subdued, uppercase — Arunika's established label voice */}
      <span className="font-sans text-[9px] md:text-[10px] tracking-[0.25em] text-white/55 uppercase">
        {label}
      </span>
    </div>
  );
}
