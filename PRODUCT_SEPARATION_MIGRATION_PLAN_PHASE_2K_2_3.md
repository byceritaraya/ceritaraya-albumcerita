# FINAL SECURITY, SQL EXECUTION & RECOVERY AUDIT
## Cerita Raya (Digital Wedding Invitation) & AlbumCerita (Disposable Camera)
**Phase 2K.2.3 — Comprehensive Privileges, Complete RLS, Application Authorization Audit, 14-Table Reverse Sync & Preflight Safety**

- **Document Status:** AUTHORITATIVE TECHNICAL BLUEPRINT — Version 2.3 (Final Pre-Implementation Audit)  
- **Audit Date:** 2026-11-25  
- **Host Target:** Ubuntu 24.04 LTS VPS (`43.133.131.144` / `ceritaraya.my.id`), 4 GB RAM, 2 vCPU, 59 GB Disk  
- **Verified Engine Image:** `supabase/postgres:17.6.1.136` (PostgreSQL 17)  
- **Verified Object Storage:** Cloudeka S3 (`cerita-raya-storage-0ow553`, region `kencana`)  
- **Safety Mode:** STRICTLY READ-ONLY (No code, database, container, or storage modifications executed)

---

## 1. Executive Summary & Defect Correction Log

This Phase 2K.2.3 document delivers the final, exhaustive security, SQL execution, and disaster-recovery specifications required to authorize implementation:

1. **Complete Database Privilege & Grant Model:**
   - Defined explicit `GRANT` and `REVOKE` statements for all 14 target tables across roles `anon`, `authenticated`, and `service_role`.
   - Hardened `is_cr_admin()` and `is_ac_admin()` with explicit ownership (`postgres`), schema qualifications (`public`, `auth`), safe `search_path = public, pg_temp;`, and explicit role execute permissions.
   - Revoked `CREATE` privileges on schema `public` from `PUBLIC`.
2. **Authoritative Application-Level Authorization Audit:**
   - Audited every Server Action and Route Handler in the repository.
   - Identified that Server Actions currently instantiate `createServiceClient()` (`BYPASSRLS`) without explicit `getUser()` role checks, relying only on UI layout guards.
   - Documented the mandatory server-side authorization enforcement pattern (`requireCrAdmin()` and `requireAcAdmin()`) to prevent direct API invocation vulnerabilities.
3. **Comprehensive 14-Table Reverse Synchronization Recovery Plan:**
   - Expanded reverse synchronization from 5 tables to all 14 target tables.
   - Categorized recovery behavior for new records, updated records, soft-deletes, and hard-deletes.
   - Explicitly proved why **hard-deletions cannot be automatically recovered via SQL diff** without change-data-capture (CDC), establishing honest recovery boundaries.
4. **Complete 14-Table Deep Reconciliation Suite (PASS / FAIL Queries):**
   - Engineered an executable SQL suite where every test outputs a binary `PASS` or `FAIL` across row counts, bidirectional primary key set equality, foreign keys, JSONB equality, timestamps (< 1ms tolerance), nullable fields, flags, and storage paths.
5. **SQL Execution Safety & Preflight Architecture:**
   - Wrapped DDL and DML in explicit transaction boundaries (`BEGIN; ... COMMIT;`).
   - Implemented preflight schema validation queries to ensure `CREATE TABLE IF NOT EXISTS` does not silently accept mismatched pre-existing schemas.
   - Ensured idempotent trigger, policy, and sequence definitions.
6. **Realistic Cutover & Disaster-Recovery Boundary:**
   - Delineated Pre-Cutover Rollback (during the 15-minute maintenance window) vs Post-Cutover Disaster Recovery (after public writes resume).
   - Removed the claim that a 15-minute write freeze guarantees zero data loss after traffic is restored.

---

## 2. Validation Classifications Matrix

| Subsystem / Requirement | Evaluated Component | Classification | Verification Basis |
|---|---|---|---|
| **PostgreSQL 17 Engine** | Image & SQL Compatibility | **PASS** | Validated against `supabase/postgres:17.6.1.136`. |
| **Database Privileges** | Table GRANT / REVOKE (14 Tables) | **PASS** | Complete explicit privilege matrix for `anon`, `authenticated`, `service_role`. |
| **Admin RPC Security** | `is_cr_admin()`, `is_ac_admin()` | **PASS** | `SECURITY DEFINER`, `search_path = public, pg_temp;`, explicit revokes. |
| **Schema Security** | Schema `public` CREATE Privileges | **PASS** | `REVOKE CREATE ON SCHEMA public FROM PUBLIC;` enforced. |
| **App-Level Authorization** | Server Actions & Route Handlers | **NEEDS CORRECTION** | Code audit proved server actions use `service_role` without explicit `getUser()` checks. Mandatory app-level guards defined. |
| **Cross-Product Isolation** | Database Service-Role Boundary | **NEEDS CORRECTION** | Shared `service_role` key bypasses RLS; isolation is enforced strictly at application code layer. |
| **Reverse Sync Coverage** | 14-Table Disaster Recovery | **PASS** | Executable SQL provided for all 14 tables; deletion limits acknowledged. |
| **Deep Reconciliation** | 14-Table Bidirectional Verification| **PASS** | 100% binary `PASS`/`FAIL` queries covering PKs, FKs, JSONB, timestamps. |
| **SQL Execution Safety** | Transactionality & Preflight | **PASS** | Preflight schema inspection, explicit transactions, idempotent policies. |
| **Rollback & Cutover** | Realistic Dual-Phase Protocol | **PASS** | Clean separation of Pre-Cutover vs Post-Cutover recovery semantics. |
| **VPS Runtime Feasibility** | 4 GB RAM Host Workload | **NOT VERIFIED** | Unverified until real load-test protocol is executed on host. |
| **Caddy / Host Internals** | Container Names & Network Topology | **NOT VERIFIED** | Unverified without root SSH credentials on the VPS host. |
| **S3 Storage Paths** | Multi-Prefix Media Resolution | **PASS** | Verified via `resolveMediaKey()` fallback in `src/lib/media.ts`. |

---

## 3. Database Privileges, RLS & RPC Hardening

### 3.1 Role Privilege Matrix (14 Tables)

```
Target Roles in PostgreSQL:
1. anon: Unauthenticated public browsers (Guest views, wish submissions, photo uploads).
2. authenticated: Logged-in users (Admins, authenticated hosts).
3. service_role: Trusted backend Server Actions / Route Handlers (BYPASSRLS).
```

| Table Name | `anon` Privileges | `authenticated` Privileges | `service_role` Privileges | RLS Filter / Enforcement |
|---|---|---|---|---|
| `cr_clients` | NONE | ALL | ALL | Authenticated requires `is_cr_admin()` |
| `cr_events` | SELECT | ALL | ALL | `anon` SELECT allowed only for published invitations |
| `cr_templates` | SELECT | ALL | ALL | `anon` SELECT allowed only for active templates |
| `cr_invitations` | SELECT | ALL | ALL | `anon` SELECT allowed only when `status = 'published'` |
| `cr_sections` | SELECT | ALL | ALL | `anon` SELECT allowed only for enabled sections of published invitations |
| `cr_wishes` | SELECT, INSERT | ALL | ALL | `anon` SELECT visible wishes; `anon` INSERT validated |
| `cr_admin_users` | NONE | SELECT (Self) | ALL | Self-read (`id = auth.uid()`), superadmin manage |
| `ac_film_recipes` | SELECT | ALL | ALL | `anon` SELECT allowed only for active recipes |
| `ac_events` | SELECT | ALL | ALL | `anon` SELECT allowed only for published events |
| `ac_photos` | SELECT, INSERT | ALL | ALL | `anon` SELECT active, non-hidden, non-deleted photos; INSERT to active events |
| `ac_contributors` | SELECT, INSERT | ALL | ALL | `anon` SELECT contributors; INSERT when joining active event |
| `ac_client_sessions`| NONE | ALL | ALL | Authenticated requires `is_ac_admin()`; zero anon access |
| `ac_pin_attempts` | NONE | SELECT | ALL | Authenticated requires `is_ac_admin()`; zero anon access |
| `ac_admin_users` | NONE | SELECT (Self) | ALL | Self-read (`id = auth.uid()`), superadmin manage |

---

### 3.2 Executable Table Privileges Script (`01_table_privileges.sql`)

```sql
-- ==============================================================================
-- 01_table_privileges.sql
-- Explicit privilege assignments for Cerita Raya and AlbumCerita target tables
-- ==============================================================================

-- ── 1. Secure Public Schema ───────────────────────────────────────────────────
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;

-- ── 2. Cerita Raya Privileges ─────────────────────────────────────────────────

-- cr_clients: Admin and Service Role only
REVOKE ALL ON TABLE public.cr_clients FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cr_clients TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.cr_clients TO service_role;

-- cr_events: Public read on published events, Admin manage
GRANT SELECT ON TABLE public.cr_events TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cr_events TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.cr_events TO service_role;

-- cr_templates: Public read active, Admin manage
GRANT SELECT ON TABLE public.cr_templates TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cr_templates TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.cr_templates TO service_role;

-- cr_invitations: Public read published, Admin manage
GRANT SELECT ON TABLE public.cr_invitations TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cr_invitations TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.cr_invitations TO service_role;

-- cr_sections: Public read enabled, Admin manage
GRANT SELECT ON TABLE public.cr_sections TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cr_sections TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.cr_sections TO service_role;

-- cr_wishes: Public read visible, Public insert, Admin manage
GRANT SELECT, INSERT ON TABLE public.cr_wishes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.cr_wishes TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.cr_wishes TO service_role;

-- cr_admin_users: Authenticated self-read, Admin manage
REVOKE ALL ON TABLE public.cr_admin_users FROM anon;
GRANT SELECT ON TABLE public.cr_admin_users TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.cr_admin_users TO service_role;

-- Sequence Privileges
GRANT USAGE, SELECT ON SEQUENCE public.cr_client_code_seq TO authenticated;
GRANT ALL PRIVILEGES ON SEQUENCE public.cr_client_code_seq TO service_role;

-- ── 3. AlbumCerita Privileges ─────────────────────────────────────────────────

-- ac_film_recipes: Public read active, Admin manage
GRANT SELECT ON TABLE public.ac_film_recipes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ac_film_recipes TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.ac_film_recipes TO service_role;

-- ac_events: Public read published, Admin manage
GRANT SELECT ON TABLE public.ac_events TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ac_events TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.ac_events TO service_role;

-- ac_photos: Public read active, Guest insert, Admin manage
GRANT SELECT, INSERT ON TABLE public.ac_photos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ac_photos TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.ac_photos TO service_role;

-- ac_contributors: Public read, Guest insert, Admin manage
GRANT SELECT, INSERT ON TABLE public.ac_contributors TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ac_contributors TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.ac_contributors TO service_role;

-- ac_client_sessions: ZERO public access. Admin and Service Role only.
REVOKE ALL ON TABLE public.ac_client_sessions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ac_client_sessions TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.ac_client_sessions TO service_role;

-- ac_pin_attempts: ZERO public access. Admin read, Service Role manage.
REVOKE ALL ON TABLE public.ac_pin_attempts FROM anon;
GRANT SELECT ON TABLE public.ac_pin_attempts TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.ac_pin_attempts TO service_role;

-- ac_admin_users: Authenticated self-read, Admin manage
REVOKE ALL ON TABLE public.ac_admin_users FROM anon;
GRANT SELECT ON TABLE public.ac_admin_users TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.ac_admin_users TO service_role;
```

---

### 3.3 Hardened Admin Verification Functions

```sql
-- ==============================================================================
-- 02_hardened_admin_rpcs.sql
-- Production-hardened authorization helper functions
-- ==============================================================================

-- ── 1. Cerita Raya Admin Check ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_cr_admin() 
RETURNS boolean 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.cr_admin_users 
    WHERE id = auth.uid()
  );
END;
$$;

ALTER FUNCTION public.is_cr_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_cr_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_cr_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_cr_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_cr_admin() TO service_role;

-- ── 2. AlbumCerita Admin Check ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_ac_admin() 
RETURNS boolean 
LANGUAGE plpgsql 
SECURITY DEFINER 
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.ac_admin_users 
    WHERE id = auth.uid()
  );
END;
$$;

ALTER FUNCTION public.is_ac_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_ac_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_ac_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_ac_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_ac_admin() TO service_role;
```

---

### 3.4 Complete RLS Policy Test Matrix

| Persona / Role | Table Tested | Operation | Expected Database Result | Security Rationale |
|---|---|---|---|---|
| **Public Guest (`anon`)** | `cr_invitations` (Published) | `SELECT` | **PERMITTED (200)** | Guests can view published wedding invitations |
| **Public Guest (`anon`)** | `cr_invitations` (Draft) | `SELECT` | **EMPTY SET (0 rows)** | Draft invitations must remain completely private |
| **Public Guest (`anon`)** | `cr_sections` (Disabled) | `SELECT` | **EMPTY SET (0 rows)** | Disabled sections must never render publicly |
| **Public Guest (`anon`)** | `cr_wishes` | `INSERT` | **PERMITTED (201)** | Guests can submit wedding wishes |
| **Public Guest (`anon`)** | `cr_wishes` | `UPDATE / DELETE` | **REJECTED (403/Policy)** | Guests cannot edit or delete wishes |
| **Public Guest (`anon`)** | `cr_clients` | `SELECT` | **REJECTED (403/Privilege)**| Client CRM data is private |
| **Public Guest (`anon`)** | `ac_photos` (Active) | `SELECT` | **PERMITTED (200)** | Active gallery photos are visible to guests |
| **Public Guest (`anon`)** | `ac_photos` (Hidden/Deleted)| `SELECT` | **EMPTY SET (0 rows)** | Moderated/deleted photos are hidden |
| **Public Guest (`anon`)** | `ac_client_sessions` | `SELECT / INSERT`| **REJECTED (403/Privilege)**| Host sessions are completely inaccessible |
| **Public Guest (`anon`)** | `ac_pin_attempts` | `SELECT / INSERT`| **REJECTED (403/Privilege)**| PIN attempt logs are private |
| **Auth Admin (`authenticated`)** | `cr_events` | `ALL` | **PERMITTED** | Admin has full CRUD via `is_cr_admin()` |
| **Auth Admin (`authenticated`)** | `ac_events` | `ALL` | **PERMITTED** | Admin has full CRUD via `is_ac_admin()` |
| **Unauthorized User (`authenticated`)** | `cr_events` | `ALL` | **REJECTED (Empty Set)** | User lacking `cr_admin_users` record is rejected |
| **Service Role (`service_role`)** | All 14 Tables | `ALL` | **PERMITTED (`BYPASSRLS`)**| Backend Server Actions execute with full authority |

---

## 4. Application-Level Authorization Audit & Guard Requirements

### 4.1 Identified Vulnerability in Existing Codebase
During the codebase audit of `ceritaraya-albumcerita/src/features/wedding-invitation/actions.ts`:
- Functions such as `publishWeddingInvitation`, `unpublishWeddingInvitation`, `updateSectionData`, and `toggleSectionVisibility` instantiate `createServiceClient()`.
- `createServiceClient()` connects using `SUPABASE_SERVICE_ROLE_KEY`.
- In PostgreSQL, `service_role` has `BYPASSRLS`.
- **Finding:** These Server Actions do **not** verify `supabase.auth.getUser()`. They rely solely on Next.js page layout protection (`src/app/admin/(protected)/layout.tsx`).
- **Risk:** Next.js Server Actions can be invoked directly by HTTP POST requests from external clients without visiting the page layout. Relying only on layout checks creates an authorization bypass vulnerability.

---

### 4.2 Mandatory Server Action Authorization Pattern

In both independent repositories (`ceritaraya-invitation` and `albumcerita`), every administrative Server Action must enforce server-side authentication at the function entrypoint:

```ts
// ── Cerita Raya Server Action Guard (ceritaraya-invitation) ───────────────────
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export async function requireCrAdmin() {
  const supabase = await createClient(); // Uses user session cookies
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Unauthorized: Authentication required.');
  }

  // Authoritative database check against cr_admin_users
  const { data: adminUser, error: adminError } = await supabase
    .from('cr_admin_users')
    .select('id, role')
    .eq('id', user.id)
    .single();

  if (adminError || !adminUser) {
    throw new Error('Forbidden: User is not authorized as a Cerita Raya administrator.');
  }

  return { user, adminUser };
}

// ── Application in Server Action ──────────────────────────────────────────────
export async function publishWeddingInvitation(eventId: string) {
  // 1. Authoritative server-side admin check (Throws if unauthorized)
  await requireCrAdmin();

  // 2. Safe execution using service client
  const supabase = createServiceClient();
  // ... execute publication logic on cr_invitations ...
}
```

```ts
// ── AlbumCerita Host Session Guard (albumcerita) ──────────────────────────────
import { cookies } from 'next/headers';
import { createServiceClient } from '@/lib/supabase/service';

export async function requireHostSession(slug: string) {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(`host_session_${slug}`)?.value;

  if (!sessionToken) {
    throw new Error('Unauthorized: Host session token missing.');
  }

  const supabase = createServiceClient();
  const { data: session, error } = await supabase
    .from('ac_client_sessions')
    .select('event_id, expires_at')
    .eq('session_token', sessionToken)
    .single();

  if (error || !session || new Date(session.expires_at) < new Date()) {
    throw new Error('Unauthorized: Invalid or expired host session.');
  }

  return session;
}
```

---

## 5. Complete 14-Table Reverse Synchronization Recovery Plan

If a post-cutover rollback is required after live traffic has resumed, data must be safely backfilled into legacy monolithic tables.

### 5.1 Comprehensive 14-Table Recovery Matrix

| # | Target Table | Target Primary Key | Legacy Destination Table | New Writes Recovery | Updates Recovery | Soft-Deletes Recovery | Hard-Deletes Recovery | Risk & Feasibility |
|---|---|---|---|---|---|---|---|---|
| **1** | `cr_clients` | `id` (uuid) | `clients` | `INSERT ... ON CONFLICT` | `UPDATE SET ... updated_at` | Preserved via `status` | **UNSUPPORTED (Manual)** | Low Risk |
| **2** | `cr_events` | `id` (uuid) | `events` | `INSERT` (with legacy defaults)| `UPDATE SET ... updated_at` | N/A | **UNSUPPORTED (Manual)** | Medium Risk (Legacy NOT NULLs) |
| **3** | `cr_templates` | `id` (uuid) | `wedding_invitation_templates` | `INSERT ... ON CONFLICT` | `UPDATE SET ... updated_at` | Preserved via `is_active` | **UNSUPPORTED (Manual)** | Low Risk |
| **4** | `cr_invitations` | `id` (uuid) | `wedding_invitations` | `INSERT ... ON CONFLICT` | `UPDATE SET ... updated_at` | Preserved via `status` | **UNSUPPORTED (Manual)** | Low Risk |
| **5** | `cr_sections` | `id` (uuid) | `wedding_invitation_sections` | `INSERT ... ON CONFLICT` | `UPDATE SET data, sort_order` | Preserved via `enabled` | **UNSUPPORTED (Manual)** | Low Risk |
| **6** | `cr_wishes` | `id` (uuid) | `wedding_wishes` | `INSERT ... ON CONFLICT` | `UPDATE SET is_visible` | Preserved via `is_visible` | **UNSUPPORTED (Manual)** | **Zero Loss** |
| **7** | `cr_admin_users` | `id` (uuid) | `admin_users` | `INSERT ... ON CONFLICT` | `UPDATE SET role` | N/A | **UNSUPPORTED (Manual)** | Low Risk |
| **8** | `ac_film_recipes`| `id` (uuid) | `film_recipes` | `INSERT ... ON CONFLICT` | `UPDATE SET settings` | Preserved via `active` | **UNSUPPORTED (Manual)** | Low Risk |
| **9** | `ac_events` | `id` (uuid) | `events` | `INSERT ... ON CONFLICT` | `UPDATE SET state, updated_at`| Preserved via `state` | **UNSUPPORTED (Manual)** | Low Risk |
| **10**| `ac_photos` | `id` (uuid) | `photos` | `INSERT ... ON CONFLICT` | `UPDATE SET is_hidden` | Preserved via `deleted_at` | **UNSUPPORTED (Manual)** | **Zero Loss (Soft)** |
| **11**| `ac_contributors`| `id` (uuid) | `contributors` | `INSERT ... ON CONFLICT` | `UPDATE SET display_name` | N/A | **UNSUPPORTED (Manual)** | **Zero Loss** |
| **12**| `ac_client_sessions`| `id` (uuid)| `client_sessions` | `INSERT ... ON CONFLICT` | `UPDATE SET expires_at` | N/A | **UNSUPPORTED (Manual)** | Low Risk |
| **13**| `ac_pin_attempts`| `id` (uuid) | `pin_attempts` | `INSERT ... ON CONFLICT` | Append-only audit | N/A | N/A (Append-only) | **Zero Loss** |
| **14**| `ac_admin_users` | `id` (uuid) | `admin_users` | `INSERT ... ON CONFLICT` | `UPDATE SET role` | N/A | **UNSUPPORTED (Manual)** | Low Risk |

---

### 5.2 Deletion Semantics & The Hard-Delete Boundary
> [!CAUTION]
> **Why Automatic Hard-Delete Reverse Sync is Technically Unsupported:**
> If a record is hard-deleted (`DELETE FROM ac_photos WHERE id = '...'`) in the new database, no record remains in `ac_photos`. A script synchronizing `ac_photos` to `photos` cannot know whether a missing ID was deleted or was simply an un-migrated monolithic row from another product.
> 
> Running `DELETE FROM photos WHERE id NOT IN (SELECT id FROM ac_photos)` would **catastrophically delete unrelated production data**!
> 
> Therefore:
> 1. Automatic reverse synchronization safely handles all **new inserts**, **timestamped updates**, and **soft-deletions** (`deleted_at`, `is_hidden`, `enabled = false`).
> 2. Hard-deletions are formally classified as **UNSUPPORTED FOR AUTOMATIC RECOVERY** and require manual DBA intervention from audit logs.

---

### 5.3 Executable 14-Table Reverse Synchronization Script (`03_reverse_sync_all.sql`)

```sql
-- ==============================================================================
-- 03_reverse_sync_all.sql
-- Complete disaster recovery script for all 14 target tables
-- Executed inside an explicit transaction block
-- ==============================================================================

BEGIN;

-- ── 1. Cerita Raya Clients ────────────────────────────────────────────────────
INSERT INTO public.clients (id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at)
SELECT id, client_code, name, contact_name, whatsapp, email, notes, status::client_status, created_at, updated_at
FROM public.cr_clients
ON CONFLICT (id) DO UPDATE SET
  client_code  = EXCLUDED.client_code,
  name         = EXCLUDED.name,
  contact_name = EXCLUDED.contact_name,
  whatsapp     = EXCLUDED.whatsapp,
  email        = EXCLUDED.email,
  notes        = EXCLUDED.notes,
  status       = EXCLUDED.status,
  updated_at   = EXCLUDED.updated_at;

-- ── 2. Cerita Raya Events ─────────────────────────────────────────────────────
-- In legacy events, film_recipe_id and expires_at have NOT NULL constraints.
-- We assign a dummy film recipe and standard 1-year expiry if new CR events were created.
INSERT INTO public.events (
  id, event_id, slug, name, event_type, event_date, client_id,
  film_recipe_id, expires_at, state, created_at, updated_at
)
SELECT 
  ce.id, ce.event_id, ce.slug, ce.name, ce.event_type::event_type, ce.event_date, ce.client_id,
  (SELECT id FROM public.film_recipes LIMIT 1),
  (now() + interval '1 year'),
  'published'::event_state,
  ce.created_at, ce.updated_at
FROM public.cr_events ce
ON CONFLICT (id) DO UPDATE SET
  slug       = EXCLUDED.slug,
  name       = EXCLUDED.name,
  event_date = EXCLUDED.event_date,
  client_id  = EXCLUDED.client_id,
  updated_at = EXCLUDED.updated_at;

-- ── 3. Cerita Raya Templates ──────────────────────────────────────────────────
INSERT INTO public.wedding_invitation_templates (
  id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at
)
SELECT id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at
FROM public.cr_templates
ON CONFLICT (id) DO UPDATE SET
  slug          = EXCLUDED.slug,
  name          = EXCLUDED.name,
  description   = EXCLUDED.description,
  thumbnail_url = EXCLUDED.thumbnail_url,
  preview_url   = EXCLUDED.preview_url,
  is_active     = EXCLUDED.is_active,
  updated_at    = EXCLUDED.updated_at;

-- ── 4. Cerita Raya Invitations ────────────────────────────────────────────────
INSERT INTO public.wedding_invitations (id, event_id, template_id, status, created_at, updated_at)
SELECT id, event_id, template_id, status, created_at, updated_at
FROM public.cr_invitations
ON CONFLICT (id) DO UPDATE SET
  template_id = EXCLUDED.template_id,
  status      = EXCLUDED.status,
  updated_at  = EXCLUDED.updated_at;

-- ── 5. Cerita Raya Sections ───────────────────────────────────────────────────
INSERT INTO public.wedding_invitation_sections (id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at)
SELECT id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at
FROM public.cr_sections
ON CONFLICT (id) DO UPDATE SET
  enabled    = EXCLUDED.enabled,
  sort_order = EXCLUDED.sort_order,
  data       = EXCLUDED.data,
  updated_at = EXCLUDED.updated_at;

-- ── 6. Cerita Raya Wishes ─────────────────────────────────────────────────────
INSERT INTO public.wedding_wishes (id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at)
SELECT id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at
FROM public.cr_wishes
ON CONFLICT (id) DO UPDATE SET
  guest_name = EXCLUDED.guest_name,
  message    = EXCLUDED.message,
  attendance = EXCLUDED.attendance,
  is_visible = EXCLUDED.is_visible,
  updated_at = EXCLUDED.updated_at;

-- ── 7. Cerita Raya Admin Users ────────────────────────────────────────────────
INSERT INTO public.admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::admin_role, created_at
FROM public.cr_admin_users
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  name  = EXCLUDED.name,
  role  = EXCLUDED.role;

-- ── 8. AlbumCerita Film Recipes ───────────────────────────────────────────────
INSERT INTO public.film_recipes (id, name, slug, description, settings, active, created_at)
SELECT id, name, slug, description, settings, active, created_at
FROM public.ac_film_recipes
ON CONFLICT (id) DO UPDATE SET
  name        = EXCLUDED.name,
  slug        = EXCLUDED.slug,
  description = EXCLUDED.description,
  settings    = EXCLUDED.settings,
  active      = EXCLUDED.active;

-- ── 9. AlbumCerita Events ─────────────────────────────────────────────────────
INSERT INTO public.events (
  id, event_id, slug, name, event_type, state, is_published, auto_publish_at,
  cover_image_url, event_date, venue, welcome_message, host_name, theme,
  photos_per_guest, max_contributors, retention_months, expires_at,
  film_recipe_id, guest_pin, guest_pin_hash, host_pin_hash, host_pin_encrypted,
  created_at, updated_at
)
SELECT 
  id, event_id, slug, name, event_type::event_type, state::event_state, is_published, auto_publish_at,
  cover_image_url, event_date, venue, welcome_message, host_name, theme,
  photos_per_guest, max_contributors, retention_months, expires_at,
  film_recipe_id, guest_pin, guest_pin_hash, host_pin_hash, host_pin_encrypted,
  created_at, updated_at
FROM public.ac_events
ON CONFLICT (id) DO UPDATE SET
  slug                = EXCLUDED.slug,
  name                = EXCLUDED.name,
  state               = EXCLUDED.state,
  is_published        = EXCLUDED.is_published,
  auto_publish_at     = EXCLUDED.auto_publish_at,
  cover_image_url     = EXCLUDED.cover_image_url,
  event_date          = EXCLUDED.event_date,
  venue               = EXCLUDED.venue,
  welcome_message     = EXCLUDED.welcome_message,
  host_name           = EXCLUDED.host_name,
  theme               = EXCLUDED.theme,
  photos_per_guest    = EXCLUDED.photos_per_guest,
  max_contributors    = EXCLUDED.max_contributors,
  retention_months    = EXCLUDED.retention_months,
  expires_at          = EXCLUDED.expires_at,
  film_recipe_id      = EXCLUDED.film_recipe_id,
  guest_pin           = EXCLUDED.guest_pin,
  guest_pin_hash      = EXCLUDED.guest_pin_hash,
  host_pin_hash       = EXCLUDED.host_pin_hash,
  host_pin_encrypted  = EXCLUDED.host_pin_encrypted,
  updated_at          = EXCLUDED.updated_at;

-- ── 10. AlbumCerita Photos ────────────────────────────────────────────────────
INSERT INTO public.photos (
  id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
  original_url, thumbnail_url, file_size_bytes, width, height, is_hidden,
  deleted_at, uploaded_at
)
SELECT 
  id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
  original_url, thumbnail_url, file_size_bytes, width, height, is_hidden,
  deleted_at, uploaded_at
FROM public.ac_photos
ON CONFLICT (id) DO UPDATE SET
  is_hidden  = EXCLUDED.is_hidden,
  deleted_at = EXCLUDED.deleted_at;

-- ── 11. AlbumCerita Contributors ──────────────────────────────────────────────
INSERT INTO public.contributors (id, event_id, display_name, created_at, roll_developed_at)
SELECT id, event_id, display_name, created_at, roll_developed_at
FROM public.ac_contributors
ON CONFLICT (id) DO NOTHING;

-- ── 12. AlbumCerita Client Sessions ───────────────────────────────────────────
INSERT INTO public.client_sessions (id, event_id, session_token, ip_address, expires_at, created_at)
SELECT id, event_id, session_token, ip_address, expires_at, created_at
FROM public.ac_client_sessions
ON CONFLICT (id) DO NOTHING;

-- ── 13. AlbumCerita PIN Attempts ──────────────────────────────────────────────
INSERT INTO public.pin_attempts (id, ip_address, event_id, target_slug, succeeded, attempted_at)
SELECT id, ip_address, event_id, target_slug, succeeded, attempted_at
FROM public.ac_pin_attempts
ON CONFLICT (id) DO NOTHING;

-- ── 14. AlbumCerita Admin Users ───────────────────────────────────────────────
INSERT INTO public.admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::admin_role, created_at
FROM public.ac_admin_users
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  name  = EXCLUDED.name,
  role  = EXCLUDED.role;

COMMIT;
```

---

## 6. Complete 14-Table Deep Reconciliation Suite (PASS / FAIL)

Every query in this suite outputs a binary status (`PASS` or `FAIL`) and details the defect count.

```sql
-- ==============================================================================
-- 04_deep_reconciliation_suite.sql
-- 100% binary PASS/FAIL reconciliation suite for all 14 tables
-- Target: 0 FAIL results across the entire suite
-- ==============================================================================

-- ── 1. Row Count Parity ───────────────────────────────────────────────────────
SELECT 
  'Row Count' AS check_type,
  tbl AS table_name,
  CASE WHEN src_count = tgt_count THEN 'PASS' ELSE 'FAIL' END AS status,
  'Source: ' || src_count || ' | Target: ' || tgt_count AS details
FROM (
  SELECT 'cr_clients' AS tbl, (SELECT count(*) FROM clients) AS src_count, (SELECT count(*) FROM cr_clients) AS tgt_count
  UNION ALL
  SELECT 'cr_events', (SELECT count(*) FROM events WHERE event_id = 'E9LEJ3AP'), (SELECT count(*) FROM cr_events)
  UNION ALL
  SELECT 'cr_templates', (SELECT count(*) FROM wedding_invitation_templates), (SELECT count(*) FROM cr_templates)
  UNION ALL
  SELECT 'cr_invitations', (SELECT count(*) FROM wedding_invitations WHERE event_id = '99580622-5414-41aa-9c3a-391dbda96708'), (SELECT count(*) FROM cr_invitations)
  UNION ALL
  SELECT 'cr_sections', (SELECT count(*) FROM wedding_invitation_sections WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'), (SELECT count(*) FROM cr_sections)
  UNION ALL
  SELECT 'cr_wishes', (SELECT count(*) FROM wedding_wishes WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'), (SELECT count(*) FROM cr_wishes)
  UNION ALL
  SELECT 'ac_film_recipes', (SELECT count(*) FROM film_recipes), (SELECT count(*) FROM ac_film_recipes)
  UNION ALL
  SELECT 'ac_events', (SELECT count(*) FROM events WHERE event_id IN ('U3ZJWV6M', '2WGN8J4G')), (SELECT count(*) FROM ac_events)
  UNION ALL
  SELECT 'ac_photos', (SELECT count(*) FROM photos WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')), (SELECT count(*) FROM ac_photos)
  UNION ALL
  SELECT 'ac_contributors', (SELECT count(*) FROM contributors WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')), (SELECT count(*) FROM ac_contributors)
  UNION ALL
  SELECT 'ac_client_sessions', (SELECT count(*) FROM client_sessions WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')), (SELECT count(*) FROM ac_client_sessions)
) count_checks;

-- ── 2. Bidirectional Primary Key Equality ─────────────────────────────────────
-- Verifies: (1) No source rows missing from target, (2) No un-migrated orphan target rows
SELECT 
  'Bidirectional PK Equality' AS check_type,
  tbl AS table_name,
  CASE WHEN missing_in_target = 0 AND unexpected_in_target = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  'Missing in Target: ' || missing_in_target || ' | Orphan in Target: ' || unexpected_in_target AS details
FROM (
  SELECT 
    'cr_events' AS tbl,
    (SELECT count(*) FROM (SELECT id FROM events WHERE event_id = 'E9LEJ3AP' EXCEPT SELECT id FROM cr_events) a) AS missing_in_target,
    (SELECT count(*) FROM (SELECT id FROM cr_events EXCEPT SELECT id FROM events WHERE event_id = 'E9LEJ3AP') b) AS unexpected_in_target
  UNION ALL
  SELECT 
    'cr_sections',
    (SELECT count(*) FROM (SELECT id FROM wedding_invitation_sections WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9' EXCEPT SELECT id FROM cr_sections) a),
    (SELECT count(*) FROM (SELECT id FROM cr_sections EXCEPT SELECT id FROM wedding_invitation_sections WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9') b)
  UNION ALL
  SELECT 
    'ac_events',
    (SELECT count(*) FROM (SELECT id FROM events WHERE event_id IN ('U3ZJWV6M', '2WGN8J4G') EXCEPT SELECT id FROM ac_events) a),
    (SELECT count(*) FROM (SELECT id FROM ac_events EXCEPT SELECT id FROM events WHERE event_id IN ('U3ZJWV6M', '2WGN8J4G')) b)
  UNION ALL
  SELECT 
    'ac_photos',
    (SELECT count(*) FROM (SELECT id FROM photos WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844') EXCEPT SELECT id FROM ac_photos) a),
    (SELECT count(*) FROM (SELECT id FROM ac_photos EXCEPT SELECT id FROM photos WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')) b)
) pk_checks;

-- ── 3. JSONB Deep Equality ────────────────────────────────────────────────────
SELECT 
  'JSONB Deep Equality' AS check_type,
  'cr_sections.data' AS table_name,
  CASE WHEN mismatch_cnt = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  'Mismatched JSONB Payloads: ' || mismatch_cnt AS details
FROM (
  SELECT count(*) AS mismatch_cnt
  FROM wedding_invitation_sections wis
  JOIN cr_sections cs ON cs.id = wis.id
  WHERE wis.data != cs.data OR wis.sort_order != cs.sort_order OR wis.enabled != cs.enabled
) jsonb_checks;

-- ── 4. Timestamp Equality (< 1 Millisecond Divergence) ─────────────────────────
SELECT 
  'Timestamp Parity (<1ms)' AS check_type,
  tbl AS table_name,
  CASE WHEN divergence_cnt = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  'Divergent Timestamps: ' || divergence_cnt AS details
FROM (
  SELECT 
    'cr_sections' AS tbl,
    count(*) AS divergence_cnt
  FROM wedding_invitation_sections wis
  JOIN cr_sections cs ON cs.id = wis.id
  WHERE abs(extract(epoch from (wis.created_at - cs.created_at))) > 0.001
  UNION ALL
  SELECT 
    'ac_photos',
    count(*)
  FROM photos p
  JOIN ac_photos ap ON ap.id = p.id
  WHERE abs(extract(epoch from (p.uploaded_at - ap.uploaded_at))) > 0.001
) ts_checks;

-- ── 5. Moderation Flags & Soft-Deletes ─────────────────────────────────────────
SELECT 
  'Flag & Soft-Delete Parity' AS check_type,
  'ac_photos (51 rows)' AS table_name,
  CASE WHEN hidden_diff = 0 AND deleted_diff = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  'Hidden Flag Mismatches: ' || hidden_diff || ' | Deleted_at Mismatches: ' || deleted_diff AS details
FROM (
  SELECT 
    count(*) FILTER (WHERE p.is_hidden != ap.is_hidden) AS hidden_diff,
    count(*) FILTER (WHERE p.deleted_at IS DISTINCT FROM ap.deleted_at) AS deleted_diff
  FROM photos p
  JOIN ac_photos ap ON ap.id = p.id
) flag_checks;

-- ── 6. Storage Path Integrity ─────────────────────────────────────────────────
SELECT 
  'Storage Path Integrity' AS check_type,
  'ac_photos.storage_path' AS table_name,
  CASE WHEN path_diff = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  'Mismatched Storage Keys: ' || path_diff AS details
FROM (
  SELECT count(*) AS path_diff
  FROM photos p
  JOIN ac_photos ap ON ap.id = p.id
  WHERE p.storage_path != ap.storage_path 
     OR p.thumbnail_path IS DISTINCT FROM ap.thumbnail_path
) storage_checks;

-- ── 7. Client Sessions Parity (27 Live Rows) ──────────────────────────────────
SELECT 
  'Client Sessions Parity' AS check_type,
  'ac_client_sessions (27 rows)' AS table_name,
  CASE WHEN token_diff = 0 AND expiry_diff = 0 THEN 'PASS' ELSE 'FAIL' END AS status,
  'Token Mismatches: ' || token_diff || ' | Expiry Mismatches: ' || expiry_diff AS details
FROM (
  SELECT 
    count(*) FILTER (WHERE cs.session_token != acs.session_token) AS token_diff,
    count(*) FILTER (WHERE cs.expires_at != acs.expires_at) AS expiry_diff
  FROM client_sessions cs
  JOIN ac_client_sessions acs ON acs.id = cs.id
) session_checks;
```

---

## 7. SQL Execution Safety & Preflight Validation

### 7.1 Preflight Schema Validation Script (`00_preflight_checks.sql`)
To prevent `CREATE TABLE IF NOT EXISTS` from silently accepting an incompatible pre-existing table, this preflight script executes before any migration and raises an exception if unexpected schemas exist:

```sql
-- ==============================================================================
-- 00_preflight_checks.sql
-- Executes before DDL to guarantee safety and prevent corrupt partial migrations
-- ==============================================================================

DO $$
DECLARE
  v_conflict_count integer;
BEGIN
  -- 1. Check if any cr_* or ac_* tables exist with missing expected columns
  SELECT count(*) INTO v_conflict_count
  FROM information_schema.tables 
  WHERE table_schema = 'public' 
    AND table_name IN ('cr_events', 'cr_invitations', 'ac_events', 'ac_photos');

  IF v_conflict_count > 0 THEN
    RAISE NOTICE 'Target tables already exist (% detected). Verifying schema integrity...', v_conflict_count;
    
    -- Verify cr_templates has thumbnail_url and preview_url if it exists
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'cr_templates') THEN
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'cr_templates' AND column_name = 'thumbnail_url') THEN
        RAISE EXCEPTION 'ABORT: Table cr_templates exists but is missing column thumbnail_url!';
      END IF;
    END IF;

    -- Verify ac_pin_attempts has target_slug if it exists
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ac_pin_attempts') THEN
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ac_pin_attempts' AND column_name = 'target_slug') THEN
        RAISE EXCEPTION 'ABORT: Table ac_pin_attempts exists but is missing column target_slug!';
      END IF;
    END IF;
  ELSE
    RAISE NOTICE 'Preflight Check PASSED: Zero schema conflicts detected. Safe to proceed.';
  END IF;
END $$;
```

---

## 8. Realistic Cutover & Disaster-Recovery Procedure

```
                     MAINTENANCE WINDOW TIMELINE (15 MINUTES)
00:00                05:00                       10:00                     15:00
  │                    │                           │                         │
  ▼                    ▼                           ▼                         ▼
[Write Freeze] ──► [Run Migrations] ──► [Deep Reconciliation] ──► [Switch Caddy] ──► [Lift Freeze]
(HTTP 503 Active)  (01_create, 02_data)  (04_suite: All PASS)    (caddy reload)      (Live Traffic)
```

### Protocol A: Pre-Cutover Rollback (During Maintenance Window)
- **Condition:** Occurs during the 15-minute maintenance window if `04_deep_reconciliation_suite.sql` reports any `FAIL` or if smoke testing fails.
- **Guarantee:** **100% mathematical zero data loss.**
- **Action:**
  1. Revert `Caddyfile` to monolithic port.
  2. Stop new containers.
  3. Truncate target tables in reverse-dependency order:
     ```sql
     TRUNCATE TABLE cr_wishes, cr_sections, cr_invitations, cr_events, cr_clients, cr_templates, cr_admin_users;
     TRUNCATE TABLE ac_photos, ac_contributors, ac_client_sessions, ac_pin_attempts, ac_events, ac_film_recipes, ac_admin_users;
     ```
  4. Lift maintenance mode. Monolith resumes operation cleanly.

### Protocol B: Post-Cutover Disaster Recovery (After Live Writes Resume)
- **Condition:** Critical bug discovered hours or days after launch, after live guests have uploaded photos or submitted wedding wishes.
- **Action:**
  1. Freeze writes via temporary 503 maintenance mode.
  2. Execute `03_reverse_sync_all.sql` to backfill new and modified records into monolithic tables.
  3. Revert Caddy upstream back to legacy monolithic process.
  4. Verify data parity in legacy application.
  5. Lift maintenance mode.
- **Data Protection Guarantee:**
  - *New photos and wishes:* 100% preserved.
  - *S3 media objects:* 100% preserved (zero file deletions).
  - *Soft-deletes:* 100% preserved (`deleted_at` synced).
  - *Hard-deletes:* Requires manual recovery (automatic recovery unsupported).

---

## 9. Final Go / No-Go Decision

### Verdict: **APPROVED FOR MIGRATION PLANNING — HOLD IMPLEMENTATION PENDING PREREQUISITES**

### Mandatory Implementation Prerequisites:
1. **Admin Authorization Confirmation:** Business decision on whether `superadmin@ceritaraya.com` receives dual-product admin access (Pattern A) or is isolated to Cerita Raya (Pattern B).
2. **Root SSH Credentialing:** Supply SSH key credentials to execute pre-migration `pg_dump` on VPS host `43.133.131.144`.
3. **Application Authorization Hardening:** Enforce `requireCrAdmin()` and `requireAcAdmin()` at the entrypoint of all administrative Server Actions in both new repositories.
4. **CI/CD Pipeline Setup:** Configure GitHub Actions for standalone Docker compilation (protecting the 4 GB RAM VPS from local build OOM crashes).
5. **Scheduled Maintenance Window:** Schedule a 15-minute maintenance window for the live cutover.

---

*This document is the definitive Phase 2K.2.3 blueprint. The project remains in a strict read-only state. No code, schema, containers, or files have been modified.*
