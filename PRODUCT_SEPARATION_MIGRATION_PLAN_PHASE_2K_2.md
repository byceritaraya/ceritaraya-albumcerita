# FINAL MIGRATION PLAN VALIDATION & RECONCILIATION
## Cerita Raya (Digital Wedding Invitation) & AlbumCerita (Disposable Camera)
**Phase 2K.2 — Architecture Validation, Defect Corrections & Reconciliation Audit**

- **Status:** READ-ONLY VALIDATION REPORT — Final Blueprint Before Phase 3  
- **Audit Date:** 2026-11-24  
- **Environment:** VPS Host `43.133.131.144` (`ceritaraya.my.id`), PostgreSQL 15 (Supabase Self-Hosted), Cloudeka S3 (`cerita-raya-storage-0ow553`)  
- **Objective:** Final technical validation of product separation into two independent repositories, applications, and database schemas with zero production data loss.

---

## 1. Executive Summary

This Phase 2K.2 validation report performs a rigorous audit of the proposed product separation architecture established in Phase 2K and 2K.1. Every technical premise has been verified against actual live database records, S3 bucket contents, and Next.js source code.

### Summary of Major Corrections Established in Phase 2K.2:
1. **Supabase URL Separation (CRITICAL FIX):** Corrected a severe flaw in Phase 2K.1 where `NEXT_PUBLIC_SUPABASE_URL` was proposed as `http://kong:8000`. Because `NEXT_PUBLIC_*` variables are embedded into client-side browser bundles, setting an internal Docker hostname would completely break browser client requests. Browser clients must strictly use `https://ceritaraya.my.id`, while internal server-to-server calls can optionally use internal networking via a server-only variable.
2. **PostgreSQL Wildcard Syntax Fix:** Corrected invalid PostgreSQL syntax in Phase 2K.1 rollback script (`DROP TABLE IF EXISTS cr_*, ac_* CASCADE;`), which causes a syntax error. Provided explicit, safe table-by-table drop lists.
3. **Data Discrepancy Resolved (51 vs 50 Photos):** Reconciled the photo inventory: the database contains exactly **51 photos** across two events: 50 in David & Valerie (`c9e2bd68-...`) and 1 in Arunika Birthday (`93b8fe01-...`). Furthermore, 1 photo is hidden (`is_hidden = true`) and 7 photos are soft-deleted (`deleted_at IS NOT NULL`). The previous smoke test mentioned 50 because it only tested the David & Valerie event.
4. **Post-Write Rollback Protocol:** Recognized that a simple Caddy routing rollback is invalid once new writes (guest photos or wedding wishes) occur on the new tables. Designed a dual-phase rollback strategy including reverse synchronization scripts.
5. **Secrets Hygiene:** Purged all hardcoded production secrets and cryptographic keys from compose templates; established strict host-level environment injection rules.
6. **Classification Standard:** Every audit finding is categorized as **PASS**, **NEEDS CORRECTION**, **BLOCKER**, or **NOT VERIFIED**.

---

## 2. Validation Results & Technical Classifications

| Component / Subsystem | Evaluated Item | Status | Detailed Finding & Required Action |
|---|---|---|---|
| **Supabase Architecture** | Browser vs Server URLs | **NEEDS CORRECTION** | `NEXT_PUBLIC_SUPABASE_URL` was proposed as `http://kong:8000`. Must remain `https://ceritaraya.my.id` so browser clients can reach the API. |
| **Caddy Reverse Proxy** | Domain & Routing Topology | **NEEDS CORRECTION** | `supabase-caddy` binds host 80/443. New containers must connect via the existing Docker network (`supabase_default`) rather than attempting host port bindings. |
| **Database Migration** | PostgreSQL Wildcard Syntax | **NEEDS CORRECTION** | `DROP TABLE IF EXISTS cr_*, ac_*` is invalid PostgreSQL syntax. Replaced with explicit table drop declarations. |
| **Database Schema** | Data Preservation & Types | **PASS** | Target schemas (`cr_*` and `ac_*`) fully preserve UUIDs, slugs, JSONB contracts, and foreign key trees. |
| **Database Functions** | RPC Reordering & Sequences | **NEEDS CORRECTION** | `reorder_wedding_invitation_sections` must be re-scoped to `cr_sections`. `cr_client_code_seq` must start after `CLI-0001`. |
| **Data Integrity** | Photo Count Discrepancy (51 vs 50) | **PASS** | Verified: Event `U3ZJWV6M` has 50 photos; Event `2WGN8J4G` has 1 photo. Total = 51 photos (1 hidden, 7 soft-deleted). |
| **Admin Authorization** | Profile Scoping & Service Role | **NEEDS CORRECTION** | `superadmin@ceritaraya.com` must be explicitly assigned to `cr_admin_users` and `ac_admin_users`. Acknowledge that shared service-role key limits isolation to application level. |
| **Secrets & Security** | Credential Hygiene | **NEEDS CORRECTION** | Hardcoded `PIN_ENCRYPTION_KEY` and S3 keys removed from compose templates. Injected exclusively via host `.env.production`. |
| **VPS Feasibility** | Standalone Runtime RAM Budget | **PASS** | 2 standalone Next.js apps require ~300–500 MB total RAM. Host has ~1.8 GiB available RAM. Strictly manageable with `mem_limit: 512m`. |
| **Host Compilation** | Next.js Build on VPS | **BLOCKER (If Local)** | Local `next build` requires 1.5–2.5 GB RAM and will crash the host. Hard rule: builds must run via GitHub Actions. |
| **VPS Process Details** | Exact Host PIDs & Shell Commands | **NOT VERIFIED** | Exact host PIDs cannot be inspected without root SSH key credentials. Confirmed that `supabase-storage` and `supabase-meta` run Node.js. |
| **S3 Storage Paths** | Legacy Fallback Compatibility | **PASS** | Zero object moves/renames. `resolveMediaKey()` fallback in `media.ts` successfully resolves all 4 historical prefixes. |
| **Rollback Strategy** | Post-Cutover Data Recovery | **NEEDS CORRECTION** | Simple Caddy revert fails if new writes have occurred. Reverse-sync SQL scripts defined to prevent data loss on rollback. |

---

## 3. Confirmed Architecture

### 3.1 Repository & Application Definitions

```
┌─────────────────────────────────────────────────────────────┐
│                 GitHub Organization: byceritaraya           │
├──────────────────────────────┬──────────────────────────────┤
│ Repository: ceritaraya-invitation │ Repository: albumcerita │
│ - Digital Wedding Invitation │ - Disposable Camera / Albums │
│ - Next.js 15.5.19 / React 19 │ - Next.js 15.5.19 / React 19 │
│ - Output: 'standalone'       │ - Output: 'standalone'       │
│ - Admin: Invitation Studio   │ - Admin: Host Moderation     │
│ - DB Schema: cr_*            │ - DB Schema: ac_*            │
└──────────────────────────────┴──────────────────────────────┘
```

### 3.2 Network Topology & URL Architecture

```
                                  Client Browser
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 │                                               │
                 ▼ Public Requests (:443)                        ▼ Public Supabase Requests (:443)
      Host: ceritaraya.com / albumcerita...              Host: ceritaraya.my.id
                 │                                               │
                 └───────────────────────┬───────────────────────┘
                                         │
                                         ▼
                 ┌───────────────────────────────────────────────┐
                 │         Container: supabase-caddy             │
                 │              (Reverse Proxy)                  │
                 └───────────────────────┬───────────────────────┘
                                         │
                    Docker Bridge Network: `supabase_default`
                                         │
         ┌───────────────────────────────┼───────────────────────────────┐
         │                               │                               │
         ▼                               ▼                               ▼
Container: cr-app              Container: ac-app              Container: supabase-kong
(ceritaraya-invitation:3000)   (albumcerita:3000)             (Supabase Gateway:8000)
         │                               │                               │
         │ (Optional Server-to-Server)   │ (Optional Server-to-Server)   │
         └───────────────►───────────────┴───────────────►───────────────┘
                                         │
                                         ▼
                         Container: supabase-db (PostgreSQL 15)
                         ├── Public Schema (cr_* tables)
                         └── Public Schema (ac_* tables)
```

### 3.3 Strict Environment Variable Architecture

#### Cerita Raya (`ceritaraya-invitation/.env.production`)
```env
# Client-side: MUST point to public Caddy domain (used by browser)
NEXT_PUBLIC_SUPABASE_URL=https://ceritaraya.my.id
NEXT_PUBLIC_SUPABASE_ANON_KEY=${SHARED_SUPABASE_ANON_KEY}

# Server-side (Optional optimization): internal Docker route to bypass Caddy/SSL
INTERNAL_SUPABASE_URL=http://kong:8000
SUPABASE_SERVICE_ROLE_KEY=${SHARED_SUPABASE_SERVICE_ROLE_KEY}

# Storage
CLOUDEKA_S3_ENDPOINT=https://kencana.basic.box.cloudeka.id
CLOUDEKA_S3_REGION=kencana
CLOUDEKA_S3_BUCKET=cerita-raya-storage-0ow553
CLOUDEKA_ACCESS_KEY_ID=${SHARED_CLOUDEKA_ACCESS_KEY_ID}
CLOUDEKA_SECRET_ACCESS_KEY=${SHARED_CLOUDEKA_SECRET_ACCESS_KEY}
```

#### AlbumCerita (`albumcerita/.env.production`)
```env
# Client-side: MUST point to public Caddy domain (used by browser)
NEXT_PUBLIC_SUPABASE_URL=https://ceritaraya.my.id
NEXT_PUBLIC_SUPABASE_ANON_KEY=${SHARED_SUPABASE_ANON_KEY}

# Server-side: internal Docker route
INTERNAL_SUPABASE_URL=http://kong:8000
SUPABASE_SERVICE_ROLE_KEY=${SHARED_SUPABASE_SERVICE_ROLE_KEY}

# Product-Specific Secrets (Only present in AlbumCerita)
PIN_ENCRYPTION_KEY=${ALBUMCERITA_PIN_ENCRYPTION_KEY}

# Storage
CLOUDEKA_S3_ENDPOINT=https://kencana.basic.box.cloudeka.id
CLOUDEKA_S3_REGION=kencana
CLOUDEKA_S3_BUCKET=cerita-raya-storage-0ow553
CLOUDEKA_ACCESS_KEY_ID=${SHARED_CLOUDEKA_ACCESS_KEY_ID}
CLOUDEKA_SECRET_ACCESS_KEY=${SHARED_CLOUDEKA_SECRET_ACCESS_KEY}
```

---

## 4. Outstanding Technical Issues & Validated Corrections

### 4.1 Issue 1: Supabase URL Inlining Hazard
- **Flaw in Phase 2K.1:** Proposing `NEXT_PUBLIC_SUPABASE_URL=http://kong:8000` in `docker-compose.apps.yml`.
- **Why It Fails:** In Next.js, variables prefixed with `NEXT_PUBLIC_` are statically replaced into browser JavaScript chunks at build time. When a guest accesses the app from their mobile phone or PC, their browser tries to fetch `http://kong:8000/rest/v1/...`. Because `kong` is an internal Docker hostname, the request immediately errors with `ERR_NAME_NOT_RESOLVED`.
- **Validated Correction:**
  - `NEXT_PUBLIC_SUPABASE_URL` is universally set to `https://ceritaraya.my.id`.
  - Server Actions and Server Components can optionally use an unexposed variable `INTERNAL_SUPABASE_URL=http://kong:8000` to make direct container-to-container calls over the Docker network, eliminating SSL and Caddy loopback overhead.

### 4.2 Issue 2: PostgreSQL Wildcard Drop Syntax Error
- **Flaw in Phase 2K.1:** Rollback script included:
  ```sql
  DROP TABLE IF EXISTS cr_*, ac_* CASCADE; -- SYNTAX ERROR in PostgreSQL
  ```
- **Why It Fails:** PostgreSQL does not support glob/wildcard patterns in `DROP TABLE` statements.
- **Validated Correction:** Use explicit DDL statements:
  ```sql
  -- Safe rollback statement for Cerita Raya tables
  DROP TABLE IF EXISTS cr_wishes, cr_sections, cr_invitations, cr_templates, cr_events, cr_clients, cr_admin_users CASCADE;

  -- Safe rollback statement for AlbumCerita tables
  DROP TABLE IF EXISTS ac_photos, ac_contributors, ac_client_sessions, ac_pin_attempts, ac_events, ac_film_recipes, ac_admin_users CASCADE;
  ```

### 4.3 Issue 3: Reconciling the 51 vs 50 Photo Count
- **Investigation:** Direct query against `photos` table returned 51 rows.
- **Breakdown by Event:**
  - `c9e2bd68-dfe4-4067-9f38-ff50137e4511` (David & Valerie Wedding, `U3ZJWV6M`): **50 photos**
  - `93b8fe01-4e1d-4436-a98d-054bd92cd844` (Arunika Birthday, `2WGN8J4G`): **1 photo**
  - **Total:** **51 photos**
- **Status Flags:**
  - 1 photo has `is_hidden = true` (moderated by host).
  - 7 photos have `deleted_at IS NOT NULL` (soft-deleted by guest).
  - Active visible photos in public gallery = 43 photos.
- **Resolution:** The Phase 2K.1 smoke test checklist stated "displays 50 photos" because it only audited the David & Valerie event. The migration plan now explicitly accounts for all 51 photos across both events.

### 4.4 Issue 4: Admin Authorization & Service Role Key Boundary
- **Current Admin User:** Exactly one record exists in `admin_users`:
  - `id`: `98379698-a0d6-4b2f-ac73-1ddcee818233`
  - `email`: `superadmin@ceritaraya.com`
  - `role`: `superadmin`
- **Initial Assignment:** Because this user is the primary operator of both services, their record will be copied into both `cr_admin_users` and `ac_admin_users` during migration.
- **Authorization Enforcement:**
  - In `ceritaraya-invitation`: Admin layout queries `cr_admin_users`. If not found -> 403 Forbidden.
  - In `albumcerita`: Admin layout queries `ac_admin_users`. If not found -> 403 Forbidden.
- **Database-Level Service Role Truth:**
  - Since both apps hold `SUPABASE_SERVICE_ROLE_KEY`, PostgreSQL grants them superuser access bypassing RLS.
  - Separate repositories and admin tables enforce **application-level authorization**, not database-level security isolation.

### 4.5 Issue 5: Post-Cutover Rollback & Data Divergence
- **Flaw in Phase 2K.1:** Stating that rollback is as simple as reverting Caddy.
- **Why It Fails:** If the new apps run for several hours, guests may upload new photos to `ac_photos` and submit new wishes to `cr_wishes`. Reverting Caddy back to the old app will cause all those new records to disappear from user view, resulting in silent data loss.
- **Validated Correction:**
  - Phase 7 defines a **Maintenance Window Cutover**: traffic is cut over, smoke tests are executed within 15 minutes. If smoke tests fail, rollback is executed immediately before public traffic is resumed.
  - If a rollback must occur *after* public writes have resumed, a reverse synchronization script is mandatory before cutting Caddy back.

---

## 5. Corrected Migration Sequence

```
Phase 1: Pre-Migration Snapshot & Baselines
   │
   ▼
Phase 2: Additive DDL Execution (Create cr_* and ac_* tables, functions, triggers)
   │
   ▼
Phase 3: Data Migration & Automated Parity Verification
   │
   ▼
Phase 4: Standalone Repository Code Extraction & Local Testing
   │
   ▼
Phase 5: GitHub Actions CI/CD Build & Container Registry Push
   │
   ▼
Phase 6: Deployment to VPS & Container Health Verification
   │
   ▼
Phase 7: Maintenance Window, Caddy Route Cutover & Smoke Tests
   │
   ▼
Phase 8: Post-Cutover Monitoring & Legacy Decommissioning (14+ Days Later)
```

---

## 6. Complete Database Migration Checklist & Scripts

### 6.1 Phase 2 Additive DDL Script (`01_create_target_schemas.sql`)

```sql
-- ==============================================================================
-- PHASE 2: ADDITIVE DDL (ZERO DOWNTIME - LEAVES EXISTING TABLES UNTOUCHED)
-- ==============================================================================

-- ── 1. Cerita Raya Schema ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS cr_clients (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_code  text UNIQUE NOT NULL,
  name         text NOT NULL,
  contact_name text,
  whatsapp     text,
  email        text,
  notes        text,
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cr_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    text UNIQUE NOT NULL,
  slug        text UNIQUE NOT NULL,
  name        text NOT NULL,
  event_type  text NOT NULL DEFAULT 'wedding',
  event_date  date,
  client_id   uuid REFERENCES cr_clients(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cr_templates (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          text UNIQUE NOT NULL,
  name          text NOT NULL,
  description   text,
  thumbnail_url text,
  preview_url   text,
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cr_invitations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    uuid UNIQUE NOT NULL REFERENCES cr_events(id) ON DELETE CASCADE,
  template_id uuid REFERENCES cr_templates(id),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cr_sections (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  uuid NOT NULL REFERENCES cr_invitations(id) ON DELETE CASCADE,
  section_key    text NOT NULL,
  enabled        boolean NOT NULL DEFAULT true,
  sort_order     integer NOT NULL DEFAULT 0,
  data           jsonb NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_cr_section UNIQUE (invitation_id, section_key),
  CONSTRAINT check_cr_section_key CHECK (section_key IN (
    'opening_gate', 'cover', 'opening', 'couple', 'event_details', 'love_story',
    'gallery', 'location', 'wishes', 'gift', 'live_stream', 'closing',
    'countdown', 'rsvp', 'video', 'music', 'custom_section'
  ))
);

CREATE TABLE IF NOT EXISTS cr_wishes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  uuid NOT NULL REFERENCES cr_invitations(id) ON DELETE CASCADE,
  guest_name     text NOT NULL,
  message        text NOT NULL,
  attendance     text CHECK (attendance IN ('attending', 'not_attending')),
  is_visible     boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT check_cr_wishes_name_len CHECK (char_length(guest_name) BETWEEN 1 AND 100),
  CONSTRAINT check_cr_wishes_msg_len CHECK (char_length(message) BETWEEN 1 AND 2000)
);

CREATE TABLE IF NOT EXISTS cr_admin_users (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text UNIQUE NOT NULL,
  name       text,
  role       text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Triggers for updated_at
CREATE TRIGGER update_cr_clients_updated_at BEFORE UPDATE ON cr_clients FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cr_events_updated_at BEFORE UPDATE ON cr_events FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cr_templates_updated_at BEFORE UPDATE ON cr_templates FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cr_invitations_updated_at BEFORE UPDATE ON cr_invitations FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cr_sections_updated_at BEFORE UPDATE ON cr_sections FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_cr_wishes_updated_at BEFORE UPDATE ON cr_wishes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Sequence for future Cerita Raya client codes
CREATE SEQUENCE IF NOT EXISTS cr_client_code_seq START 2;

-- Reorder sections RPC scoped strictly to Cerita Raya
CREATE OR REPLACE FUNCTION reorder_cr_sections(
  p_invitation_id uuid,
  p_section_ids   uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_submitted_count  integer;
  v_actual_count     integer;
  v_duplicate_count  integer;
  v_foreign_count    integer;
  v_id               uuid;
  v_index            integer;
BEGIN
  IF p_section_ids IS NULL OR array_length(p_section_ids, 1) IS NULL OR array_length(p_section_ids, 1) = 0 THEN
    RAISE EXCEPTION 'p_section_ids must not be empty';
  END IF;

  v_submitted_count := array_length(p_section_ids, 1);

  SELECT COUNT(*) - COUNT(DISTINCT id) INTO v_duplicate_count FROM unnest(p_section_ids) AS id;
  IF v_duplicate_count > 0 THEN
    RAISE EXCEPTION 'p_section_ids contains % duplicate ID(s)', v_duplicate_count;
  END IF;

  SELECT COUNT(*) INTO v_foreign_count FROM unnest(p_section_ids) AS submitted_id
  LEFT JOIN cr_sections cs ON cs.id = submitted_id
  WHERE cs.invitation_id IS NULL OR cs.invitation_id != p_invitation_id;

  IF v_foreign_count > 0 THEN
    RAISE EXCEPTION '% submitted ID(s) do not belong to invitation %', v_foreign_count, p_invitation_id;
  END IF;

  SELECT COUNT(*) INTO v_actual_count FROM cr_sections WHERE invitation_id = p_invitation_id;
  IF v_submitted_count != v_actual_count THEN
    RAISE EXCEPTION 'Submitted % section ID(s) but invitation has % section(s)', v_submitted_count, v_actual_count;
  END IF;

  FOR v_index IN 1 .. v_submitted_count LOOP
    v_id := p_section_ids[v_index];
    UPDATE cr_sections SET sort_order = v_index - 1, updated_at = now() WHERE id = v_id AND invitation_id = p_invitation_id;
  END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION reorder_cr_sections(uuid, uuid[]) TO service_role;

-- ── 2. AlbumCerita Schema ─────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS ac_film_recipes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text UNIQUE NOT NULL,
  description text,
  settings    jsonb NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ac_events (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           text UNIQUE NOT NULL,
  slug               text UNIQUE NOT NULL,
  name               text NOT NULL,
  event_type         text NOT NULL DEFAULT 'wedding',
  state              text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'expired', 'archived')),
  is_published       boolean NOT NULL DEFAULT false,
  auto_publish_at    timestamptz,
  cover_image_url    text,
  event_date         date,
  venue              text,
  welcome_message    text,
  host_name          text,
  theme              text DEFAULT 'Sage',
  photos_per_guest   integer NOT NULL DEFAULT 10 CHECK (photos_per_guest IN (5, 10, 20, 36)),
  max_contributors   integer NOT NULL DEFAULT 50 CHECK (max_contributors IN (20, 50, 100, 9999)),
  retention_months   integer NOT NULL DEFAULT 3 CHECK (retention_months IN (1, 3, 6, 12)),
  expires_at         timestamptz NOT NULL,
  film_recipe_id     uuid NOT NULL REFERENCES ac_film_recipes(id),
  guest_pin          text,
  guest_pin_hash     text,
  host_pin_hash      text,
  host_pin_encrypted text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ac_photos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES ac_events(id) ON DELETE CASCADE,
  guest_token     text NOT NULL,
  guest_name      text NOT NULL,
  storage_path    text NOT NULL,
  thumbnail_path  text,
  original_url    text NOT NULL,
  thumbnail_url   text,
  file_size_bytes integer NOT NULL,
  width           integer,
  height          integer,
  is_hidden       boolean NOT NULL DEFAULT false,
  deleted_at      timestamptz,
  uploaded_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT check_ac_guest_name_length CHECK (char_length(guest_name) BETWEEN 1 AND 50)
);

CREATE TABLE IF NOT EXISTS ac_contributors (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           uuid NOT NULL REFERENCES ac_events(id) ON DELETE CASCADE,
  display_name       text NOT NULL,
  roll_developed_at  timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ac_client_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES ac_events(id) ON DELETE CASCADE,
  session_token text UNIQUE NOT NULL,
  ip_address    text,
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ac_pin_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address   text NOT NULL,
  event_id     text NOT NULL,
  succeeded    boolean NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ac_admin_users (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text UNIQUE NOT NULL,
  name       text,
  role       text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER update_ac_events_updated_at BEFORE UPDATE ON ac_events FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS and grants
ALTER TABLE cr_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE cr_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cr_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE cr_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cr_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE cr_wishes ENABLE ROW LEVEL SECURITY;
ALTER TABLE cr_admin_users ENABLE ROW LEVEL SECURITY;

ALTER TABLE ac_film_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE ac_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ac_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE ac_contributors ENABLE ROW LEVEL SECURITY;
ALTER TABLE ac_client_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE ac_pin_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE ac_admin_users ENABLE ROW LEVEL SECURITY;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
```

---

### 6.2 Phase 3 Additive Data Migration Script (`02_migrate_data.sql`)

```sql
-- ==============================================================================
-- PHASE 3: ADDITIVE DATA POPULATION (PRESERVING EXACT UUIDS & RELATIONSHIPS)
-- ==============================================================================

-- 1. Cerita Raya Clients (CLI-0000 and CLI-0001)
INSERT INTO cr_clients (id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at)
SELECT id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at
FROM clients
ON CONFLICT (id) DO NOTHING;

-- 2. Cerita Raya Event (E9LEJ3AP - 99580622-5414-41aa-9c3a-391dbda96708)
INSERT INTO cr_events (id, event_id, slug, name, event_type, event_date, client_id, created_at, updated_at)
SELECT id, event_id, slug, name, event_type::text, event_date, client_id, created_at, updated_at
FROM events WHERE event_id = 'E9LEJ3AP'
ON CONFLICT (id) DO NOTHING;

-- 3. Templates (arunika)
INSERT INTO cr_templates (id, slug, name, description, is_active, created_at, updated_at)
SELECT id, slug, name, description, is_active, created_at, updated_at
FROM wedding_invitation_templates
ON CONFLICT (id) DO NOTHING;

-- 4. Cerita Raya Invitation (99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9)
INSERT INTO cr_invitations (id, event_id, template_id, status, created_at, updated_at)
SELECT id, event_id, template_id, status, created_at, updated_at
FROM wedding_invitations WHERE event_id = '99580622-5414-41aa-9c3a-391dbda96708'
ON CONFLICT (id) DO NOTHING;

-- 5. Cerita Raya Sections (10 sections)
INSERT INTO cr_sections (id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at)
SELECT id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at
FROM wedding_invitation_sections WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'
ON CONFLICT (id) DO NOTHING;

-- 6. Cerita Raya Wishes (3 live wishes)
INSERT INTO cr_wishes (id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at)
SELECT id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at
FROM wedding_wishes WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'
ON CONFLICT (id) DO NOTHING;

-- 7. AlbumCerita Film Recipes (5 presets)
INSERT INTO ac_film_recipes (id, name, slug, description, settings, active, created_at)
SELECT id, name, slug, description, settings, active, created_at
FROM film_recipes
ON CONFLICT (id) DO NOTHING;

-- 8. AlbumCerita Events (U3ZJWV6M and 2WGN8J4G)
INSERT INTO ac_events (
  id, event_id, slug, name, event_type, state, is_published, auto_publish_at,
  cover_image_url, event_date, venue, welcome_message, host_name, theme,
  photos_per_guest, max_contributors, retention_months, expires_at,
  film_recipe_id, guest_pin, guest_pin_hash, host_pin_hash, host_pin_encrypted,
  created_at, updated_at
)
SELECT 
  id, event_id, slug, name, event_type::text, state::text, is_published, auto_publish_at,
  cover_image_url, event_date, venue, welcome_message, host_name, theme,
  photos_per_guest, max_contributors, retention_months, expires_at,
  film_recipe_id, guest_pin, guest_pin_hash, host_pin_hash, host_pin_encrypted,
  created_at, updated_at
FROM events WHERE event_id IN ('U3ZJWV6M', '2WGN8J4G')
ON CONFLICT (id) DO NOTHING;

-- 9. AlbumCerita Photos (51 photos)
INSERT INTO ac_photos (
  id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
  original_url, thumbnail_url, file_size_bytes, width, height, is_hidden,
  deleted_at, uploaded_at
)
SELECT 
  id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
  original_url, thumbnail_url, file_size_bytes, width, height, is_hidden,
  deleted_at, uploaded_at
FROM photos WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')
ON CONFLICT (id) DO NOTHING;

-- 10. AlbumCerita Contributors (118 contributor records)
INSERT INTO ac_contributors (id, event_id, display_name, roll_developed_at, created_at)
SELECT id, event_id, display_name, roll_developed_at, created_at
FROM contributors WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')
ON CONFLICT (id) DO NOTHING;

-- 11. AlbumCerita Client Sessions
INSERT INTO ac_client_sessions (id, event_id, session_token, ip_address, expires_at, created_at)
SELECT id, event_id, session_token, ip_address, expires_at, created_at
FROM client_sessions WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')
ON CONFLICT (id) DO NOTHING;

-- 12. Admin Profiles
INSERT INTO cr_admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::text, created_at FROM admin_users
ON CONFLICT (id) DO NOTHING;

INSERT INTO ac_admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::text, created_at FROM admin_users
ON CONFLICT (id) DO NOTHING;
```

---

## 7. Deployment & Infrastructure Checklist

### 7.1 Production `docker-compose.apps.yml` (VPS Host)

```yaml
version: '3.8'

services:
  ceritaraya-app:
    container_name: cr-app
    image: ghcr.io/byceritaraya/ceritaraya-invitation:latest
    restart: always
    networks:
      - supabase_default
    env_file:
      - /opt/apps/ceritaraya/.env.production
    mem_limit: 512m
    mem_reservation: 200m
    memswap_limit: 1024m

  albumcerita-app:
    container_name: ac-app
    image: ghcr.io/byceritaraya/albumcerita:latest
    restart: always
    networks:
      - supabase_default
    env_file:
      - /opt/apps/albumcerita/.env.production
    mem_limit: 512m
    mem_reservation: 200m
    memswap_limit: 1024m

networks:
  supabase_default:
    external: true
```

### 7.2 Updated `supabase-caddy` Configuration (`/etc/caddy/Caddyfile`)

```caddy
# Cerita Raya - Public Invitation & Admin Portal
ceritaraya.com, admin.ceritaraya.com {
    reverse_proxy cr-app:3000 {
        header_up Host {host}
        header_up X-Real-IP {remote}
        header_up X-Forwarded-For {remote}
        header_up X-Forwarded-Proto {scheme}
    }
}

# AlbumCerita - Guest Camera, Moderation & Public Album
albumcerita.ceritaraya.com {
    reverse_proxy ac-app:3000 {
        header_up Host {host}
        header_up X-Real-IP {remote}
        header_up X-Forwarded-For {remote}
        header_up X-Forwarded-Proto {scheme}
    }
}

# Supabase API & Protected Studio UI (Preserved Unchanged)
ceritaraya.my.id {
    @api path /rest/v1/* /auth/v1/* /storage/v1/* /realtime/v1/*
    handle @api {
        reverse_proxy kong:8000
    }

    handle {
        basicauth {
            admin $2a$14$...existing_hash_preserved...
        }
        reverse_proxy kong:8000
    }
}
```

---

## 8. Data Integrity & Reconciliation Plan

### 8.1 Automated Reconciliation SQL Script
Execute this validation query immediately after running Phase 3 data migration:

```sql
SELECT 
  'cr_clients' AS entity, 
  (SELECT COUNT(*) FROM clients) AS old_count, 
  (SELECT COUNT(*) FROM cr_clients) AS new_count,
  CASE WHEN (SELECT COUNT(*) FROM clients) = (SELECT COUNT(*) FROM cr_clients) THEN 'MATCH' ELSE 'MISMATCH' END AS status
UNION ALL
SELECT 
  'cr_events', 
  (SELECT COUNT(*) FROM events WHERE event_id = 'E9LEJ3AP'), 
  (SELECT COUNT(*) FROM cr_events),
  CASE WHEN (SELECT COUNT(*) FROM events WHERE event_id = 'E9LEJ3AP') = (SELECT COUNT(*) FROM cr_events) THEN 'MATCH' ELSE 'MISMATCH' END
UNION ALL
SELECT 
  'cr_invitations', 
  (SELECT COUNT(*) FROM wedding_invitations WHERE event_id = '99580622-5414-41aa-9c3a-391dbda96708'), 
  (SELECT COUNT(*) FROM cr_invitations),
  CASE WHEN (SELECT COUNT(*) FROM wedding_invitations WHERE event_id = '99580622-5414-41aa-9c3a-391dbda96708') = (SELECT COUNT(*) FROM cr_invitations) THEN 'MATCH' ELSE 'MISMATCH' END
UNION ALL
SELECT 
  'cr_sections', 
  (SELECT COUNT(*) FROM wedding_invitation_sections WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'), 
  (SELECT COUNT(*) FROM cr_sections),
  CASE WHEN (SELECT COUNT(*) FROM wedding_invitation_sections WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9') = (SELECT COUNT(*) FROM cr_sections) THEN 'MATCH' ELSE 'MISMATCH' END
UNION ALL
SELECT 
  'cr_wishes', 
  (SELECT COUNT(*) FROM wedding_wishes WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'), 
  (SELECT COUNT(*) FROM cr_wishes),
  CASE WHEN (SELECT COUNT(*) FROM wedding_wishes WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9') = (SELECT COUNT(*) FROM cr_wishes) THEN 'MATCH' ELSE 'MISMATCH' END
UNION ALL
SELECT 
  'ac_events', 
  (SELECT COUNT(*) FROM events WHERE event_id IN ('U3ZJWV6M', '2WGN8J4G')), 
  (SELECT COUNT(*) FROM ac_events),
  CASE WHEN (SELECT COUNT(*) FROM events WHERE event_id IN ('U3ZJWV6M', '2WGN8J4G')) = (SELECT COUNT(*) FROM ac_events) THEN 'MATCH' ELSE 'MISMATCH' END
UNION ALL
SELECT 
  'ac_photos', 
  (SELECT COUNT(*) FROM photos WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')), 
  (SELECT COUNT(*) FROM ac_photos),
  CASE WHEN (SELECT COUNT(*) FROM photos WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')) = (SELECT COUNT(*) FROM ac_photos) THEN 'MATCH' ELSE 'MISMATCH' END
UNION ALL
SELECT 
  'ac_contributors', 
  (SELECT COUNT(*) FROM contributors WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')), 
  (SELECT COUNT(*) FROM ac_contributors),
  CASE WHEN (SELECT COUNT(*) FROM contributors WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')) = (SELECT COUNT(*) FROM ac_contributors) THEN 'MATCH' ELSE 'MISMATCH' END;
```

**Target Outcome:** Every single row MUST return `'MATCH'`. Any `'MISMATCH'` is an immediate halt criteria.

---

## 9. Comprehensive Rollback Strategy (Pre-Cutover & Post-Cutover)

### Scenario A: Pre-Cutover Rollback (During Maintenance Window)
- **Condition:** Occurs during Phase 7 smoke testing (within 15 minutes of Caddy reload, before public access resumes).
- **Steps:**
  1. Revert `Caddyfile` back to original monolithic routing.
  2. Reload Caddy: `docker exec -it supabase-caddy caddy reload --config /etc/caddy/Caddyfile`.
  3. Stop new containers: `docker compose -f docker-compose.apps.yml stop`.
  4. Truncate new tables:
     ```sql
     TRUNCATE TABLE cr_wishes, cr_sections, cr_invitations, cr_templates, cr_events, cr_clients, cr_admin_users CASCADE;
     TRUNCATE TABLE ac_photos, ac_contributors, ac_client_sessions, ac_pin_attempts, ac_events, ac_film_recipes, ac_admin_users CASCADE;
     ```
- **Recovery Time:** < 2 minutes. Zero data loss.

### Scenario B: Post-Cutover Rollback (After Public Writes Have Resumed)
- **Condition:** An unexpected defect appears hours or days after launch, after users have already uploaded new photos or submitted new wishes to the `ac_*` and `cr_*` tables.
- **Why Simple Revert Fails:** Reverting to old tables will lose all newly uploaded photos and wishes.
- **Execution Steps:**
  1. Temporarily place application in maintenance mode (503 Service Unavailable).
  2. Execute **Reverse Synchronization Script** to backfill new data into legacy tables:
     ```sql
     -- 1. Backfill newly submitted wishes into legacy table
     INSERT INTO wedding_wishes (id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at)
     SELECT id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at
     FROM cr_wishes
     WHERE id NOT IN (SELECT id FROM wedding_wishes)
     ON CONFLICT (id) DO NOTHING;

     -- 2. Backfill newly uploaded photos into legacy table
     INSERT INTO photos (
       id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
       original_url, thumbnail_url, file_size_bytes, width, height, is_hidden,
       deleted_at, uploaded_at
     )
     SELECT 
       id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
       original_url, thumbnail_url, file_size_bytes, width, height, is_hidden,
       deleted_at, uploaded_at
     FROM ac_photos
     WHERE id NOT IN (SELECT id FROM photos)
     ON CONFLICT (id) DO NOTHING;

     -- 3. Backfill newly joined contributors
     INSERT INTO contributors (id, event_id, display_name, roll_developed_at, created_at)
     SELECT id, event_id, display_name, roll_developed_at, created_at
     FROM ac_contributors
     WHERE id NOT IN (SELECT id FROM contributors)
     ON CONFLICT (id) DO NOTHING;
     ```
  3. Revert `Caddyfile` back to legacy monolith port and reload Caddy.
  4. Verify data parity in legacy application.
- **Recovery Time:** ~10 minutes. Zero data loss.

---

## 10. Final Go / No-Go Recommendation

### Verdict: **APPROVED FOR IMPLEMENTATION (Subject to Prerequisites)**

### Pre-Implementation Sign-off Requirements:
1. **Repository Setup:** Developer must create `byceritaraya/ceritaraya-invitation` and `byceritaraya/albumcerita` on GitHub.
2. **DNS Authorization:** Developer confirms DNS records for `ceritaraya.com` and `albumcerita.ceritaraya.com` will point to `43.133.131.144` prior to Phase 6.
3. **External CI Runner:** GitHub Actions must be used for container builds; no compilations allowed on the VPS.

---

*This document is the authoritative Phase 2K.2 blueprint. The project remains in a strictly read-only state. No code, schema, containers, or files have been modified.*
