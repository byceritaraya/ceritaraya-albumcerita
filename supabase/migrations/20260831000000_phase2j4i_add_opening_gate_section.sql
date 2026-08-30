-- ==========================================
-- Phase 2J.4I: Add opening_gate to Section Constraint
-- ==========================================

-- Add opening_gate to the allowed section_key values
ALTER TABLE wedding_invitation_sections DROP CONSTRAINT check_wis_section_key;

ALTER TABLE wedding_invitation_sections ADD CONSTRAINT check_wis_section_key
  CHECK (section_key IN (
    'opening_gate',
    'cover', 'opening', 'couple', 'event_details', 'love_story', 
    'gallery', 'location', 'wishes', 'gift', 'live_stream', 
    'closing', 'countdown', 'rsvp', 'video', 'music', 'custom_section'
  ));
