import type * as React from 'react';

export type SectionKey =
  | 'opening_gate'
  | 'cover'
  | 'opening'
  | 'couple'
  | 'event_details'
  | 'love_story'
  | 'gallery'
  | 'location'
  | 'wishes'
  | 'gift'
  | 'live_stream'
  | 'closing'
  | 'countdown'
  | 'rsvp'
  | 'video'
  | 'music'
  | 'custom_section';

export interface WeddingInvitationSectionRecord {
  section_key: string;
  data: Record<string, unknown>;
  sort_order: number;
}

export interface WeddingInvitationRendererProps {
  invitation: {
    id: string;
    event_id: string;
    status: string;
    // other fields as needed
  };
  sections: WeddingInvitationSectionRecord[];
  preview?: boolean;
  eventName?: string;
  recipientName?: string;
}

export interface WeddingInvitationTemplate {
  slug: string;
  name: string;
  version: number;
  description: string;
  componentKey: string;
  supportedSections: SectionKey[];
  defaultSections: SectionKey[]; // The default order of sections
  Renderer: React.ComponentType<WeddingInvitationRendererProps>;
}

// ── Canonical Section Data Contracts ──────────────────────────────────────────

export interface OpeningGateSectionData {
  title?: string;
  greeting?: string;
  button_text?: string;
  background_image_key?: string;
}

export interface CoverSectionData {
  title?: string;
  subtitle?: string;
  cover_image_key?: string;
}

export interface CoupleSectionData {
  bride_name?: string;
  bride_image_key?: string;
  groom_name?: string;
  groom_image_key?: string;
}

export interface EventDetailsSectionData {
  title?: string;
  /**
   * Canonically stored as YYYY-MM-DD.
   */
  date?: string;
  /**
   * Canonically stored as HH:mm.
   */
  time?: string;
  /**
   * IANA timezone.
   * For this phase, default to Asia/Makassar.
   */
  timezone?: string;
  background_image_key?: string;
}

export interface GallerySectionData {
  image_keys?: string[];
}

export interface LocationSectionData {
  venue?: string;
  address?: string;
  google_maps_url?: string;
}

/**
 * Wishes section display configuration (stored in section JSONB).
 * Guest wishes (ucapan tamu) are NOT stored here — they live in the
 * wedding_wishes table. This contract only covers what the couple/admin
 * can configure about how the section is displayed.
 */
export interface WishesSectionData {
  /** Section heading shown to guests. Defaults to "Ucapan & Doa" if absent. */
  heading?: string;
  /** Optional tagline displayed below the heading. */
  subtitle?: string;
}

export interface ClosingSectionData {
  title?: string;
  message?: string;
  /** Canonical background image key */
  background_image_key?: string;
  /** Legacy image URL for backward compatibility */
  image_url?: string;
}

export type SectionDataMap = {
  opening_gate: OpeningGateSectionData;
  cover: CoverSectionData;
  couple: CoupleSectionData;
  event_details: EventDetailsSectionData;
  gallery: GallerySectionData;
  location: LocationSectionData;
  wishes: WishesSectionData;
  closing: ClosingSectionData;
} & Record<string, unknown>;
