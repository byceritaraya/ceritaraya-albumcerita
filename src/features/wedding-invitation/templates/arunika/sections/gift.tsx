'use client';

import React, { useState } from 'react';
import type { GiftSectionData, GiftAccountItem } from '../../types';
import { Gift, Copy, Check } from 'lucide-react';

interface Props {
  data: Record<string, unknown>;
}

interface AccountCardProps {
  item: GiftAccountItem;
}

function AccountCard({ item }: AccountCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(item.account_number).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="w-full max-w-sm mx-auto bg-white rounded-2xl border border-stone-100 shadow-sm p-6 text-center">
      {/* Account holder name */}
      <p className="text-sm font-sans tracking-[0.15em] uppercase text-stone-400 mb-1">
        {item.account_holder}
      </p>

      {/* Bank name */}
      <p className="text-lg font-serif font-medium text-stone-800 mb-1">
        {item.bank_name}
      </p>

      {/* Account number */}
      <p className="text-2xl font-mono text-stone-700 tracking-widest mb-4">
        {item.account_number}
      </p>

      {/* Copy button */}
      <button
        onClick={handleCopy}
        className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-stone-800 text-white text-sm font-medium hover:bg-stone-700 transition-colors"
      >
        {copied ? (
          <>
            <Check className="w-4 h-4" />
            Tersalin!
          </>
        ) : (
          <>
            <Copy className="w-4 h-4" />
            Salin Nomor
          </>
        )}
      </button>
    </div>
  );
}

/**
 * Wedding Gift section renderer for the Arunika template.
 * Shows bank account details with copy-to-clipboard functionality.
 * Handles empty state gracefully.
 */
export function ArunikaGiftSection({ data }: Props) {
  const giftData = data as unknown as GiftSectionData;
  const intro = giftData.intro;
  const accounts = giftData.accounts || [];

  return (
    <div className="flex flex-col items-center w-full min-h-[100svh] bg-stone-50 px-6 py-16 overflow-y-auto">
      <div className="w-full max-w-lg mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <div className="w-10 h-10 rounded-full bg-stone-200 flex items-center justify-center mx-auto mb-5">
            <Gift className="w-5 h-5 text-stone-600" />
          </div>
          <h2 className="text-2xl md:text-3xl font-serif text-stone-800 mb-3">
            Wedding Gift
          </h2>
          <div className="w-10 h-px bg-stone-300 mx-auto mb-4" />
          <p className="text-sm text-stone-500 leading-relaxed max-w-xs mx-auto">
            {intro || 'Kehadiran kalian adalah hadiah terbesar bagi kami. Bagi yang ingin memberikan doa restu dalam bentuk lain:'}
          </p>
        </div>

        {accounts.length === 0 ? (
          <div className="text-center text-stone-400 py-8">
            <p className="font-serif text-base">Informasi hadiah belum tersedia.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {accounts.map((item, idx) => (
              <AccountCard key={item.id || idx} item={item} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
