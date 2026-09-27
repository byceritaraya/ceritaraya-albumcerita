'use client';

import React, { useState } from 'react';

type Wish = {
  id: string;
  guest_name: string;
  message: string;
  attendance?: string;
  created_at: string;
};

type SubmitWishAction = (payload: { guestName: string; message: string; attendance: string; website?: string }) => Promise<{ success: boolean; error?: string; wish?: Wish }>;

interface Props {
  initialWishes: Wish[];
  submitWish: SubmitWishAction;
}

export function ArunikaWishesClient({ initialWishes, submitWish }: Props) {
  const [wishes, setWishes] = useState<Wish[]>(initialWishes);
  const [guestName, setGuestName] = useState('');
  const [message, setMessage] = useState('');
  const [attendance, setAttendance] = useState('attending');
  const [website, setWebsite] = useState(''); // Honeypot
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = guestName.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName || !trimmedMessage) {
      setErrorMsg('Nama dan ucapan harus diisi.');
      return;
    }

    setIsSubmitting(true);

    const result = await submitWish({
      guestName: trimmedName,
      message: trimmedMessage,
      attendance: attendance,
      website: website, // Honeypot field
    });

    if (result.success && result.wish) {
      // Append strictly keeping latest 10
      setWishes(prev => [result.wish!, ...prev].slice(0, 10));
      
      setGuestName('');
      setMessage('');
      setWebsite('');
      setSuccessMsg('Ucapan berhasil dikirim.');
    } else {
      setErrorMsg(result.error || 'Ucapan belum dapat dikirim. Silakan coba lagi.');
    }

    setIsSubmitting(false);
  };

  const hasWishes = wishes.length > 0;

  return (
    <div className="w-full flex flex-col gap-10">
      
      {/* ── Form Section ── */}
      <form onSubmit={handleSubmit} className="w-full bg-white p-6 rounded-2xl border border-stone-100 shadow-sm flex flex-col gap-4 text-left">
        
        {successMsg && (
          <div className="p-3 bg-stone-50 border border-stone-200 text-stone-700 text-sm rounded-xl text-center font-medium">
            {successMsg}
          </div>
        )}
        
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-100 text-red-600 text-sm rounded-xl text-center font-medium">
            {errorMsg}
          </div>
        )}

        {/* Honeypot field - Visually hidden and aria-hidden */}
        <div aria-hidden="true" className="opacity-0 absolute -left-[9999px] h-0 w-0 z-[-1]">
          <label htmlFor="wishes-website">Website</label>
          <input
            id="wishes-website"
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="guest-name" className="text-sm font-medium text-stone-700">
            Nama
          </label>
          <input
            id="guest-name"
            type="text"
            required
            maxLength={100}
            disabled={isSubmitting}
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            className="w-full rounded-xl border border-stone-200 bg-stone-50/50 px-4 py-3 text-sm text-stone-800 placeholder-stone-400 focus:border-stone-400 focus:bg-white focus:outline-none focus:ring-0 transition-colors disabled:opacity-50"
            placeholder="Tulis nama Anda"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-medium text-stone-700">
            Kehadiran
          </label>
          <div className="flex items-center gap-4 mt-1">
            <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
              <input 
                type="radio" 
                name="attendance" 
                value="attending" 
                checked={attendance === 'attending'} 
                onChange={(e) => setAttendance(e.target.value)}
                className="w-4 h-4 text-stone-800 border-stone-300 focus:ring-stone-800 focus:ring-offset-0 transition-colors" 
              />
              Hadir
            </label>
            <label className="flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
              <input 
                type="radio" 
                name="attendance" 
                value="not_attending" 
                checked={attendance === 'not_attending'} 
                onChange={(e) => setAttendance(e.target.value)}
                className="w-4 h-4 text-stone-800 border-stone-300 focus:ring-stone-800 focus:ring-offset-0 transition-colors" 
              />
              Tidak Hadir
            </label>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 mt-2">
          <label htmlFor="guest-message" className="text-sm font-medium text-stone-700">
            Ucapan & Doa
          </label>
          <textarea
            id="guest-message"
            required
            maxLength={2000}
            rows={4}
            disabled={isSubmitting}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full resize-none rounded-xl border border-stone-200 bg-stone-50/50 px-4 py-3 text-sm text-stone-800 placeholder-stone-400 focus:border-stone-400 focus:bg-white focus:outline-none focus:ring-0 transition-colors disabled:opacity-50"
            placeholder="Sampaikan doa terbaik Anda"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 w-full inline-flex items-center justify-center rounded-xl bg-stone-800 px-6 py-3.5 text-sm font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSubmitting ? 'Mengirim...' : 'Kirim Ucapan'}
        </button>
      </form>

      {/* ── Wishes List Section ── */}
      {hasWishes ? (
        <div className="w-full flex flex-col gap-4">
          {wishes.map((wish) => (
            <div 
              key={wish.id} 
              className="flex flex-col items-start text-left bg-white p-6 rounded-2xl border border-stone-100 shadow-sm"
            >
              <div className="flex items-center justify-between w-full mb-2">
                <h3 className="text-sm font-semibold text-stone-800">
                  {wish.guest_name}
                </h3>
                {wish.attendance && (
                  <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md ${
                    wish.attendance === 'attending' 
                      ? 'bg-stone-100 text-stone-600' 
                      : 'bg-rose-50 text-rose-600'
                  }`}>
                    {wish.attendance === 'attending' ? 'Hadir' : 'Tidak Hadir'}
                  </span>
                )}
              </div>
              <p className="text-sm text-stone-600 leading-relaxed italic whitespace-pre-wrap">
                {wish.message}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="w-full flex flex-col items-center justify-center p-10 bg-white/50 border border-stone-100 rounded-2xl">
          <p className="text-base text-stone-800 font-serif mb-1">
            Belum ada ucapan
          </p>
          <p className="text-sm text-stone-500">
            Jadilah yang pertama memberikan ucapan dan doa.
          </p>
        </div>
      )}

    </div>
  );
}
