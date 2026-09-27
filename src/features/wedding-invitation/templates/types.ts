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
  // Names
  bride_name?: string;
  groom_name?: string;
  // Photos (S3 object keys)
  bride_image_key?: string;
  groom_image_key?: string;
  // Phase 2J.6: optional family information
  bride_caption?: string;
  bride_father_name?: string;
  bride_mother_name?: string;
  groom_caption?: string;
  groom_father_name?: string;
  groom_mother_name?: string;
}

/**
 * Save the Date / Countdown section.
 * The "SAVE THE DATE" heading is fixed in the renderer — not editable.
 * Admin can only set an optional caption + the date/time for the countdown.
 */
export interface EventDetailsSectionData {
  /**
   * Optional caption shown below the fixed "SAVE THE DATE" heading.
   * The heading itself is NOT editable by the admin.
   * @deprecated title field still read for backward compatibility but no longer set by editor.
   */
  title?: string;
  /** Optional custom caption below the fixed heading. */
  caption?: string;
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

/**
 * A single event entry in the multi-event Event Details section.
 */
export interface EventScheduleItem {
  id?: string;         // client-side UUID for keying list items
  event_name: string;
  date?: string;       // YYYY-MM-DD
  start_time?: string; // HH:mm
  end_time?: string;   // HH:mm (optional)
  venue_name?: string;
  address?: string;    // optional
  google_maps_url?: string; // optional
}

/**
 * Event Details (formerly Location) section data.
 * Supports multiple events (akad, reception, etc.).
 * 
 * Backward compatibility:
 *   If events[] is absent, legacy LocationSectionData fields (venue, address, google_maps_url)
 *   are read as a single-entry fallback by the renderer.
 */
export interface LocationSectionData {
  /** Multi-event schedule list (Phase 2J.6+) */
  events?: EventScheduleItem[];
  /** Legacy V1 flat fields — read-only fallback, never written by new editor */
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

/**
 * A single bank account entry for the Wedding Gift section.
 */
export interface GiftAccountItem {
  id?: string;          // client-side UUID
  account_holder: string;
  bank_name: string;
  account_number: string; // string to preserve leading zeroes
}

/**
 * Wedding Gift section data.
 * Supports multiple bank accounts.
 */
export interface GiftSectionData {
  /** Optional intro text shown above the accounts list */
  intro?: string;
  accounts?: GiftAccountItem[];
}

/**
 * A single timeline entry in the Our Story section.
 */
export interface StoryItem {
  id?: string;          // client-side UUID
  date_label: string;   // e.g. "2019", "Juli 2021"
  title: string;
  description?: string;
  image_key?: string;   // optional S3 object key
}

/**
 * Our Story / Love Story section data.
 */
export interface LoveStorySectionData {
  heading?: string;     // defaults to "Our Story"
  items?: StoryItem[];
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
  gift: GiftSectionData;
  love_story: LoveStorySectionData;
} & Record<string, unknown>;
