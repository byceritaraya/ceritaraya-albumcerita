-- ==========================================
-- Phase 2J.6: Arunika Template Expansion
-- ==========================================
--
-- Additive migration — no destructive changes.
-- Adds:
--   1. attendance column to wedding_wishes (nullable, string enum)
--
-- No new tables. No schema drops.
-- All new fields are optional — backward compatible.
-- ==========================================

-- 1. Add attendance column to wedding_wishes
--    Nullable so existing wishes without attendance remain intact.
--    CHECK constraint limits to the two valid enum values.
ALTER TABLE wedding_wishes
  ADD COLUMN IF NOT EXISTS attendance text
    CHECK (attendance IN ('attending', 'not_attending'));

-- Index for future RSVP analytics (non-blocking)
CREATE INDEX IF NOT EXISTS idx_ww_attendance
  ON wedding_wishes(invitation_id, attendance)
  WHERE attendance IS NOT NULL;
