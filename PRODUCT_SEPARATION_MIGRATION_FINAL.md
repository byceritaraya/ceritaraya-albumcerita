# PRODUCT SEPARATION MIGRATION — FINAL BLUEPRINT
## Cerita Raya (Digital Wedding Invitation) & AlbumCerita (Disposable Camera)

- **Document Status:** FINAL AUTHORITATIVE MIGRATION BLUEPRINT
- **Date:** 2026-11-25
- **Operational Mode:** STRICTLY READ-ONLY (No source code, database, Docker, Caddy, DNS, or S3 changes executed)
- **VPS Target:** Ubuntu 24.04 LTS (`43.133.131.144` / `ceritaraya.my.id`), 4 GB RAM, 2 vCPU, 59 GB Disk
- **Database Container Image:** `supabase/postgres:17.6.1.136` (PostgreSQL 17)
- **Object Storage:** Cloudeka S3 (`cerita-raya-storage-0ow553`, region `kencana`)

---

## 1. Final Architecture Summary

Cerita Raya and AlbumCerita will be separated from the monolithic repository (`byceritaraya/ceritaraya-albumcerita`) into two independent repositories, two independent Next.js 15 standalone applications, and two independent product table sets within the existing self-hosted Supabase PostgreSQL instance and Cloudeka S3 bucket:

```text
                                 Internet (HTTPS :443)
                                           │
                                           ▼
                       ┌───────────────────────────────────────┐
                       │      Caddy Reverse Proxy (VPS)        │
                       ├───────────────────┬───────────────────┤
                       │ Public Product    │ Supabase Host     │
                       │ Domains (TBD)     │ ceritaraya.my.id  │
                       └───────┬───────────┴───────┬───────────┘
                               │                   │
             ┌─────────────────┴──────┐            ├───────────────────────┐
             ▼                        ▼            ▼ (/)                   ▼ (/rest/v1/*, /auth/v1/*)
┌─────────────────────────┐ ┌─────────────────────────┐ ┌─────────────┐ ┌──────────────────┐
│ cr-app (:3000 internal) │ │ ac-app (:3000 internal) │ │ Studio (:?) │ │ Kong (:8000?)    │
│ ceritaraya-invitation   │ │ albumcerita             │ │ Basic Auth  │ │ PostgREST/GoTrue │
│ Tables: cr_*            │ │ Tables: ac_*            │ └─────────────┘ └────────┬─────────┘
└────────────┬────────────┘ └────────────┬────────────┘                          │
             │  HTTPS (ceritaraya.my.id) │                                       │
             └───────────────────────────┴───────────────────────────────────────┘
                                         │
             ┌───────────────────────────┴───────────────────────────┐
             ▼                                                       ▼
┌─────────────────────────────────────────┐           ┌──────────────────────────────┐
│ PostgreSQL 17 (supabase/postgres:17.6)  │           │ Cloudeka S3                  │
│ ├── cr_clients, cr_events, cr_templates │           │ Bucket: cerita-raya-storage  │
│ ├── cr_invitations, cr_sections         │           │ Prefixes preserved in-place: │
│ ├── cr_wishes, cr_admin_users           │           │ ├── wedding-invitations/     │
│ ├── ac_film_recipes, ac_events          │           │ ├── albumcerita_photos/      │
│ ├── ac_photos, ac_contributors          │           │ ├── covers/                  │
│ └── ac_client_sessions, ac_pin_attempts │           │ └── {event_uuid}/            │
│     ac_admin_users                      │           └──────────────────────────────┘
└─────────────────────────────────────────┘
```

### Core Boundaries Preserved
1. **Two Repositories, Zero Monorepo Tooling:** `byceritaraya/ceritaraya-invitation` and `byceritaraya/albumcerita`, each configured with Next.js `output: 'standalone'` and compiled off-host in GitHub Actions CI runners (never locally on the 4 GB VPS).
2. **Complete Business Data Separation:** No shared Event IDs, no cross-product foreign keys, and retirement of `services` / `event_services` in both new codebases.
3. **Database Security Reality:** Both applications require `SUPABASE_SERVICE_ROLE_KEY` (`BYPASSRLS`) for Server Actions/SSR. PostgreSQL RLS alone does **not** isolate `service_role` calls between apps; cross-product isolation is enforced by code separation, CI verification, and server-side admin/session guards.
4. **S3 In-Place Preservation:** Verified live bucket (`227` objects across `albumcerita_photos/` [76], `wedding-invitations/` [17], `covers/` [3], `93b8fe01-.../` [1], `7af5b73b-.../` [3], `stub/` [125], and 2 root test files). `resolveMediaKey()` in `src/lib/media.ts` resolves root and `albumcerita_photos/` paths automatically; zero objects are moved or renamed.
5. **Public vs Server Env Vars:** `NEXT_PUBLIC_SUPABASE_URL=https://ceritaraya.my.id` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` must be passed as Docker build `ARG`s in GitHub Actions so browser bundles never receive an internal hostname or `undefined`. `INTERNAL_SUPABASE_URL` is unused in existing `src/lib/supabase/*` clients and is omitted.

---

## 2. Confirmed Implementation Decisions & Final Defect Fixes

All blueprint SQL, RLS, privilege, reverse-sync, and reconciliation issues identified through Phase 2K.2.3 — plus additional schema/security defects uncovered during final verification against the live OpenAPI schema (`https://ceritaraya.my.id/rest/v1/`) and `supabase/migrations/` — are resolved below:

| # | Area | Final Correction Applied in This Blueprint |
|---|---|---|
| **1** | **`ac_events` Missing Columns** | Restored `pin_hash text` and `published_at timestamptz` to `ac_events` DDL, migration DML, reverse-sync, and reconciliation. Live events `U3ZJWV6M` and `2WGN8J4G` store non-null `pin_hash` and `published_at`, and `host/[slug]/actions.ts`, `join/actions.ts`, and `resetPinAction` read/write them. |
| **2** | **`cr_clients` Auto-Code Default & Sequence Order** | Moved `CREATE SEQUENCE public.cr_client_code_seq` **before** `cr_clients`, restored `DEFAULT ('CLI-' \|\| lpad(nextval('public.cr_client_code_seq')::text, 4, '0'))` (required by `clients/actions.ts`), and added dynamic `setval()` synchronization in `02_migrate_data.sql`. |
| **3** | **Critical PIN Leak & Gate Bypass in `anon` RLS** | Revoked `anon` `SELECT` on `ac_events` (which previously exposed `guest_pin`, `guest_pin_hash`, `host_pin_hash`, and `host_pin_encrypted` via PostgREST) and revoked `anon` `INSERT` on `ac_photos` / `ac_contributors` (which bypassed PIN + `developRoll()` server gates). Added `SECURITY DEFINER` `public.is_ac_event_published(uuid)` so `anon` `SELECT` on `ac_photos` works without granting `anon` access to `ac_events`. Verified `src/` uses `createServiceClient()` on server routes rather than browser `anon` DB calls. |
| **4** | **Scoped Schema Privileges** | Replaced blanket `REVOKE ALL ON ALL TABLES/FUNCTIONS/SEQUENCES IN SCHEMA public FROM PUBLIC` with `REVOKE CREATE ON SCHEMA public FROM PUBLIC;` plus targeted `REVOKE`/`GRANT` statements touching only the 14 `cr_*`/`ac_*` tables, 4 new functions, and `cr_client_code_seq` — avoiding disruption to legacy tables or extensions during coexistence. |
| **5** | **`ac_photos` Parity & `03_reverse_sync_all.sql` Fixes** | Matched `ac_photos` constraints to legacy `public.photos` (`guest_name NOT NULL CHECK (1..50)`, `original_url NOT NULL`, `file_size_bytes integer NOT NULL`; verified max live length = 7, max bytes = 3,812,347). Fixed `03_reverse_sync_all.sql`: removed non-existent `status::client_status` enum cast (live `clients.status` is `text`), added legacy `NOT NULL` defaults (`pin_hash`, `client_id` `'00000000-0000-0000-0000-000000000001'`, camera defaults), added `public.event_services` backfill for post-cutover new events, and used verified live enums (`::public.event_type`, `::public.event_state`, `::public.admin_role`). |
| **6** | **Full 14-Table Reconciliation & Idempotent Execution** | Expanded `04_deep_reconciliation_suite.sql` to cover all 14 tables + sequence parity with binary `PASS`/`FAIL` checks, added `DROP TRIGGER IF EXISTS` / `DROP POLICY IF EXISTS`, `00_preflight_checks.sql`, and explicit `BEGIN; ... COMMIT;` transactions. |

### Confirmed Production Baseline (Verified Live via PostgREST & Cloudeka S3)
- **Clients (2):** `CLI-0000` (`Cerita Raya Internal`, UUID `00000000-0000-0000-0000-000000000001` — linked to `U3ZJWV6M`) and `CLI-0001` (`Arunika Nawilla Pranata` — linked to `2WGN8J4G` & `E9LEJ3AP`).
- **Cerita Raya Events (1):** `E9LEJ3AP` (`99580622-5414-41aa-9c3a-391dbda96708`, slug `untitled-event-240826`).
- **Cerita Raya Templates (1):** `arunika` (`83a886c8-c11e-4a28-b0c9-5519c26a7fcd`).
- **Cerita Raya Invitations (1):** `99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9` (`status: published`), **10 Sections** (`opening_gate`, `cover`, `couple`, `event_details`, `love_story`, `gallery`, `location`, `wishes`, `gift`, `closing`), **3 Wishes**.
- **AlbumCerita Film Recipes (5):** active analog presets.
- **AlbumCerita Events (2):** `U3ZJWV6M` (`c9e2bd68-dfe4-4067-9f38-ff50137e4511`, 50 photos, 26 sessions) and `2WGN8J4G` (`93b8fe01-4e1d-4436-a98d-054bd92cd844`, 1 photo, 1 session). Total **51 Photos** (43 active public, 1 hidden, 7 soft-deleted), **118 Contributors**, **27 Client Sessions**, **0 PIN Attempts**.
- **Admin Users (1):** `superadmin@ceritaraya.com` (`98379698-a0d6-4b2f-ac73-1ddcee818233`, role `superadmin`).

---

## 3. Remaining Implementation Blockers (Category A)

Under the decision policy, **zero critical blueprint blockers remain** that prevent starting Implementation Preparation. Every blueprint-level SQL, RLS privilege, sequence, rollback, and reconciliation defect has been corrected in Section 7 of this document.

> [!IMPORTANT]
> **Clarification on Mandatory Implementation-Prep & Pre-Cutover Controls:**
> Three material requirements **must** be completed and verified during **Implementation Preparation** (and before any production migration or cutover). None require another planning phase; all are actionable gates in Section 4:
> 1. **Server Action Auth Gap in Existing Codebase:** Code inspection of `src/features/wedding-invitation/actions.ts` and `src/app/admin/(protected)/**` confirmed that admin Server Actions currently call `createServiceClient()` without checking `supabase.auth.getUser()` + admin table membership. Both split repositories **must** implement `requireCrAdmin()` / `requireAcAdmin()` on every admin Server Action before production deployment.
> 2. **Admin Account Scoping Decision (`superadmin@ceritaraya.com`):** Business confirmation (Pattern A dual-access, Pattern B Cerita Raya only, or Pattern C AlbumCerita only) must be selected in `02_migrate_data.sql` before SQL execution.
> 3. **Unverified Host Topology & Pre-Migration Backup:** Root SSH access to `43.133.131.144` is unavailable in this environment; inspecting the live `Caddyfile`, Docker network, monolith process/port, running the VPS load test, and capturing a verified `pg_dump` backup are mandatory before production migration.

---

## 4. Deployment Checklist for Unverified Infrastructure (Category B)

All unverified host items and implementation-prep controls are consolidated into this single pre-deployment checklist. **Production cutover must not proceed until every checkbox is verified.**

### B1. Code Separation & Application Security (Inside Both New Repos)
- [ ] **Create Independent Repositories:** Initialize `byceritaraya/ceritaraya-invitation` and `byceritaraya/albumcerita`, preserving shared `src/lib/media.ts` (`resolveMediaKey()` fallback intact).
- [ ] **Update All Table References:** Point Cerita Raya queries exclusively to `cr_*` tables and `reorder_cr_sections`; point AlbumCerita queries exclusively to `ac_*` tables; remove `services` / `event_services` dependencies and `create_event_with_services` RPC usage.
- [ ] **Enforce Server-Side Admin Auth Guards (MANDATORY SECURITY GATE):** Add `requireCrAdmin()` (`cr_admin_users` + `auth.getUser()`) to the top of every admin Server Action in `ceritaraya-invitation` (`actions.ts`, `clients/actions.ts`, `events/actions.ts`) and `requireAcAdmin()` (`ac_admin_users` + `auth.getUser()`) to every admin Server Action in `albumcerita` (`events/actions.ts`, `[eventId]/actions.ts`, `services/.../actions.ts`). Verify `Host` actions continue checking `ac_client_sessions`.
- [ ] **Cross-Product Query Isolation Check:** Run static grep/CI check ensuring zero references to `ac_*` exist in `ceritaraya-invitation` and zero references to `cr_*` exist in `albumcerita`.
- [ ] **Standalone Docker Build in GitHub Actions:** Set `output: 'standalone'` in `next.config.ts`. Pass `NEXT_PUBLIC_SUPABASE_URL=https://ceritaraya.my.id` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as Docker build `ARG`s in GitHub Actions and push images to `ghcr.io`. Inject server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `PIN_ENCRYPTION_KEY`, `CLOUDEKA_*`) only via host `.env.production` runtime files.

### B2. Unverified VPS Infrastructure & Capacity Verification (Requires Root SSH)
- [ ] **Verify Host & Docker Internals (`NOT VERIFIED`):** Over SSH on `43.133.131.144`, inspect:
  - Actual Caddy container name (or host service) and live `Caddyfile` path.
  - Actual Docker network name used by Supabase (`supabase_default` vs custom).
  - Actual Kong and Studio upstream names/ports, confirming Studio Basic Auth remains untouched.
  - Actual running monolithic Next.js process(es) (PID, PM2/systemd/Docker unit, bound port) **needed as the rollback target**.
- [ ] **Confirm PostgreSQL Runtime Version (`NOT VERIFIED`):** Run `SELECT version();` inside `supabase-db` (`supabase/postgres:17.6.1.136`) and verify off-VPS storage of a pre-migration `pg_dump`.
- [ ] **Execute Measurable VPS Load Test (`NOT VERIFIED`):** Deploy `cr-app` and `ac-app` with `mem_limit: 512m` on an internal test port prior to DNS/Caddy cutover:
  1. Record idle baseline (`free -m`, `vmstat 1 60`, `docker stats --no-stream`); confirm swap `si/so = 0`.
  2. Start both standalone containers; verify `cr_app` + `ac_app` combined idle memory and available host RAM.
  3. Run concurrent SSR load (`autocannon -c 50 -d 30s`) against invitation & album routes plus multi-MB photo upload tests.
  4. **Abort / Upgrade VPS Trigger:** Available host RAM drops below `400 MB`, sustained swap-out (`so > 0` for > 5s), any HTTP 5xx from memory pressure, or any `supabase-db` OOM event.

### B3. Business & Cutover Approvals
- [ ] **Admin Mapping Selection:** Confirm Option A (both `cr_admin_users` & `ac_admin_users`), Option B (`cr_admin_users` only + separate AC admin), or Option C (`ac_admin_users` only) for `superadmin@ceritaraya.com`.
- [ ] **DNS & Domain Verification:** Confirm DNS A records for approved domains (`ceritaraya.com`, `admin.ceritaraya.com`, `albumcerita.ceritaraya.com`) point to `43.133.131.144` with valid Caddy TLS certs.

---

## 5. Migration Execution Sequence

1. **Stage 1 — Implementation Preparation (Zero Production Impact):**
   Complete Checklist Sections **B1** and **B2** (create repos, enforce `requireCrAdmin()`/`requireAcAdmin()`, build images in GitHub Actions, inspect VPS Caddy/Docker/monolith process over SSH, pull images to VPS, and pass the VPS load test on non-production internal ports).
2. **Stage 2 — Pre-Migration Backup & Verification:**
   Confirm `B3` decisions. Take a full `pg_dump` backup (`custom` + plain SQL format) and verify local restore integrity on a disposable test DB or checksum check before touching live tables.
3. **Stage 3 — Maintenance Window Start (Write Freeze):**
   Enable temporary HTTP 503 maintenance response in Caddy for public product routes (keep `ceritaraya.my.id` Supabase Studio/API accessible only as required) so no in-flight guest photos or wishes split across old and new tables during cutover.
4. **Stage 4 — Database Execution (Additive Only):**
   Run Section 7 SQL scripts in order:
   1. `00_preflight_checks.sql` (aborts on any schema conflict or missing source table).
   2. `01_create_target_schemas_and_security.sql` (DDL, hardened RPCs, complete RLS, scoped grants inside `BEGIN; ... COMMIT;`).
   3. `02_migrate_data.sql` (additive copy of all scoped CR + AC records and dynamic `cr_client_code_seq` sync inside `BEGIN; ... COMMIT;`).
5. **Stage 5 — Deep Reconciliation Gate:**
   Execute `04_deep_reconciliation_suite.sql`. **Every row must return `PASS`.** Any single `FAIL` triggers immediate Pre-Cutover Rollback (Section 6A).
6. **Stage 6 — Caddy Cutover & Smoke Testing:**
   Update `Caddyfile` product virtual hosts to `cr-app:3000` and `ac-app:3000` (keeping `ceritaraya.my.id` Kong/Studio blocks unchanged), run `caddy reload`, and run smoke tests (render `untitled-event-240826` 10 sections + 3 wishes, submit + revert test wish or read check, verify `U3ZJWV6M` / `2WGN8J4G` media loading from Cloudeka S3, verify admin login on `cr_admin_users` / `ac_admin_users` and verify unauthorized Server Action POST returns 401/403). Lift maintenance mode.
7. **Stage 7 — Observation Window & Decommissioning (14+ Days Later):**
   Keep legacy monolith container/process stopped (not deleted) and legacy tables (`events`, `photos`, `wedding_*`, etc.) intact during a 14+ day observation window. Legacy objects are only dropped in a separate future cleanup after full stability is proven.

---

## 6. Backup, Rollback, and Recovery Procedure

### 6.1 Pre-Migration Backup (Mandatory Before Stage 4)
```bash
# Run over SSH on VPS host (replace container name if verified different in B2)
mkdir -p /root/backups
docker exec -t supabase-db pg_dump -U postgres -Fc postgres > /root/backups/pre_sep_$(date +%F_%H%M).dump
docker exec -t supabase-db pg_dump -U postgres postgres > /root/backups/pre_sep_$(date +%F_%H%M).sql
ls -lh /root/backups/
# Copy .dump off-VPS (e.g. scp to local machine or encrypted backup bucket) before running DDL
```
*Cloudeka S3 safety:* No S3 objects are moved, renamed, or deleted at any point in migration or rollback.

### 6.2 Protocol A — Pre-Cutover Rollback (During Write-Frozen Maintenance Window)
- **Trigger:** Any `FAIL` in `04_deep_reconciliation_suite.sql`, SQL error, or smoke-test failure before lifting maintenance mode.
- **Data Loss Guarantee:** **Zero data loss** (legacy tables were untouched and public writes were frozen).
- **Procedure:**
  1. Restore original `Caddyfile` upstream pointing to the verified legacy monolith port and run `caddy reload`.
  2. Stop `cr-app` and `ac-app` containers (`docker compose -f docker-compose.apps.yml stop`).
  3. Cleanly truncate new target tables in reverse-dependency order (no broad `CASCADE`):
     ```sql
     BEGIN;
     TRUNCATE TABLE
       public.cr_wishes, public.cr_sections, public.cr_invitations,
       public.cr_events, public.cr_clients, public.cr_templates, public.cr_admin_users,
       public.ac_photos, public.ac_contributors, public.ac_client_sessions,
       public.ac_pin_attempts, public.ac_events, public.ac_film_recipes, public.ac_admin_users;
     COMMIT;
     ```
  4. Lift maintenance mode and verify the monolith serves `E9LEJ3AP`, `U3ZJWV6M`, and `2WGN8J4G`.

### 6.3 Protocol B — Post-Cutover Disaster Recovery (After Live Traffic Resumes)
- **Trigger:** Critical production defect discovered hours or days after cutover, after guests/admins created or modified records in `cr_*` / `ac_*`.
- **Realistic Recovery Boundary (No False "Zero Loss" Claim):**
  - A maintenance-window write freeze protects **only up to cutover**. Once live traffic resumes, post-cutover recovery relies on `03_reverse_sync_all.sql` (Section 7.5).
  - **Automatically Recoverable (100%):** All newly inserted events, clients, templates, invitations, sections, wishes, photos, contributors, sessions, PIN attempts, and admins, plus all timestamped updates and **soft-deletes** (`deleted_at IS NOT NULL`, `is_hidden = true`, `enabled = false`, `status = 'archived'`). S3 media objects remain untouched and readable by the legacy monolith.
  - **Unsupported for Automatic Recovery:** Hard SQL `DELETE` statements (`DELETE FROM ...`) cannot be detected by SQL diff without wiping un-migrated rows; hard-deletes require manual reconciliation from Postgres WAL/logs, and `cr_clients.status = 'archived'` clamps to `'inactive'` to satisfy legacy `clients` `CHECK (status IN ('active', 'inactive'))`.
- **Procedure:**
  1. Place both apps in temporary HTTP 503 maintenance mode (write freeze).
  2. Take a fresh `pg_dump` snapshot of current post-cutover state before running recovery SQL.
  3. Execute `03_reverse_sync_all.sql` (Section 7.5) inside `BEGIN; ... COMMIT;`.
  4. Verify row counts and sample records in legacy tables (`events`, `photos`, `wedding_wishes`, `wedding_invitation_sections`, `event_services`).
  5. Restore legacy `Caddyfile` routing, reload Caddy, start/verify legacy monolith process, stop `cr-app`/`ac-app`, and lift maintenance mode.

---

## 7. Authoritative SQL Package (Preflight, Schema, RLS, Migration, Reverse Sync & Reconciliation)

All scripts below are verified against PostgreSQL 17 syntax and the live `ceritaraya.my.id` OpenAPI schema.

### 7.1 `00_preflight_checks.sql`
```sql
DO $$
DECLARE
  v_pg_num integer;
  v_missing_src text;
BEGIN
  v_pg_num := current_setting('server_version_num')::integer;
  IF v_pg_num < 170000 THEN
    RAISE EXCEPTION 'ABORT: Expected PostgreSQL 17+ (supabase/postgres:17.6.1.136), got %', version();
  END IF;

  SELECT string_agg(req_tbl, ', ') INTO v_missing_src
  FROM unnest(ARRAY[
    'clients', 'events', 'services', 'event_services', 'film_recipes',
    'photos', 'contributors', 'client_sessions', 'pin_attempts', 'admin_users',
    'wedding_invitation_templates', 'wedding_invitations',
    'wedding_invitation_sections', 'wedding_wishes'
  ]) AS req_tbl
  WHERE NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = req_tbl
  );

  IF v_missing_src IS NOT NULL THEN
    RAISE EXCEPTION 'ABORT: Missing required source tables: %', v_missing_src;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'cr_templates')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'cr_templates' AND column_name = 'thumbnail_url') THEN
    RAISE EXCEPTION 'ABORT: Existing cr_templates table lacks thumbnail_url column.';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ac_events')
     AND (
       NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ac_events' AND column_name = 'published_at')
       OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ac_events' AND column_name = 'pin_hash')
     ) THEN
    RAISE EXCEPTION 'ABORT: Existing ac_events table lacks published_at or pin_hash column.';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'ac_pin_attempts')
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ac_pin_attempts' AND column_name = 'target_slug') THEN
    RAISE EXCEPTION 'ABORT: Existing ac_pin_attempts table lacks target_slug column.';
  END IF;

  RAISE NOTICE 'Preflight Checks PASSED on %.', version();
END $$;
```

### 7.2 `01_create_target_schemas_and_security.sql`
```sql
BEGIN;

-- ── 1. Sequence & Cerita Raya Tables ──────────────────────────────────────────
CREATE SEQUENCE IF NOT EXISTS public.cr_client_code_seq START 2;

CREATE TABLE IF NOT EXISTS public.cr_clients (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_code  text UNIQUE NOT NULL DEFAULT ('CLI-' || lpad(nextval('public.cr_client_code_seq')::text, 4, '0')),
  name         text NOT NULL,
  contact_name text,
  whatsapp     text,
  email        text,
  notes        text,
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cr_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    text UNIQUE NOT NULL,
  slug        text UNIQUE NOT NULL,
  name        text NOT NULL,
  event_type  text NOT NULL DEFAULT 'wedding' CHECK (event_type IN ('wedding', 'birthday', 'corporate', 'other')),
  event_date  date,
  client_id   uuid REFERENCES public.cr_clients(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cr_templates (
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

CREATE TABLE IF NOT EXISTS public.cr_invitations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    uuid UNIQUE NOT NULL REFERENCES public.cr_events(id) ON DELETE CASCADE,
  template_id uuid REFERENCES public.cr_templates(id),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cr_sections (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  uuid NOT NULL REFERENCES public.cr_invitations(id) ON DELETE CASCADE,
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

CREATE TABLE IF NOT EXISTS public.cr_wishes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  uuid NOT NULL REFERENCES public.cr_invitations(id) ON DELETE CASCADE,
  guest_name     text NOT NULL,
  message        text NOT NULL,
  attendance     text CHECK (attendance IN ('attending', 'not_attending')),
  is_visible     boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT check_cr_wishes_name_len CHECK (char_length(guest_name) BETWEEN 1 AND 100),
  CONSTRAINT check_cr_wishes_msg_len CHECK (char_length(message) BETWEEN 1 AND 2000)
);

CREATE TABLE IF NOT EXISTS public.cr_admin_users (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text UNIQUE NOT NULL,
  name       text,
  role       text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── 2. AlbumCerita Tables ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.ac_film_recipes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text UNIQUE NOT NULL,
  description text,
  settings    jsonb NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ac_events (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           text UNIQUE NOT NULL,
  slug               text UNIQUE NOT NULL,
  name               text NOT NULL,
  event_type         text NOT NULL DEFAULT 'wedding' CHECK (event_type IN ('wedding', 'birthday', 'corporate', 'other')),
  state              text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'expired', 'archived')),
  is_published       boolean NOT NULL DEFAULT false,
  published_at       timestamptz,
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
  film_recipe_id     uuid NOT NULL REFERENCES public.ac_film_recipes(id),
  pin_hash           text,
  guest_pin          text,
  guest_pin_hash     text,
  host_pin_hash      text,
  host_pin_encrypted text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ac_photos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        uuid NOT NULL REFERENCES public.ac_events(id) ON DELETE CASCADE,
  guest_token     text NOT NULL,
  guest_name      text NOT NULL CHECK (char_length(guest_name) BETWEEN 1 AND 50),
  storage_path    text NOT NULL,
  thumbnail_path  text,
  original_url    text NOT NULL,
  thumbnail_url   text,
  file_size_bytes integer NOT NULL,
  width           integer,
  height          integer,
  is_hidden       boolean NOT NULL DEFAULT false,
  deleted_at      timestamptz,
  uploaded_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ac_contributors (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           uuid NOT NULL REFERENCES public.ac_events(id) ON DELETE CASCADE,
  display_name       text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  roll_developed_at  timestamptz
);

CREATE TABLE IF NOT EXISTS public.ac_client_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES public.ac_events(id) ON DELETE CASCADE,
  session_token text UNIQUE NOT NULL,
  ip_address    text,
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ac_pin_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address   text NOT NULL,
  event_id     text NOT NULL,
  target_slug  text,
  succeeded    boolean NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ac_admin_users (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text UNIQUE NOT NULL,
  name       text,
  role       text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── 3. Idempotent Triggers & Indexes ──────────────────────────────────────────
DROP TRIGGER IF EXISTS update_cr_clients_updated_at ON public.cr_clients;
CREATE TRIGGER update_cr_clients_updated_at BEFORE UPDATE ON public.cr_clients FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_cr_events_updated_at ON public.cr_events;
CREATE TRIGGER update_cr_events_updated_at BEFORE UPDATE ON public.cr_events FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_cr_templates_updated_at ON public.cr_templates;
CREATE TRIGGER update_cr_templates_updated_at BEFORE UPDATE ON public.cr_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_cr_invitations_updated_at ON public.cr_invitations;
CREATE TRIGGER update_cr_invitations_updated_at BEFORE UPDATE ON public.cr_invitations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_cr_sections_updated_at ON public.cr_sections;
CREATE TRIGGER update_cr_sections_updated_at BEFORE UPDATE ON public.cr_sections FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_cr_wishes_updated_at ON public.cr_wishes;
CREATE TRIGGER update_cr_wishes_updated_at BEFORE UPDATE ON public.cr_wishes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_ac_events_updated_at ON public.ac_events;
CREATE TRIGGER update_ac_events_updated_at BEFORE UPDATE ON public.ac_events FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_cr_events_slug ON public.cr_events(slug);
CREATE INDEX IF NOT EXISTS idx_cr_events_event_id ON public.cr_events(event_id);
CREATE INDEX IF NOT EXISTS idx_cr_invitations_event ON public.cr_invitations(event_id);
CREATE INDEX IF NOT EXISTS idx_cr_sections_invitation ON public.cr_sections(invitation_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_cr_wishes_invitation ON public.cr_wishes(invitation_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ac_events_slug ON public.ac_events(slug);
CREATE INDEX IF NOT EXISTS idx_ac_events_event_id ON public.ac_events(event_id);
CREATE INDEX IF NOT EXISTS idx_ac_photos_event ON public.ac_photos(event_id, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_ac_contributors_event ON public.ac_contributors(event_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ac_client_sessions_token ON public.ac_client_sessions(session_token);
CREATE INDEX IF NOT EXISTS idx_ac_client_sessions_expires_at ON public.ac_client_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_ac_pin_attempts_ip ON public.ac_pin_attempts(ip_address, attempted_at);
CREATE INDEX IF NOT EXISTS idx_ac_pin_attempts_event_id ON public.ac_pin_attempts(event_id);

-- ── 4. Hardened SECURITY DEFINER Helper & Reorder Functions ───────────────────
CREATE OR REPLACE FUNCTION public.is_cr_admin()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.cr_admin_users WHERE id = auth.uid());
END;
$$;
ALTER FUNCTION public.is_cr_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_cr_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_cr_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_ac_admin()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.ac_admin_users WHERE id = auth.uid());
END;
$$;
ALTER FUNCTION public.is_ac_admin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_ac_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_ac_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_ac_event_published(p_event_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.ac_events ae
    WHERE ae.id = p_event_id
      AND (ae.state = 'published' OR ae.is_published = true)
  );
$$;
ALTER FUNCTION public.is_ac_event_published(uuid) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.is_ac_event_published(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_ac_event_published(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.reorder_cr_sections(
  p_invitation_id uuid,
  p_section_ids   uuid[]
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_submitted_count integer;
  v_actual_count    integer;
  v_duplicate_count integer;
  v_foreign_count   integer;
  v_id              uuid;
  v_index           integer;
BEGIN
  IF p_section_ids IS NULL OR array_length(p_section_ids, 1) IS NULL OR array_length(p_section_ids, 1) = 0 THEN
    RAISE EXCEPTION 'p_section_ids must not be empty';
  END IF;

  v_submitted_count := array_length(p_section_ids, 1);

  SELECT COUNT(*) - COUNT(DISTINCT id) INTO v_duplicate_count FROM unnest(p_section_ids) AS id;
  IF v_duplicate_count > 0 THEN
    RAISE EXCEPTION 'p_section_ids contains % duplicate ID(s)', v_duplicate_count;
  END IF;

  SELECT COUNT(*) INTO v_foreign_count
  FROM unnest(p_section_ids) AS submitted_id
  LEFT JOIN public.cr_sections cs ON cs.id = submitted_id
  WHERE cs.invitation_id IS NULL OR cs.invitation_id != p_invitation_id;
  IF v_foreign_count > 0 THEN
    RAISE EXCEPTION '% submitted ID(s) do not belong to invitation %', v_foreign_count, p_invitation_id;
  END IF;

  SELECT COUNT(*) INTO v_actual_count FROM public.cr_sections WHERE invitation_id = p_invitation_id;
  IF v_submitted_count != v_actual_count THEN
    RAISE EXCEPTION 'Submitted % section ID(s) but invitation has % section(s)', v_submitted_count, v_actual_count;
  END IF;

  FOR v_index IN 1 .. v_submitted_count LOOP
    v_id := p_section_ids[v_index];
    UPDATE public.cr_sections SET sort_order = v_index - 1, updated_at = now()
    WHERE id = v_id AND invitation_id = p_invitation_id;
  END LOOP;
END;
$$;
ALTER FUNCTION public.reorder_cr_sections(uuid, uuid[]) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.reorder_cr_sections(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_cr_sections(uuid, uuid[]) TO service_role;

-- ── 5. Scoped Table Privileges (No Blanket Schema Revokes) ────────────────────
REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- Revoke default PUBLIC on all 14 new tables + sequence
REVOKE ALL ON TABLE
  public.cr_clients, public.cr_events, public.cr_templates, public.cr_invitations,
  public.cr_sections, public.cr_wishes, public.cr_admin_users,
  public.ac_film_recipes, public.ac_events, public.ac_photos, public.ac_contributors,
  public.ac_client_sessions, public.ac_pin_attempts, public.ac_admin_users
FROM PUBLIC;
REVOKE ALL ON SEQUENCE public.cr_client_code_seq FROM PUBLIC, anon;

-- Strict anon permissions (zero anon access to PINs, clients, sessions, attempts, admin tables, or photo/contributor writes)
REVOKE ALL ON TABLE
  public.cr_clients, public.cr_events, public.cr_admin_users,
  public.ac_events, public.ac_contributors, public.ac_client_sessions,
  public.ac_pin_attempts, public.ac_admin_users
FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.ac_photos FROM anon;

GRANT SELECT ON TABLE public.cr_templates, public.cr_invitations, public.cr_sections, public.ac_film_recipes, public.ac_photos TO anon;
GRANT SELECT, INSERT ON TABLE public.cr_wishes TO anon;

-- Authenticated & service_role permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.cr_clients, public.cr_events, public.cr_templates, public.cr_invitations, public.cr_sections, public.cr_wishes,
  public.ac_film_recipes, public.ac_events, public.ac_photos, public.ac_contributors, public.ac_client_sessions
TO authenticated;
GRANT SELECT ON TABLE public.cr_admin_users, public.ac_admin_users, public.ac_pin_attempts TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.cr_client_code_seq TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.cr_clients, public.cr_events, public.cr_templates, public.cr_invitations,
  public.cr_sections, public.cr_wishes, public.cr_admin_users,
  public.ac_film_recipes, public.ac_events, public.ac_photos, public.ac_contributors,
  public.ac_client_sessions, public.ac_pin_attempts, public.ac_admin_users
TO service_role;
GRANT ALL PRIVILEGES ON SEQUENCE public.cr_client_code_seq TO service_role;

-- ── 6. Idempotent RLS Policies on All 14 Target Tables ────────────────────────
ALTER TABLE public.cr_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cr_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cr_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cr_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cr_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cr_wishes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cr_admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_film_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_contributors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_client_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_pin_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ac_admin_users ENABLE ROW LEVEL SECURITY;

-- Cerita Raya RLS
DROP POLICY IF EXISTS "cr_clients_service_role" ON public.cr_clients;
DROP POLICY IF EXISTS "cr_clients_admin" ON public.cr_clients;
CREATE POLICY "cr_clients_service_role" ON public.cr_clients FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "cr_clients_admin" ON public.cr_clients FOR ALL TO authenticated USING (public.is_cr_admin()) WITH CHECK (public.is_cr_admin());

DROP POLICY IF EXISTS "cr_events_service_role" ON public.cr_events;
DROP POLICY IF EXISTS "cr_events_admin" ON public.cr_events;
CREATE POLICY "cr_events_service_role" ON public.cr_events FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "cr_events_admin" ON public.cr_events FOR ALL TO authenticated USING (public.is_cr_admin()) WITH CHECK (public.is_cr_admin());

DROP POLICY IF EXISTS "cr_templates_service_role" ON public.cr_templates;
DROP POLICY IF EXISTS "cr_templates_admin" ON public.cr_templates;
DROP POLICY IF EXISTS "cr_templates_public_select" ON public.cr_templates;
CREATE POLICY "cr_templates_service_role" ON public.cr_templates FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "cr_templates_admin" ON public.cr_templates FOR ALL TO authenticated USING (public.is_cr_admin()) WITH CHECK (public.is_cr_admin());
CREATE POLICY "cr_templates_public_select" ON public.cr_templates FOR SELECT TO anon USING (is_active = true);

DROP POLICY IF EXISTS "cr_invitations_service_role" ON public.cr_invitations;
DROP POLICY IF EXISTS "cr_invitations_admin" ON public.cr_invitations;
DROP POLICY IF EXISTS "cr_invitations_public_select" ON public.cr_invitations;
CREATE POLICY "cr_invitations_service_role" ON public.cr_invitations FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "cr_invitations_admin" ON public.cr_invitations FOR ALL TO authenticated USING (public.is_cr_admin()) WITH CHECK (public.is_cr_admin());
CREATE POLICY "cr_invitations_public_select" ON public.cr_invitations FOR SELECT TO anon USING (status = 'published');

DROP POLICY IF EXISTS "cr_sections_service_role" ON public.cr_sections;
DROP POLICY IF EXISTS "cr_sections_admin" ON public.cr_sections;
DROP POLICY IF EXISTS "cr_sections_public_select" ON public.cr_sections;
CREATE POLICY "cr_sections_service_role" ON public.cr_sections FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "cr_sections_admin" ON public.cr_sections FOR ALL TO authenticated USING (public.is_cr_admin()) WITH CHECK (public.is_cr_admin());
CREATE POLICY "cr_sections_public_select" ON public.cr_sections FOR SELECT TO anon USING (
  enabled = true AND EXISTS (
    SELECT 1 FROM public.cr_invitations ci WHERE ci.id = cr_sections.invitation_id AND ci.status = 'published'
  )
);

DROP POLICY IF EXISTS "cr_wishes_service_role" ON public.cr_wishes;
DROP POLICY IF EXISTS "cr_wishes_admin" ON public.cr_wishes;
DROP POLICY IF EXISTS "cr_wishes_public_select" ON public.cr_wishes;
DROP POLICY IF EXISTS "cr_wishes_public_insert" ON public.cr_wishes;
CREATE POLICY "cr_wishes_service_role" ON public.cr_wishes FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "cr_wishes_admin" ON public.cr_wishes FOR ALL TO authenticated USING (public.is_cr_admin()) WITH CHECK (public.is_cr_admin());
CREATE POLICY "cr_wishes_public_select" ON public.cr_wishes FOR SELECT TO anon USING (
  is_visible = true AND EXISTS (
    SELECT 1 FROM public.cr_invitations ci WHERE ci.id = cr_wishes.invitation_id AND ci.status = 'published'
  )
);
CREATE POLICY "cr_wishes_public_insert" ON public.cr_wishes FOR INSERT TO anon WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.cr_invitations ci WHERE ci.id = cr_wishes.invitation_id AND ci.status = 'published'
  )
);

DROP POLICY IF EXISTS "cr_admin_service_role" ON public.cr_admin_users;
DROP POLICY IF EXISTS "cr_admin_self_select" ON public.cr_admin_users;
CREATE POLICY "cr_admin_service_role" ON public.cr_admin_users FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "cr_admin_self_select" ON public.cr_admin_users FOR SELECT TO authenticated USING (id = auth.uid());

-- AlbumCerita RLS
DROP POLICY IF EXISTS "ac_recipes_service_role" ON public.ac_film_recipes;
DROP POLICY IF EXISTS "ac_recipes_admin" ON public.ac_film_recipes;
DROP POLICY IF EXISTS "ac_recipes_public_select" ON public.ac_film_recipes;
CREATE POLICY "ac_recipes_service_role" ON public.ac_film_recipes FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "ac_recipes_admin" ON public.ac_film_recipes FOR ALL TO authenticated USING (public.is_ac_admin()) WITH CHECK (public.is_ac_admin());
CREATE POLICY "ac_recipes_public_select" ON public.ac_film_recipes FOR SELECT TO anon USING (active = true);

DROP POLICY IF EXISTS "ac_events_service_role" ON public.ac_events;
DROP POLICY IF EXISTS "ac_events_admin" ON public.ac_events;
CREATE POLICY "ac_events_service_role" ON public.ac_events FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "ac_events_admin" ON public.ac_events FOR ALL TO authenticated USING (public.is_ac_admin()) WITH CHECK (public.is_ac_admin());

DROP POLICY IF EXISTS "ac_photos_service_role" ON public.ac_photos;
DROP POLICY IF EXISTS "ac_photos_admin" ON public.ac_photos;
DROP POLICY IF EXISTS "ac_photos_public_select" ON public.ac_photos;
CREATE POLICY "ac_photos_service_role" ON public.ac_photos FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "ac_photos_admin" ON public.ac_photos FOR ALL TO authenticated USING (public.is_ac_admin()) WITH CHECK (public.is_ac_admin());
CREATE POLICY "ac_photos_public_select" ON public.ac_photos FOR SELECT TO anon USING (
  is_hidden = false AND deleted_at IS NULL AND public.is_ac_event_published(event_id)
);

DROP POLICY IF EXISTS "ac_contributors_service_role" ON public.ac_contributors;
DROP POLICY IF EXISTS "ac_contributors_admin" ON public.ac_contributors;
CREATE POLICY "ac_contributors_service_role" ON public.ac_contributors FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "ac_contributors_admin" ON public.ac_contributors FOR ALL TO authenticated USING (public.is_ac_admin()) WITH CHECK (public.is_ac_admin());

DROP POLICY IF EXISTS "ac_sessions_service_role" ON public.ac_client_sessions;
DROP POLICY IF EXISTS "ac_sessions_admin" ON public.ac_client_sessions;
CREATE POLICY "ac_sessions_service_role" ON public.ac_client_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "ac_sessions_admin" ON public.ac_client_sessions FOR ALL TO authenticated USING (public.is_ac_admin()) WITH CHECK (public.is_ac_admin());

DROP POLICY IF EXISTS "ac_pin_service_role" ON public.ac_pin_attempts;
DROP POLICY IF EXISTS "ac_pin_admin" ON public.ac_pin_attempts;
CREATE POLICY "ac_pin_service_role" ON public.ac_pin_attempts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "ac_pin_admin" ON public.ac_pin_attempts FOR SELECT TO authenticated USING (public.is_ac_admin());

DROP POLICY IF EXISTS "ac_admin_service_role" ON public.ac_admin_users;
DROP POLICY IF EXISTS "ac_admin_self_select" ON public.ac_admin_users;
CREATE POLICY "ac_admin_service_role" ON public.ac_admin_users FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "ac_admin_self_select" ON public.ac_admin_users FOR SELECT TO authenticated USING (id = auth.uid());

COMMIT;
```

### 7.3 `02_migrate_data.sql`
```sql
BEGIN;

-- 1. Cerita Raya Clients & Sequence Sync
INSERT INTO public.cr_clients (id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at)
SELECT id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at
FROM public.clients
ON CONFLICT (id) DO UPDATE SET
  client_code  = EXCLUDED.client_code, name = EXCLUDED.name, contact_name = EXCLUDED.contact_name,
  whatsapp     = EXCLUDED.whatsapp, email = EXCLUDED.email, notes = EXCLUDED.notes,
  status       = EXCLUDED.status, updated_at = EXCLUDED.updated_at;

DO $$
DECLARE v_max bigint;
BEGIN
  SELECT MAX(substring(client_code from 5)::bigint) INTO v_max
  FROM public.cr_clients WHERE client_code ~ '^CLI-[0-9]+$';
  IF v_max IS NULL OR v_max < 1 THEN
    PERFORM setval('public.cr_client_code_seq', 1, false);
  ELSE
    PERFORM setval('public.cr_client_code_seq', v_max, true);
  END IF;
END $$;

-- 2. Cerita Raya Events (scoped via event_services = wedding-invitation)
INSERT INTO public.cr_events (id, event_id, slug, name, event_type, event_date, client_id, created_at, updated_at)
SELECT e.id, e.event_id, e.slug, e.name, e.event_type::text, e.event_date, e.client_id, e.created_at, e.updated_at
FROM public.events e
WHERE e.id IN (
  SELECT es.event_id FROM public.event_services es
  JOIN public.services s ON s.id = es.service_id
  WHERE s.slug = 'wedding-invitation'
)
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug, name = EXCLUDED.name, event_date = EXCLUDED.event_date,
  client_id = EXCLUDED.client_id, updated_at = EXCLUDED.updated_at;

-- 3. Cerita Raya Templates (all columns including thumbnail_url & preview_url)
INSERT INTO public.cr_templates (id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at)
SELECT id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at
FROM public.wedding_invitation_templates
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug, name = EXCLUDED.name, description = EXCLUDED.description,
  thumbnail_url = EXCLUDED.thumbnail_url, preview_url = EXCLUDED.preview_url,
  is_active = EXCLUDED.is_active, updated_at = EXCLUDED.updated_at;

-- 4. Cerita Raya Invitations, Sections, Wishes
INSERT INTO public.cr_invitations (id, event_id, template_id, status, created_at, updated_at)
SELECT wi.id, wi.event_id, wi.template_id, wi.status, wi.created_at, wi.updated_at
FROM public.wedding_invitations wi
JOIN public.cr_events ce ON ce.id = wi.event_id
ON CONFLICT (id) DO UPDATE SET
  template_id = EXCLUDED.template_id, status = EXCLUDED.status, updated_at = EXCLUDED.updated_at;

INSERT INTO public.cr_sections (id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at)
SELECT wis.id, wis.invitation_id, wis.section_key, wis.enabled, wis.sort_order, wis.data, wis.created_at, wis.updated_at
FROM public.wedding_invitation_sections wis
JOIN public.cr_invitations ci ON ci.id = wis.invitation_id
ON CONFLICT (id) DO UPDATE SET
  enabled = EXCLUDED.enabled, sort_order = EXCLUDED.sort_order, data = EXCLUDED.data, updated_at = EXCLUDED.updated_at;

INSERT INTO public.cr_wishes (id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at)
SELECT ww.id, ww.invitation_id, ww.guest_name, ww.message, ww.attendance, ww.is_visible, ww.created_at, ww.updated_at
FROM public.wedding_wishes ww
JOIN public.cr_invitations ci ON ci.id = ww.invitation_id
ON CONFLICT (id) DO UPDATE SET
  guest_name = EXCLUDED.guest_name, message = EXCLUDED.message, attendance = EXCLUDED.attendance,
  is_visible = EXCLUDED.is_visible, updated_at = EXCLUDED.updated_at;

-- 5. AlbumCerita Film Recipes & Events (scoped via event_services = disposable-camera)
INSERT INTO public.ac_film_recipes (id, name, slug, description, settings, active, created_at)
SELECT id, name, slug, description, settings, active, created_at
FROM public.film_recipes
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name, slug = EXCLUDED.slug, description = EXCLUDED.description,
  settings = EXCLUDED.settings, active = EXCLUDED.active;

INSERT INTO public.ac_events (
  id, event_id, slug, name, event_type, state, is_published, published_at, auto_publish_at,
  cover_image_url, event_date, venue, welcome_message, host_name, theme,
  photos_per_guest, max_contributors, retention_months, expires_at,
  film_recipe_id, pin_hash, guest_pin, guest_pin_hash, host_pin_hash, host_pin_encrypted,
  created_at, updated_at
)
SELECT
  e.id, e.event_id, e.slug, e.name, e.event_type::text, e.state::text, e.is_published, e.published_at, e.auto_publish_at,
  e.cover_image_url, e.event_date, e.venue, e.welcome_message, e.host_name, e.theme,
  e.photos_per_guest, e.max_contributors, e.retention_months, e.expires_at,
  e.film_recipe_id, e.pin_hash, e.guest_pin, e.guest_pin_hash, e.host_pin_hash, e.host_pin_encrypted,
  e.created_at, e.updated_at
FROM public.events e
WHERE e.id IN (
  SELECT es.event_id FROM public.event_services es
  JOIN public.services s ON s.id = es.service_id
  WHERE s.slug = 'disposable-camera'
)
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug, name = EXCLUDED.name, state = EXCLUDED.state,
  is_published = EXCLUDED.is_published, published_at = EXCLUDED.published_at,
  auto_publish_at = EXCLUDED.auto_publish_at, cover_image_url = EXCLUDED.cover_image_url,
  event_date = EXCLUDED.event_date, venue = EXCLUDED.venue, welcome_message = EXCLUDED.welcome_message,
  host_name = EXCLUDED.host_name, theme = EXCLUDED.theme, photos_per_guest = EXCLUDED.photos_per_guest,
  max_contributors = EXCLUDED.max_contributors, retention_months = EXCLUDED.retention_months,
  expires_at = EXCLUDED.expires_at, film_recipe_id = EXCLUDED.film_recipe_id,
  pin_hash = EXCLUDED.pin_hash, guest_pin = EXCLUDED.guest_pin,
  guest_pin_hash = EXCLUDED.guest_pin_hash, host_pin_hash = EXCLUDED.host_pin_hash,
  host_pin_encrypted = EXCLUDED.host_pin_encrypted, updated_at = EXCLUDED.updated_at;

-- 6. AlbumCerita Photos, Contributors, Sessions, PIN Attempts
INSERT INTO public.ac_photos (
  id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
  original_url, thumbnail_url, file_size_bytes, width, height, is_hidden, deleted_at, uploaded_at
)
SELECT
  p.id, p.event_id, p.guest_token, p.guest_name, p.storage_path, p.thumbnail_path,
  p.original_url, p.thumbnail_url, p.file_size_bytes, p.width, p.height, p.is_hidden, p.deleted_at, p.uploaded_at
FROM public.photos p
JOIN public.ac_events ae ON ae.id = p.event_id
ON CONFLICT (id) DO UPDATE SET
  is_hidden = EXCLUDED.is_hidden, deleted_at = EXCLUDED.deleted_at;

INSERT INTO public.ac_contributors (id, event_id, display_name, created_at, roll_developed_at)
SELECT c.id, c.event_id, c.display_name, c.created_at, c.roll_developed_at
FROM public.contributors c
JOIN public.ac_events ae ON ae.id = c.event_id
ON CONFLICT (id) DO UPDATE SET
  display_name = EXCLUDED.display_name, roll_developed_at = EXCLUDED.roll_developed_at;

INSERT INTO public.ac_client_sessions (id, event_id, session_token, ip_address, expires_at, created_at)
SELECT cs.id, cs.event_id, cs.session_token, cs.ip_address, cs.expires_at, cs.created_at
FROM public.client_sessions cs
JOIN public.ac_events ae ON ae.id = cs.event_id
ON CONFLICT (id) DO UPDATE SET
  expires_at = EXCLUDED.expires_at;

INSERT INTO public.ac_pin_attempts (id, ip_address, event_id, target_slug, succeeded, attempted_at)
SELECT pa.id, pa.ip_address, pa.event_id, pa.target_slug, pa.succeeded, pa.attempted_at
FROM public.pin_attempts pa
WHERE pa.event_id IN (SELECT event_id FROM public.ac_events)
   OR pa.target_slug IN (SELECT slug FROM public.ac_events)
ON CONFLICT (id) DO NOTHING;

-- 7. Admin Users (EXECUTION GATE: Uncomment ONLY the confirmed Pattern A, B, or C)
-- Option A (Both products):
-- INSERT INTO public.cr_admin_users (id, email, name, role, created_at)
-- SELECT id, email, name, role::text, created_at FROM public.admin_users WHERE id = '98379698-a0d6-4b2f-ac73-1ddcee818233' ON CONFLICT (id) DO NOTHING;
-- INSERT INTO public.ac_admin_users (id, email, name, role, created_at)
-- SELECT id, email, name, role::text, created_at FROM public.admin_users WHERE id = '98379698-a0d6-4b2f-ac73-1ddcee818233' ON CONFLICT (id) DO NOTHING;
-- Option B (Cerita Raya only): run cr_admin_users insert only + insert new AC admin into ac_admin_users.
-- Option C (AlbumCerita only): run ac_admin_users insert only + insert new CR admin into cr_admin_users.

COMMIT;
```

### 7.4 `04_deep_reconciliation_suite.sql`
```sql
-- Every check must output status = 'PASS'
WITH cr_scope_events AS (
  SELECT es.event_id AS id FROM public.event_services es
  JOIN public.services s ON s.id = es.service_id WHERE s.slug = 'wedding-invitation'
),
ac_scope_events AS (
  SELECT es.event_id AS id FROM public.event_services es
  JOIN public.services s ON s.id = es.service_id WHERE s.slug = 'disposable-camera'
)
-- 1. Row Count Parity (All 14 tables / scopes)
SELECT '1_ROW_COUNT' AS category, tbl,
  CASE WHEN src = tgt THEN 'PASS' ELSE 'FAIL' END AS status,
  'src=' || src || ', tgt=' || tgt AS detail
FROM (
  SELECT 'cr_clients' tbl, (SELECT count(*) FROM public.clients) src, (SELECT count(*) FROM public.cr_clients) tgt
  UNION ALL SELECT 'cr_events', (SELECT count(*) FROM cr_scope_events), (SELECT count(*) FROM public.cr_events)
  UNION ALL SELECT 'cr_templates', (SELECT count(*) FROM public.wedding_invitation_templates), (SELECT count(*) FROM public.cr_templates)
  UNION ALL SELECT 'cr_invitations', (SELECT count(*) FROM public.wedding_invitations WHERE event_id IN (SELECT id FROM cr_scope_events)), (SELECT count(*) FROM public.cr_invitations)
  UNION ALL SELECT 'cr_sections', (SELECT count(*) FROM public.wedding_invitation_sections s JOIN public.wedding_invitations i ON i.id = s.invitation_id WHERE i.event_id IN (SELECT id FROM cr_scope_events)), (SELECT count(*) FROM public.cr_sections)
  UNION ALL SELECT 'cr_wishes', (SELECT count(*) FROM public.wedding_wishes w JOIN public.wedding_invitations i ON i.id = w.invitation_id WHERE i.event_id IN (SELECT id FROM cr_scope_events)), (SELECT count(*) FROM public.cr_wishes)
  UNION ALL SELECT 'ac_film_recipes', (SELECT count(*) FROM public.film_recipes), (SELECT count(*) FROM public.ac_film_recipes)
  UNION ALL SELECT 'ac_events', (SELECT count(*) FROM ac_scope_events), (SELECT count(*) FROM public.ac_events)
  UNION ALL SELECT 'ac_photos', (SELECT count(*) FROM public.photos WHERE event_id IN (SELECT id FROM ac_scope_events)), (SELECT count(*) FROM public.ac_photos)
  UNION ALL SELECT 'ac_contributors', (SELECT count(*) FROM public.contributors WHERE event_id IN (SELECT id FROM ac_scope_events)), (SELECT count(*) FROM public.ac_contributors)
  UNION ALL SELECT 'ac_client_sessions', (SELECT count(*) FROM public.client_sessions WHERE event_id IN (SELECT id FROM ac_scope_events)), (SELECT count(*) FROM public.ac_client_sessions)
  UNION ALL SELECT 'ac_pin_attempts', (SELECT count(*) FROM public.pin_attempts pa WHERE pa.event_id IN (SELECT event_id FROM public.ac_events) OR pa.target_slug IN (SELECT slug FROM public.ac_events)), (SELECT count(*) FROM public.ac_pin_attempts)
) c
UNION ALL
-- 2. Bidirectional PK Parity (Missing in Target + Unexpected in Target)
SELECT '2_PK_BIDIR', tbl, CASE WHEN m = 0 AND u = 0 THEN 'PASS' ELSE 'FAIL' END, 'missing=' || m || ', unexpected=' || u
FROM (
  SELECT 'cr_clients' tbl, (SELECT count(*) FROM (SELECT id FROM public.clients EXCEPT SELECT id FROM public.cr_clients) a) m, (SELECT count(*) FROM (SELECT id FROM public.cr_clients EXCEPT SELECT id FROM public.clients) b) u
  UNION ALL SELECT 'cr_events', (SELECT count(*) FROM (SELECT id FROM cr_scope_events EXCEPT SELECT id FROM public.cr_events) a), (SELECT count(*) FROM (SELECT id FROM public.cr_events EXCEPT SELECT id FROM cr_scope_events) b)
  UNION ALL SELECT 'cr_templates', (SELECT count(*) FROM (SELECT id FROM public.wedding_invitation_templates EXCEPT SELECT id FROM public.cr_templates) a), (SELECT count(*) FROM (SELECT id FROM public.cr_templates EXCEPT SELECT id FROM public.wedding_invitation_templates) b)
  UNION ALL SELECT 'cr_invitations', (SELECT count(*) FROM (SELECT id FROM public.wedding_invitations WHERE event_id IN (SELECT id FROM cr_scope_events) EXCEPT SELECT id FROM public.cr_invitations) a), (SELECT count(*) FROM (SELECT id FROM public.cr_invitations EXCEPT SELECT id FROM public.wedding_invitations WHERE event_id IN (SELECT id FROM cr_scope_events)) b)
  UNION ALL SELECT 'cr_sections', (SELECT count(*) FROM (SELECT s.id FROM public.wedding_invitation_sections s JOIN public.wedding_invitations i ON i.id = s.invitation_id WHERE i.event_id IN (SELECT id FROM cr_scope_events) EXCEPT SELECT id FROM public.cr_sections) a), (SELECT count(*) FROM (SELECT id FROM public.cr_sections EXCEPT SELECT s.id FROM public.wedding_invitation_sections s JOIN public.wedding_invitations i ON i.id = s.invitation_id WHERE i.event_id IN (SELECT id FROM cr_scope_events)) b)
  UNION ALL SELECT 'cr_wishes', (SELECT count(*) FROM (SELECT w.id FROM public.wedding_wishes w JOIN public.wedding_invitations i ON i.id = w.invitation_id WHERE i.event_id IN (SELECT id FROM cr_scope_events) EXCEPT SELECT id FROM public.cr_wishes) a), (SELECT count(*) FROM (SELECT id FROM public.cr_wishes EXCEPT SELECT w.id FROM public.wedding_wishes w JOIN public.wedding_invitations i ON i.id = w.invitation_id WHERE i.event_id IN (SELECT id FROM cr_scope_events)) b)
  UNION ALL SELECT 'ac_film_recipes', (SELECT count(*) FROM (SELECT id FROM public.film_recipes EXCEPT SELECT id FROM public.ac_film_recipes) a), (SELECT count(*) FROM (SELECT id FROM public.ac_film_recipes EXCEPT SELECT id FROM public.film_recipes) b)
  UNION ALL SELECT 'ac_events', (SELECT count(*) FROM (SELECT id FROM ac_scope_events EXCEPT SELECT id FROM public.ac_events) a), (SELECT count(*) FROM (SELECT id FROM public.ac_events EXCEPT SELECT id FROM ac_scope_events) b)
  UNION ALL SELECT 'ac_photos', (SELECT count(*) FROM (SELECT id FROM public.photos WHERE event_id IN (SELECT id FROM ac_scope_events) EXCEPT SELECT id FROM public.ac_photos) a), (SELECT count(*) FROM (SELECT id FROM public.ac_photos EXCEPT SELECT id FROM public.photos WHERE event_id IN (SELECT id FROM ac_scope_events)) b)
  UNION ALL SELECT 'ac_contributors', (SELECT count(*) FROM (SELECT id FROM public.contributors WHERE event_id IN (SELECT id FROM ac_scope_events) EXCEPT SELECT id FROM public.ac_contributors) a), (SELECT count(*) FROM (SELECT id FROM public.ac_contributors EXCEPT SELECT id FROM public.contributors WHERE event_id IN (SELECT id FROM ac_scope_events)) b)
  UNION ALL SELECT 'ac_client_sessions', (SELECT count(*) FROM (SELECT id FROM public.client_sessions WHERE event_id IN (SELECT id FROM ac_scope_events) EXCEPT SELECT id FROM public.ac_client_sessions) a), (SELECT count(*) FROM (SELECT id FROM public.ac_client_sessions EXCEPT SELECT id FROM public.client_sessions WHERE event_id IN (SELECT id FROM ac_scope_events)) b)
  UNION ALL SELECT 'ac_pin_attempts', (SELECT count(*) FROM (SELECT id FROM public.pin_attempts pa WHERE pa.event_id IN (SELECT event_id FROM public.ac_events) OR pa.target_slug IN (SELECT slug FROM public.ac_events) EXCEPT SELECT id FROM public.ac_pin_attempts) a), (SELECT count(*) FROM (SELECT id FROM public.ac_pin_attempts EXCEPT SELECT id FROM public.pin_attempts pa WHERE pa.event_id IN (SELECT event_id FROM public.ac_events) OR pa.target_slug IN (SELECT slug FROM public.ac_events)) b)
) pks
UNION ALL
-- 3. Deep Attribute, JSONB, Flags, URLs, Timestamps & Storage Parity
SELECT '3_FIELD_PARITY', chk, CASE WHEN diff = 0 THEN 'PASS' ELSE 'FAIL' END, 'mismatches=' || diff
FROM (
  SELECT 'cr_clients_all_cols' chk, (SELECT count(*) FROM public.clients c JOIN public.cr_clients cc ON cc.id = c.id WHERE c.client_code IS DISTINCT FROM cc.client_code OR c.name IS DISTINCT FROM cc.name OR c.contact_name IS DISTINCT FROM cc.contact_name OR c.whatsapp IS DISTINCT FROM cc.whatsapp OR c.email IS DISTINCT FROM cc.email OR c.notes IS DISTINCT FROM cc.notes OR c.status IS DISTINCT FROM cc.status OR abs(extract(epoch from (c.created_at - cc.created_at))) > 0.001) diff
  UNION ALL SELECT 'cr_events_all_cols', (SELECT count(*) FROM public.events e JOIN public.cr_events ce ON ce.id = e.id WHERE e.event_id != ce.event_id OR e.slug != ce.slug OR e.name != ce.name OR e.event_type::text != ce.event_type OR e.event_date IS DISTINCT FROM ce.event_date OR e.client_id IS DISTINCT FROM ce.client_id)
  UNION ALL SELECT 'cr_templates_urls', (SELECT count(*) FROM public.wedding_invitation_templates wt JOIN public.cr_templates ct ON ct.id = wt.id WHERE wt.slug != ct.slug OR wt.name != ct.name OR wt.thumbnail_url IS DISTINCT FROM ct.thumbnail_url OR wt.preview_url IS DISTINCT FROM ct.preview_url OR wt.is_active != ct.is_active)
  UNION ALL SELECT 'cr_invitations_cols', (SELECT count(*) FROM public.wedding_invitations wi JOIN public.cr_invitations ci ON ci.id = wi.id WHERE wi.event_id != ci.event_id OR wi.template_id IS DISTINCT FROM ci.template_id OR wi.status != ci.status)
  UNION ALL SELECT 'cr_sections_jsonb_ts', (SELECT count(*) FROM public.wedding_invitation_sections s JOIN public.cr_sections cs ON cs.id = s.id WHERE s.data != cs.data OR s.sort_order != cs.sort_order OR s.enabled != cs.enabled OR abs(extract(epoch from (s.created_at - cs.created_at))) > 0.001)
  UNION ALL SELECT 'cr_wishes_cols', (SELECT count(*) FROM public.wedding_wishes w JOIN public.cr_wishes cw ON cw.id = w.id WHERE w.guest_name != cw.guest_name OR w.message != cw.message OR w.attendance IS DISTINCT FROM cw.attendance OR w.is_visible != cw.is_visible)
  UNION ALL SELECT 'ac_film_recipes_jsonb', (SELECT count(*) FROM public.film_recipes f JOIN public.ac_film_recipes af ON af.id = f.id WHERE f.slug != af.slug OR f.settings != af.settings OR f.active != af.active)
  UNION ALL SELECT 'ac_events_pins_pub_ts', (SELECT count(*) FROM public.events e JOIN public.ac_events ae ON ae.id = e.id WHERE e.event_id != ae.event_id OR e.slug != ae.slug OR e.state::text != ae.state OR e.is_published != ae.is_published OR e.published_at IS DISTINCT FROM ae.published_at OR e.pin_hash IS DISTINCT FROM ae.pin_hash OR e.host_pin_hash IS DISTINCT FROM ae.host_pin_hash OR e.guest_pin_hash IS DISTINCT FROM ae.guest_pin_hash OR e.host_pin_encrypted IS DISTINCT FROM ae.host_pin_encrypted OR e.film_recipe_id != ae.film_recipe_id)
  UNION ALL SELECT 'ac_photos_flags_paths_ts', (SELECT count(*) FROM public.photos p JOIN public.ac_photos ap ON ap.id = p.id WHERE p.storage_path != ap.storage_path OR p.thumbnail_path IS DISTINCT FROM ap.thumbnail_path OR p.original_url != ap.original_url OR p.is_hidden != ap.is_hidden OR p.deleted_at IS DISTINCT FROM ap.deleted_at OR p.guest_name != ap.guest_name OR abs(extract(epoch from (p.uploaded_at - ap.uploaded_at))) > 0.001)
  UNION ALL SELECT 'ac_contributors_roll', (SELECT count(*) FROM public.contributors c JOIN public.ac_contributors ac ON ac.id = c.id WHERE c.display_name != ac.display_name OR c.roll_developed_at IS DISTINCT FROM ac.roll_developed_at)
  UNION ALL SELECT 'ac_client_sessions_tokens', (SELECT count(*) FROM public.client_sessions s JOIN public.ac_client_sessions as2 ON as2.id = s.id WHERE s.session_token != as2.session_token OR s.expires_at != as2.expires_at)
  UNION ALL SELECT 'admin_mapped_nonzero', (SELECT CASE WHEN (SELECT count(*) FROM public.cr_admin_users) + (SELECT count(*) FROM public.ac_admin_users) >= 1 THEN 0 ELSE 1 END)
  UNION ALL SELECT 'cr_client_code_seq_ok', (SELECT CASE WHEN (SELECT last_value FROM public.cr_client_code_seq) >= COALESCE((SELECT MAX(substring(client_code from 5)::bigint) FROM public.cr_clients WHERE client_code ~ '^CLI-[0-9]+$'), 1) THEN 0 ELSE 1 END)
) flds
UNION ALL
-- 4. Foreign Key Orphan & Unique Sanity Checks Across Target Tables
SELECT '4_FK_UNIQUE', chk, CASE WHEN cnt = 0 THEN 'PASS' ELSE 'FAIL' END, 'violations=' || cnt
FROM (
  SELECT 'cr_invitations_fk_event' chk, (SELECT count(*) FROM public.cr_invitations WHERE event_id NOT IN (SELECT id FROM public.cr_events)) cnt
  UNION ALL SELECT 'cr_sections_fk_inv', (SELECT count(*) FROM public.cr_sections WHERE invitation_id NOT IN (SELECT id FROM public.cr_invitations))
  UNION ALL SELECT 'cr_wishes_fk_inv', (SELECT count(*) FROM public.cr_wishes WHERE invitation_id NOT IN (SELECT id FROM public.cr_invitations))
  UNION ALL SELECT 'ac_events_fk_recipe', (SELECT count(*) FROM public.ac_events WHERE film_recipe_id NOT IN (SELECT id FROM public.ac_film_recipes))
  UNION ALL SELECT 'ac_photos_fk_event', (SELECT count(*) FROM public.ac_photos WHERE event_id NOT IN (SELECT id FROM public.ac_events))
  UNION ALL SELECT 'ac_contributors_fk_event', (SELECT count(*) FROM public.ac_contributors WHERE event_id NOT IN (SELECT id FROM public.ac_events))
  UNION ALL SELECT 'ac_sessions_fk_event', (SELECT count(*) FROM public.ac_client_sessions WHERE event_id NOT IN (SELECT id FROM public.ac_events))
  UNION ALL SELECT 'unique_cr_events_slug', (SELECT count(*) - count(DISTINCT slug) FROM public.cr_events)
  UNION ALL SELECT 'unique_ac_events_slug', (SELECT count(*) - count(DISTINCT slug) FROM public.ac_events)
  UNION ALL SELECT 'unique_ac_sessions_token', (SELECT count(*) - count(DISTINCT session_token) FROM public.ac_client_sessions)
) fk_uq;
```

### 7.5 `03_reverse_sync_all.sql` (Post-Cutover Disaster Recovery Only)
```sql
BEGIN;

-- 1. Clients (clamps 'archived' -> 'inactive' to satisfy legacy CHECK constraint)
INSERT INTO public.clients (id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at)
SELECT id, client_code, name, contact_name, whatsapp, email, notes,
  CASE WHEN status IN ('active', 'inactive') THEN status ELSE 'inactive' END,
  created_at, updated_at
FROM public.cr_clients
ON CONFLICT (id) DO UPDATE SET
  client_code = EXCLUDED.client_code, name = EXCLUDED.name, contact_name = EXCLUDED.contact_name,
  whatsapp = EXCLUDED.whatsapp, email = EXCLUDED.email, notes = EXCLUDED.notes,
  status = EXCLUDED.status, updated_at = EXCLUDED.updated_at;

-- 2. Cerita Raya Events (+ fallback legacy camera NOT NULL placeholders for brand-new post-cutover events)
INSERT INTO public.events (
  id, event_id, slug, name, event_type, event_date, client_id,
  pin_hash, photos_per_guest, max_contributors, retention_months, expires_at, film_recipe_id, state,
  created_at, updated_at
)
SELECT
  ce.id, ce.event_id, ce.slug, ce.name, ce.event_type::public.event_type, ce.event_date,
  COALESCE(ce.client_id, '00000000-0000-0000-0000-000000000001'::uuid),
  'legacy-reverse-sync-placeholder', 10, 50, 3, (now() + interval '1 year'),
  (SELECT id FROM public.film_recipes LIMIT 1), 'draft'::public.event_state,
  ce.created_at, ce.updated_at
FROM public.cr_events ce
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug, name = EXCLUDED.name, event_date = EXCLUDED.event_date,
  client_id = EXCLUDED.client_id, updated_at = EXCLUDED.updated_at;

INSERT INTO public.event_services (event_id, service_id, status, configuration)
SELECT ce.id, s.id, 'active', '{}'::jsonb
FROM public.cr_events ce CROSS JOIN public.services s
WHERE s.slug = 'wedding-invitation'
ON CONFLICT (event_id, service_id) DO NOTHING;

-- 3. Templates, Invitations, Sections, Wishes, CR Admin Users
INSERT INTO public.wedding_invitation_templates (id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at)
SELECT id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at FROM public.cr_templates
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug, name = EXCLUDED.name, description = EXCLUDED.description,
  thumbnail_url = EXCLUDED.thumbnail_url, preview_url = EXCLUDED.preview_url,
  is_active = EXCLUDED.is_active, updated_at = EXCLUDED.updated_at;

INSERT INTO public.wedding_invitations (id, event_id, template_id, status, created_at, updated_at)
SELECT id, event_id, template_id, status, created_at, updated_at FROM public.cr_invitations
ON CONFLICT (id) DO UPDATE SET template_id = EXCLUDED.template_id, status = EXCLUDED.status, updated_at = EXCLUDED.updated_at;

INSERT INTO public.wedding_invitation_sections (id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at)
SELECT id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at FROM public.cr_sections
ON CONFLICT (id) DO UPDATE SET enabled = EXCLUDED.enabled, sort_order = EXCLUDED.sort_order, data = EXCLUDED.data, updated_at = EXCLUDED.updated_at;

INSERT INTO public.wedding_wishes (id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at)
SELECT id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at FROM public.cr_wishes
ON CONFLICT (id) DO UPDATE SET guest_name = EXCLUDED.guest_name, message = EXCLUDED.message, attendance = EXCLUDED.attendance, is_visible = EXCLUDED.is_visible, updated_at = EXCLUDED.updated_at;

INSERT INTO public.admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::public.admin_role, created_at FROM public.cr_admin_users
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, role = EXCLUDED.role;

-- 4. Film Recipes & AlbumCerita Events (preserves existing client_id, falls back to CLI-0000 for post-cutover new events)
INSERT INTO public.film_recipes (id, name, slug, description, settings, active, created_at)
SELECT id, name, slug, description, settings, active, created_at FROM public.ac_film_recipes
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, slug = EXCLUDED.slug, description = EXCLUDED.description, settings = EXCLUDED.settings, active = EXCLUDED.active;

INSERT INTO public.events (
  id, event_id, slug, name, event_type, state, is_published, published_at, auto_publish_at,
  cover_image_url, event_date, venue, welcome_message, host_name, theme,
  photos_per_guest, max_contributors, retention_months, expires_at,
  film_recipe_id, client_id, pin_hash, guest_pin, guest_pin_hash, host_pin_hash, host_pin_encrypted,
  created_at, updated_at
)
SELECT
  ae.id, ae.event_id, ae.slug, ae.name, ae.event_type::public.event_type, ae.state::public.event_state,
  ae.is_published, ae.published_at, ae.auto_publish_at, ae.cover_image_url, ae.event_date, ae.venue,
  ae.welcome_message, ae.host_name, ae.theme, ae.photos_per_guest, ae.max_contributors, ae.retention_months,
  ae.expires_at, ae.film_recipe_id, '00000000-0000-0000-0000-000000000001'::uuid,
  COALESCE(ae.pin_hash, ae.guest_pin_hash, 'legacy-reverse-sync-placeholder'),
  ae.guest_pin, ae.guest_pin_hash, ae.host_pin_hash, ae.host_pin_encrypted, ae.created_at, ae.updated_at
FROM public.ac_events ae
ON CONFLICT (id) DO UPDATE SET
  slug = EXCLUDED.slug, name = EXCLUDED.name, state = EXCLUDED.state,
  is_published = EXCLUDED.is_published, published_at = EXCLUDED.published_at,
  auto_publish_at = EXCLUDED.auto_publish_at, cover_image_url = EXCLUDED.cover_image_url,
  event_date = EXCLUDED.event_date, venue = EXCLUDED.venue, welcome_message = EXCLUDED.welcome_message,
  host_name = EXCLUDED.host_name, theme = EXCLUDED.theme, photos_per_guest = EXCLUDED.photos_per_guest,
  max_contributors = EXCLUDED.max_contributors, retention_months = EXCLUDED.retention_months,
  expires_at = EXCLUDED.expires_at, film_recipe_id = EXCLUDED.film_recipe_id,
  pin_hash = EXCLUDED.pin_hash, guest_pin = EXCLUDED.guest_pin,
  guest_pin_hash = EXCLUDED.guest_pin_hash, host_pin_hash = EXCLUDED.host_pin_hash,
  host_pin_encrypted = EXCLUDED.host_pin_encrypted, updated_at = EXCLUDED.updated_at;

INSERT INTO public.event_services (event_id, service_id, status, configuration)
SELECT ae.id, s.id, 'active', '{}'::jsonb
FROM public.ac_events ae CROSS JOIN public.services s
WHERE s.slug = 'disposable-camera'
ON CONFLICT (event_id, service_id) DO NOTHING;

-- 5. Photos, Contributors, Client Sessions, PIN Attempts, AC Admin Users
INSERT INTO public.photos (
  id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
  original_url, thumbnail_url, file_size_bytes, width, height, is_hidden, deleted_at, uploaded_at
)
SELECT id, event_id, guest_token, guest_name, storage_path, thumbnail_path,
  original_url, thumbnail_url, file_size_bytes, width, height, is_hidden, deleted_at, uploaded_at
FROM public.ac_photos
ON CONFLICT (id) DO UPDATE SET is_hidden = EXCLUDED.is_hidden, deleted_at = EXCLUDED.deleted_at;

INSERT INTO public.contributors (id, event_id, display_name, created_at, roll_developed_at)
SELECT id, event_id, display_name, created_at, roll_developed_at FROM public.ac_contributors
ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, roll_developed_at = EXCLUDED.roll_developed_at;

INSERT INTO public.client_sessions (id, event_id, session_token, ip_address, expires_at, created_at)
SELECT id, event_id, session_token, ip_address, expires_at, created_at FROM public.ac_client_sessions
ON CONFLICT (id) DO UPDATE SET expires_at = EXCLUDED.expires_at;

INSERT INTO public.pin_attempts (id, ip_address, event_id, target_slug, succeeded, attempted_at)
SELECT id, ip_address, event_id, target_slug, succeeded, attempted_at FROM public.ac_pin_attempts
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::public.admin_role, created_at FROM public.ac_admin_users
ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, role = EXCLUDED.role;

COMMIT;
```

---

## 8. Final GO / NO-GO Decision

**GO — APPROVED TO BEGIN IMPLEMENTATION PREPARATION.**

- This authorization approves creating `byceritaraya/ceritaraya-invitation` and `byceritaraya/albumcerita`, refactoring queries to `cr_*` / `ac_*`, implementing `requireCrAdmin()` / `requireAcAdmin()` Server Action guards, setting up off-host CI Docker builds, and performing SSH infrastructure discovery + `pg_dump` + VPS load testing.
- **This does NOT authorize production migration or production deployment.** Production database execution and Caddy cutover remain strictly gated on passing every item in Section 4 (Deployment Checklist) and achieving 100% `PASS` results across Section 7.4.
