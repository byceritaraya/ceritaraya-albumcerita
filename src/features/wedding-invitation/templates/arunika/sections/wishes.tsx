import React from 'react';
import { createServiceClient } from '@/lib/supabase/service';
import type { WishesSectionData } from '../../types';
import { ArunikaWishesClient } from './wishes-client';
import { submitGuestWish } from '../../../actions';

interface Props {
  data: Record<string, unknown>;
  invitationId: string;
}

export async function ArunikaWishesSection({ data, invitationId }: Props) {
  const wishesData = data as unknown as WishesSectionData;
  const heading = wishesData.heading || 'Ucapan & Doa';
  const subtitle = wishesData.subtitle;

  const supabase = createServiceClient();
  
  // Fetch up to 10 visible wishes
  const { data: wishes } = await supabase
    .from('wedding_wishes')
    .select('id, guest_name, message, attendance, created_at')
    .eq('invitation_id', invitationId)
    .eq('is_visible', true)
    .order('created_at', { ascending: false })
    .limit(10);

  // Bind the server action so it securely contains the internal invitationId
  // The client never sees the true invitationId in its source.
  const boundSubmitAction = submitGuestWish.bind(null, invitationId);

  return (
    <div className="flex flex-col items-center w-full min-h-full bg-stone-50 text-center px-6 py-16">
      <div className="max-w-xl w-full mx-auto flex flex-col items-center">
        <h2 className="text-2xl md:text-3xl font-serif text-stone-800 mb-2">
          {heading}
        </h2>
        
        {subtitle && (
          <p className="text-sm md:text-base text-stone-500 mb-10 max-w-sm">
            {subtitle}
          </p>
        )}
        
        {!subtitle && <div className="h-8" />}

        {/* Client component handles interactivity, optimistic updates, and list rendering */}
        <ArunikaWishesClient 
          initialWishes={wishes || []}
          submitWish={boundSubmitAction}
        />
      </div>
    </div>
  );
}
