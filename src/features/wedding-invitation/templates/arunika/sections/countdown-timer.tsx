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
    
    // Initial calculation in case time passed between render and mount
    setTimeLeft(calculateTimeLeft(targetEpochMs));
    
    const timer = setInterval(() => {
      const newTimeLeft = calculateTimeLeft(targetEpochMs);
      setTimeLeft(newTimeLeft);
      
      // Stop interval if we hit zero
      if (newTimeLeft.days === 0 && newTimeLeft.hours === 0 && newTimeLeft.minutes === 0 && newTimeLeft.seconds === 0) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [targetEpochMs]);

  // Prevent hydration mismatch by rendering a skeleton or zeros until mounted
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
    seconds: Math.floor((difference / 1000) % 60)
  };
}

function TimerDisplay({ days, hours, minutes, seconds }: { days: number, hours: number, minutes: number, seconds: number }) {
  return (
    <div className="flex items-center justify-center gap-4 md:gap-8 text-white w-full max-w-lg mx-auto">
      <TimeUnit value={days} label="Days" />
      <TimeUnit value={hours} label="Hours" />
      <TimeUnit value={minutes} label="Minutes" />
      <TimeUnit value={seconds} label="Seconds" />
    </div>
  );
}

function TimeUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-3xl md:text-5xl font-serif font-medium tracking-wider mb-1">
        {value.toString().padStart(2, '0')}
      </span>
      <span className="text-[10px] md:text-xs font-sans tracking-[0.2em] uppercase text-white/80">
        {label}
      </span>
    </div>
  );
}
