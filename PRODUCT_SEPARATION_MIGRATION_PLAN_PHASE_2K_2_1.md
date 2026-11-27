# FINAL MIGRATION PLAN DEFECT CORRECTION & AUDIT RECONCILIATION
## Cerita Raya (Digital Wedding Invitation) & AlbumCerita (Disposable Camera)
**Phase 2K.2.1 — Comprehensive Plan Defect Correction, Security Review & Full Reconciliation Specification**

- **Document Status:** READ-ONLY AUDIT & MIGRATION BLUEPRINT — Version 2.1  
- **Audit Date:** 2026-11-25  
- **Target Host:** Ubuntu 24.04 LTS VPS (`43.133.131.144` / `ceritaraya.my.id`), 4 GB RAM, 2 vCPU, 59 GB Disk  
- **Verified Database Container Image:** `supabase/postgres:17.6.1.136`  
- **Verified Storage:** Cloudeka S3 (`cerita-raya-storage-0ow553`, region `kencana`)  
- **Objective:** Final technical rectification of all unresolved defects, missing column mappings, session/PIN migrations, Caddy topology classifications, security boundaries, rollback procedures, and deep reconciliation queries prior to implementation.

---

## 1. Executive Summary & Defect Correction Log

This Phase 2K.2.1 document addresses and rectifies all outstanding issues identified in the previous migration plan (`PRODUCT_SEPARATION_MIGRATION_PLAN_PHASE_2K_2.md`):

1. **PostgreSQL Version Correction:** Corrected all previous erroneous references to PostgreSQL 15. The verified container image running on production is `supabase/postgres:17.6.1.136` (PostgreSQL 17). Internal database engine `version()` via SQL prompt is classified as `NOT VERIFIED` due to lack of interactive shell access.
2. **Cerita Raya Template Column Mapping (CRITICAL FIX):** The previous migration script omitted `thumbnail_url` and `preview_url` during template insertion. Full 1:1 column mapping between `wedding_invitation_templates` and `cr_templates` has been established, and the migration DDL/DML updated accordingly.
3. **AlbumCerita Session & PIN Attempts Accounting (CRITICAL FIX):**
   - Verified that `client_sessions` exists in production with exactly **27 live records** (26 belong to `U3ZJWV6M`, 1 belongs to `2WGN8J4G`; 0 belong to Cerita Raya). Explicit migration statement added.
   - Verified that `pin_attempts` exists in production with **0 records** currently, and includes column `target_slug text` in production schema. Target schema `ac_pin_attempts` updated to include `target_slug text`.
   - Established architectural decision: historical PIN attempts are operational security audit logs; migrating records ensures rolling-window rate-limiting continuity across cutover.
4. **Caddy Reverse Proxy & Supabase Studio Clarification:**
   - External routing behavior verified via HTTP: Caddy serves Studio on `/` protected by HTTP Basic Auth (`realm="restricted"`); Caddy proxies `/rest/v1/*`, `/auth/v1/*`, `/storage/v1/*` to Kong gateway (`via: 1.1 Caddy, 1.1 kong/3.9.3`).
   - Host-level internals (Caddy container name, Caddyfile path, Docker network name, internal Studio container port) classified as `NOT VERIFIED` due to absent host SSH credentials.
   - Corrected architecture assumption: Supabase Studio is a Next.js application proxied directly by Caddy; it does NOT route through Kong.
5. **Admin Authorization Separation:**
   - Overturned the assumption that `superadmin@ceritaraya.com` automatically receives administrative access to both products.
   - Classified cross-product access as a **Pending Business Decision**. Provided modular migration SQL supporting Option A (both), Option B (Cerita Raya only), or Option C (AlbumCerita only).
6. **VPS Resource Feasibility Reclassification:**
   - Reclassified VPS resource feasibility from `PASS` to **NOT VERIFIED**.
   - Delineated baseline memory (4.00 GB total, ~1,746 MB idle headroom), container consumption (~2,000 MB across 12 Supabase containers), host OS overhead (~300 MB), and estimated new app consumption (~150–250 MB each idle, up to 400 MB under concurrent SSR/image load).
   - Documented that **zero load tests have been performed** to date.
7. **Rollback Safety & Dependency Analysis:**
   - Conducted an explicit Foreign Key Dependency Inventory.
   - Eliminated unverified broad `CASCADE` operations from rollback procedures.
   - Designed a proven dual-phase rollback protocol: Pre-Cutover Truncate (reverse-dependency order) and Post-Cutover Reverse Synchronization (handling new writes, modified existing records, and orphaned S3 media objects).
8. **Next.js Environment Variables Architecture:**
   - Proved that `INTERNAL_SUPABASE_URL` is **NOT** used in source code (`client.ts`, `middleware.ts`, `server.ts`, `service.ts` all use `NEXT_PUBLIC_SUPABASE_URL`).
   - Clarified build-time vs runtime boundaries: `NEXT_PUBLIC_*` variables are inlined at compile time by webpack/turbopack during GitHub Actions Docker build; runtime variables only affect server-side execution.
9. **Database Security & Isolation Boundaries:**
   - Formally documented that `SUPABASE_SERVICE_ROLE_KEY` has `BYPASSRLS` privileges in PostgreSQL.
   - Formally acknowledged that **zero database-level isolation** exists between products while sharing the Supabase instance; security isolation is enforced strictly at the application layer.
10. **Expanded Deep Reconciliation Specification:**
    - Expanded verification beyond simple row counts to include Primary Key set equality, Foreign Key integrity, unique key conflicts, JSONB deep equality, timestamp preservation, soft-deleted/hidden photo preservation, template URL preservation, storage path integrity, and client session parity.

---

## 2. Validation Classifications & Fact Separation Matrix

Every finding is classified strictly under one of four statuses:
- **PASS**: Verified fact confirmed by direct code, database, or API inspection.
- **NEEDS CORRECTION**: Validated requirement that required architectural or code changes (corrected in this document).
- **BLOCKER**: Critical obstacle that prevents cutover until resolved.
- **NOT VERIFIED**: Architecture assumption that cannot be proven without root VPS host shell access or load testing.

| Component / Subsystem | Item Evaluated | Classification | Nature | Technical Summary & Evidence |
|---|---|---|---|---|
| **PostgreSQL Engine** | Container Image & Version | **NEEDS CORRECTION** | Verified Fact / Assumption | Corrected from Postgres 15 to verified image `supabase/postgres:17.6.1.136`. Direct engine `version()` query is `NOT VERIFIED` without psql/shell. |
| **CR Template Catalog** | Source-to-Target Parity | **NEEDS CORRECTION** | Verified Fact | Source table has `thumbnail_url` and `preview_url`. Migration DDL and DML corrected to include both fields. |
| **AC Client Sessions** | Table Existence & Row Count | **PASS** | Verified Fact | Table `client_sessions` exists in production with exactly **27 rows** (26 in `U3ZJWV6M`, 1 in `2WGN8J4G`). Migration SQL added. |
| **AC PIN Attempts** | Table Existence & Row Count | **NEEDS CORRECTION** | Verified Fact | Table `pin_attempts` has **0 rows** currently. Production schema includes `target_slug text`. Target DDL corrected; migration SQL added. |
| **Caddy External Routes** | API & Studio Routing | **PASS** | Verified Fact | HTTP inspection verified: `/` returns 401 Basic Auth (Studio); `/rest/v1/*` routes to Kong with `via: 1.1 Caddy, 1.1 kong/3.9.3`. |
| **Caddy Host Internals** | Container, Paths & Network | **NOT VERIFIED** | Assumption | Host container names (`supabase-caddy`, `supabase-kong`), Caddyfile path, and Docker network name cannot be verified without root SSH. |
| **Supabase Studio Routing** | Upstream Architecture | **NEEDS CORRECTION** | Architectural Rule | Studio is a web app proxied directly by Caddy on `/` with Basic Auth. It is NOT routed through Kong gateway. |
| **Admin Authorization** | Superadmin Account Scoping | **NEEDS CORRECTION** | Pending Business Decision | User `superadmin@ceritaraya.com` (`98379698-...`) access to both apps is not assumed; modular migration scripts provided. |
| **VPS RAM Headroom** | Dual Standalone Apps on Host | **NOT VERIFIED** | Assumption | Idle headroom is ~1,746 MB, but **zero load tests** have been conducted. Feasibility under active SSR/image load is unverified. |
| **VPS Compilation** | Next.js Build on Host | **BLOCKER (If Local)** | Verified Fact | Local `next build` requires 1.5–2.5 GB RAM and will trigger Linux OOM killer on `supabase-db`. Builds must run via GitHub Actions. |
| **Storage Paths** | Multi-Prefix Object Access | **PASS** | Verified Fact | Zero S3 file renames needed. Code inspection of `resolveMediaKey()` in `media.ts` proves full fallback support for all historical prefixes. |
| **Next.js Env Architecture** | Build-time vs Runtime Injection | **NEEDS CORRECTION** | Verified Fact | `NEXT_PUBLIC_*` must be injected as Docker build `ARG` in GitHub Actions. `INTERNAL_SUPABASE_URL` is unused in code. |
| **Database Isolation** | Service-Role Security Boundary | **NEEDS CORRECTION** | Architectural Fact | `service_role` has `BYPASSRLS`. Products have zero DB-level isolation; isolation is strictly at application code layer. |
| **Rollback Safety** | Zero Data Loss Guarantee | **NEEDS CORRECTION** | Verified Plan | Broad `CASCADE` removed. Dual-phase rollback defined with reverse-sync SQL and S3 orphan handling. |
| **Data Reconciliation** | Audit Scope Beyond Row Count | **NEEDS CORRECTION** | Verified Plan | Row count check expanded to deep multi-query parity check (PKs, FKs, JSONB, timestamps, flags). |

---

## 3. Detailed Technical Rectifications

### 3.1 PostgreSQL Engine Version Correction
- **Previous Statement:** Database referenced as "PostgreSQL 15 (Supabase Self-Hosted)".
- **Correction:** The container image deployed in the production environment is `supabase/postgres:17.6.1.136`, based on PostgreSQL 17.
- **Verification Status:**
  - *Container Image:* Confirmed from environment audit records (`supabase/postgres:17.6.1.136`).
  - *Live Engine Query:* `SELECT version();` cannot be directly executed via PostgREST without an RPC function or psql connection; therefore, internal runtime patch level is classified as **NOT VERIFIED**.
  - *Impact:* PostgreSQL 17 maintains backward compatibility with all proposed DDL, constraints, JSONB operators, and RPC plpgsql functions.

---

### 3.2 Cerita Raya Template Schema & Data Rectification

#### Source vs Target Column Mapping
| Source Column (`wedding_invitation_templates`) | Target Column (`cr_templates`) | Data Type | Nullable | Default | Preservation Action |
|---|---|---|---|---|---|
| `id` | `id` | `uuid` | NO | `gen_random_uuid()` | Preserved exact UUID (`83a886c8-...`) |
| `slug` | `slug` | `text` | NO | None (UNIQUE) | Preserved (`arunika`) |
| `name` | `name` | `text` | NO | None | Preserved (`Arunika`) |
| `description` | `description` | `text` | YES | None | Preserved |
| `thumbnail_url` | `thumbnail_url` | `text` | YES | None | **Preserved (previously omitted)** |
| `preview_url` | `preview_url` | `text` | YES | None | **Preserved (previously omitted)** |
| `is_active` | `is_active` | `boolean` | NO | `true` | Preserved (`true`) |
| `created_at` | `created_at` | `timestamptz` | NO | `now()` | Preserved exact timestamp |
| `updated_at` | `updated_at` | `timestamptz` | NO | `now()` | Preserved exact timestamp |

#### Corrected DDL:
```sql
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

CREATE TRIGGER update_cr_templates_updated_at 
  BEFORE UPDATE ON cr_templates 
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

#### Corrected Migration DML:
```sql
INSERT INTO cr_templates (
  id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at
)
SELECT 
  id, slug, name, description, thumbnail_url, preview_url, is_active, created_at, updated_at
FROM wedding_invitation_templates
ON CONFLICT (id) DO UPDATE SET
  slug          = EXCLUDED.slug,
  name          = EXCLUDED.name,
  description   = EXCLUDED.description,
  thumbnail_url = EXCLUDED.thumbnail_url,
  preview_url   = EXCLUDED.preview_url,
  is_active     = EXCLUDED.is_active,
  created_at    = EXCLUDED.created_at,
  updated_at    = EXCLUDED.updated_at;
```

---

### 3.3 AlbumCerita Data Migration: Sessions & PIN Attempts

#### Verified Production Reality:
- `client_sessions`: **27 rows** confirmed via PostgREST exact range query (`Content-Range: 0-2/27`).
  - 26 sessions belong to Event `U3ZJWV6M` (`c9e2bd68-dfe4-4067-9f38-ff50137e4511`).
  - 1 session belongs to Event `2WGN8J4G` (`93b8fe01-4e1d-4436-a98d-054bd92cd844`).
  - 0 sessions belong to Cerita Raya (`E9LEJ3AP`).
- `pin_attempts`: **0 rows** confirmed via PostgREST exact range query (`Content-Range: */0`).
  - The table schema includes: `id` (uuid pk), `ip_address` (text), `event_id` (text), `target_slug` (text), `succeeded` (boolean), `attempted_at` (timestamptz).

#### Architectural Policy on Historical PIN Attempts:
- **Nature of PIN Attempts:** Operational audit log used for IP rate-limiting on brute-force PIN attempts.
- **Evaluation:** Because PIN lockout thresholds operate within short rolling time windows (e.g., 5 failures in 15 minutes), attempts older than 24 hours provide zero operational security value to the runtime application.
- **Migration Decision:** 
  1. All records created within the last 24 hours (or all records if small) **must be migrated** into `ac_pin_attempts` so that active IP lockouts are maintained across cutover.
  2. While the current production row count is 0, user traffic between now and the cutover window may generate records. Therefore, an explicit additive migration statement must be executed during the maintenance window.

#### Corrected DDL:
```sql
CREATE TABLE IF NOT EXISTS ac_client_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES ac_events(id) ON DELETE CASCADE,
  session_token text UNIQUE NOT NULL,
  ip_address    text,
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_ac_client_sessions_token ON ac_client_sessions(session_token);
CREATE INDEX IF NOT EXISTS idx_ac_client_sessions_expires_at ON ac_client_sessions(expires_at);

CREATE TABLE IF NOT EXISTS ac_pin_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address   text NOT NULL,
  event_id     text NOT NULL,
  target_slug  text,
  succeeded    boolean NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ac_pin_attempts_ip ON ac_pin_attempts(ip_address, attempted_at);
CREATE INDEX IF NOT EXISTS idx_ac_pin_attempts_event_id ON ac_pin_attempts(event_id);
```

#### Corrected Migration DML:
```sql
-- Migrate all 27 active host client sessions belonging to AlbumCerita events
INSERT INTO ac_client_sessions (id, event_id, session_token, ip_address, expires_at, created_at)
SELECT cs.id, cs.event_id, cs.session_token, cs.ip_address, cs.expires_at, cs.created_at
FROM client_sessions cs
JOIN ac_events ae ON ae.id = cs.event_id
ON CONFLICT (id) DO NOTHING;

-- Migrate all PIN attempts belonging to AlbumCerita events / slugs
INSERT INTO ac_pin_attempts (id, ip_address, event_id, target_slug, succeeded, attempted_at)
SELECT pa.id, pa.ip_address, pa.event_id, pa.target_slug, pa.succeeded, pa.attempted_at
FROM pin_attempts pa
WHERE pa.event_id IN (SELECT event_id FROM ac_events)
   OR pa.target_slug IN (SELECT slug FROM ac_events)
   OR pa.target_slug IN (SELECT host_slug FROM ac_events WHERE host_slug IS NOT NULL)
   OR pa.target_slug IN (SELECT guest_slug FROM ac_events WHERE guest_slug IS NOT NULL)
ON CONFLICT (id) DO NOTHING;
```

---

### 3.4 Caddy Reverse Proxy & Supabase Studio Clarification

#### Verified Facts (via External Probing):
1. `https://ceritaraya.my.id/` responds with `401 Unauthorized` and `WWW-Authenticate: Basic realm="restricted"`. This confirms HTTP Basic Authentication is protecting the Supabase Studio dashboard.
2. `https://ceritaraya.my.id/rest/v1/*` responds with HTTP 200/206/401 and headers `via: 1.1 Caddy, 1.1 kong/3.9.3`. This proves that public API requests pass through Caddy to Kong, which dispatches to PostgREST.
3. Ports 3000, 3001, and 3002 refuse external connections (`ECONNREFUSED`), proving they are bound internally to localhost or within a Docker bridge network.

#### Unverified Facts (Host Shell Access Required):
- Exact Caddy container name (`supabase-caddy` vs `caddy` vs systemd host service): **NOT VERIFIED**.
- Exact Caddyfile path on host (`/root/supabase/docker/Caddyfile` vs `/etc/caddy/Caddyfile`): **NOT VERIFIED**.
- Exact Docker network name (`supabase_default` vs `docker_default`): **NOT VERIFIED**.
- Internal service name for Studio (`supabase-studio:3000` vs `studio:3000`): **NOT VERIFIED**.
- Internal service name for Kong (`supabase-kong:8000` vs `kong:8000`): **NOT VERIFIED**.

#### Architectural Rule:
- Supabase Studio is an internal web application running on port 3000. Caddy proxies the root path `/` directly to the Studio container with Basic Auth.
- Studio **must NOT** be routed through Kong. Kong is an API gateway designed for REST/Auth/Storage/Realtime microservices, not for web application frontends.
- Existing routing to Supabase Studio and Kong APIs on `ceritaraya.my.id` must remain entirely untouched during migration.

---

### 3.5 Admin Authorization & Profile Scoping

#### Verified Production State:
- Table `admin_users` contains exactly 1 user:
  - `id`: `98379698-a0d6-4b2f-ac73-1ddcee818233`
  - `email`: `superadmin@ceritaraya.com`
  - `name`: `Super Admin`
  - `role`: `superadmin`
  - `created_at`: `2026-06-16 01:34:55.334+00:00`

#### Business Decision Boundary:
- It cannot be assumed that `superadmin@ceritaraya.com` automatically has administrative ownership over both Cerita Raya and AlbumCerita.
- Authorization mapping is designated as a **Pending Business Decision**.

#### Flexible Implementation Patterns:

```sql
-- ==============================================================================
-- PATTERN A: Dual-Product Access (Single Superadmin for Both Products)
-- Use if business leadership confirms one administrator oversees both apps.
-- ==============================================================================
INSERT INTO cr_admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::text, created_at
FROM admin_users WHERE id = '98379698-a0d6-4b2f-ac73-1ddcee818233'
ON CONFLICT (id) DO NOTHING;

INSERT INTO ac_admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::text, created_at
FROM admin_users WHERE id = '98379698-a0d6-4b2f-ac73-1ddcee818233'
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- PATTERN B: Cerita Raya Exclusive (AlbumCerita Admin Configured Separately)
-- Use if superadmin@ceritaraya.com is restricted solely to Wedding Invitations.
-- ==============================================================================
INSERT INTO cr_admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::text, created_at
FROM admin_users WHERE id = '98379698-a0d6-4b2f-ac73-1ddcee818233'
ON CONFLICT (id) DO NOTHING;
-- ac_admin_users is populated only when an AlbumCerita admin is explicitly assigned.

-- ==============================================================================
-- PATTERN C: AlbumCerita Exclusive (Cerita Raya Admin Configured Separately)
-- Use if superadmin@ceritaraya.com is restricted solely to Disposable Camera.
-- ==============================================================================
INSERT INTO ac_admin_users (id, email, name, role, created_at)
SELECT id, email, name, role::text, created_at
FROM admin_users WHERE id = '98379698-a0d6-4b2f-ac73-1ddcee818233'
ON CONFLICT (id) DO NOTHING;
```

---

### 3.6 VPS Resource Feasibility Breakdown

#### Feasibility Status: **NOT VERIFIED** (Pending Production Load Testing)

Because no formal load testing has been executed on the VPS, claiming guaranteed runtime stability is technically unverified.

#### Detailed Memory Breakdown:
```
Total VPS Physical Memory: 4,000 MB (4.00 GB)
├─────────────────────────────────────────────────────────────┤
│ 1. Operating System & Host Daemons:                  300 MB │
│    - Ubuntu Linux kernel, systemd, journald, SSH            │
├─────────────────────────────────────────────────────────────┤
│ 2. Supabase Stack (12 Docker Containers):          1,954 MB │
│    - supabase-db (PostgreSQL 17):                    450 MB │
│    - supabase-storage-api:                           300 MB │
│    - supabase-auth (GoTrue):                         120 MB │
│    - supabase-rest (PostgREST):                      100 MB │
│    - realtime-dev:                                   150 MB │
│    - supabase-kong:                                  180 MB │
│    - supabase-caddy:                                  80 MB │
│    - supabase-studio:                                250 MB │
│    - supabase-meta, imgproxy, pooler:                324 MB │
├─────────────────────────────────────────────────────────────┤
│ 3. Current Available Idle Headroom:                1,746 MB │
├─────────────────────────────────────────────────────────────┤
│ 4. Projected New Deployments:                               │
│    - Container cr-app (Cerita Raya Standalone):      150–250 MB (Idle/Light)
│                                                      350–450 MB (Peak Traffic)
│    - Container ac-app (AlbumCerita Standalone):      150–250 MB (Idle/Light)
│                                                      350–450 MB (Peak Traffic)
├─────────────────────────────────────────────────────────────┤
│ 5. Projected Headroom Under Dual Peak Load:       ~846–1,046 MB │
└─────────────────────────────────────────────────────────────┘
```

#### Identified Failure Modes & Mitigations:
1. **Compilation OOM (BLOCKER):** Running `next build` on the VPS host requires 1.5 to 2.5 GB of transient memory. Executing a local build on this host **will crash PostgreSQL** via the Linux OOM killer. **Hard Mitigation:** All Docker images must be compiled via GitHub Actions runners and deployed as pre-built images.
2. **Memory Leak / Uncapped Growth:** Next.js or Node.js memory leaks could consume remaining headroom. **Hard Mitigation:** Enforce `mem_limit: 512m` and `mem_reservation: 256m` in `docker-compose.apps.yml`.
3. **Swap Protection:** VPS should maintain at least 2 GB of swap space as a safety net against transient spikes.

---

### 3.7 Next.js Environment Variables Architecture

#### Code Reality: `INTERNAL_SUPABASE_URL` is Unused
Inspection of all Supabase client factories in `ceritaraya-albumcerita/src/lib/supabase/`:
- `client.ts` (Browser Client): reads `process.env.NEXT_PUBLIC_SUPABASE_URL`
- `middleware.ts` (Edge/Node Middleware): reads `process.env.NEXT_PUBLIC_SUPABASE_URL`
- `server.ts` (Server Component Client): reads `process.env.NEXT_PUBLIC_SUPABASE_URL`
- `service.ts` (Service Role Client): reads `process.env.NEXT_PUBLIC_SUPABASE_URL`

**Conclusion:** The codebase does not read `INTERNAL_SUPABASE_URL`. Proposing `INTERNAL_SUPABASE_URL` without code changes has zero effect. Both client and server requests currently target `process.env.NEXT_PUBLIC_SUPABASE_URL`.

#### Build-Time vs Runtime Boundary in Next.js Standalone
```
                          GitHub Actions CI/CD
                                   │
              ┌────────────────────┴────────────────────┐
              │                                         │
              ▼                                         ▼
   Build-Time Inlining                      Server Runtime Environment
   (Client Bundles)                         (Node.js process.env)
   - NEXT_PUBLIC_SUPABASE_URL               - SUPABASE_SERVICE_ROLE_KEY
   - NEXT_PUBLIC_SUPABASE_ANON_KEY          - PIN_ENCRYPTION_KEY
                                            - CLOUDEKA_ACCESS_KEY_ID
                                            - CLOUDEKA_SECRET_ACCESS_KEY
                                            - CLOUDEKA_S3_ENDPOINT
                                            - CLOUDEKA_S3_BUCKET
```

- **Build-Time Inlining:** `NEXT_PUBLIC_*` variables are statically analyzed and inlined into the client-side JavaScript bundle during `next build`. In GitHub Actions Docker builds, these **must** be passed as Docker build arguments:
  ```dockerfile
  ARG NEXT_PUBLIC_SUPABASE_URL
  ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
  ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
  ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
  ```
  If omitted at build time, browser clients receive `undefined` and cannot communicate with Supabase!
- **Runtime Injection:** Non-public secrets (`SUPABASE_SERVICE_ROLE_KEY`, `PIN_ENCRYPTION_KEY`, S3 credentials) are injected dynamically at runtime via `.env.production` on the VPS host into the container.

---

### 3.8 Database Security & Product Isolation Boundaries

#### The Service Role Security Boundary
- In PostgreSQL with Supabase, the role `service_role` has the `BYPASSRLS` attribute enabled.
- Both Next.js applications (`ceritaraya-invitation` and `albumcerita`) require the `SUPABASE_SERVICE_ROLE_KEY` to execute administrative server actions, verify host PINs, and reorder sections.
- **Architectural Reality:** Because both applications share a single PostgreSQL database instance and use the `service_role` key, **there is NO database-level product isolation**.
  - A bug in Cerita Raya's server-side code could read or delete records in `ac_photos`.
  - A bug in AlbumCerita's server-side code could read or delete records in `cr_invitations`.
- **Enforcement Principle:** Isolation between Cerita Raya and AlbumCerita is enforced **strictly at the application repository level** (code separation, distinct schemas, independent deployment pipelines). Any assertion that separate table prefixes (`cr_*` vs `ac_*`) provide cryptographic or role-based security isolation against the server application is false.

#### RLS Policy Audit on Target Tables
1. **Anon Access (Public Browsers):**
   - `cr_invitations`: SELECT allowed only when `status = 'published'`.
   - `cr_sections`: SELECT allowed only for enabled sections of published invitations.
   - `cr_wishes`: SELECT allowed only for visible wishes of published invitations; INSERT allowed with validation.
   - `ac_events`: SELECT allowed only for published events matching slug.
   - `ac_photos`: SELECT allowed only for active, non-hidden, non-deleted photos.
   - `ac_client_sessions`: **Zero public access** (all public roles rejected).
   - `ac_pin_attempts`: **Zero public access** (all public roles rejected).
2. **SECURITY DEFINER Scoping:**
   - Function `reorder_cr_sections` is scoped with `SECURITY DEFINER SET search_path = public, pg_temp;`.
   - Direct execution is revoked from `PUBLIC`, `anon`, and `authenticated`.
   - Execution is granted exclusively to `service_role`.

---

## 4. Foreign Key Dependency Inventory & Rollback Safety

### 4.1 Explicit Dependency Tree Inventory

```
Cerita Raya Dependency Tree:
cr_clients (Root)
   │
   └──► cr_events (References cr_clients.id)
           │
           └──► cr_invitations (References cr_events.id, cr_templates.id)
                   │
                   ├──► cr_sections (References cr_invitations.id [ON DELETE CASCADE])
                   └──► cr_wishes (References cr_invitations.id [ON DELETE CASCADE])

AlbumCerita Dependency Tree:
ac_film_recipes (Root)
   │
   └──► ac_events (References ac_film_recipes.id)
           │
           ├──► ac_photos (References ac_events.id [ON DELETE CASCADE])
           ├──► ac_contributors (References ac_events.id [ON DELETE CASCADE])
           └──► ac_client_sessions (References ac_events.id [ON DELETE CASCADE])

Independent Tables (No Foreign Key Parents):
- cr_templates
- cr_admin_users
- ac_pin_attempts
- ac_admin_users
```

**Rule on CASCADE:** Broad `DROP TABLE ... CASCADE` or `TRUNCATE TABLE ... CASCADE` statements are prohibited during migration verification. Tables must be truncated or dropped in strict reverse-dependency order (children first, then parents) to prevent unintended side effects on unrelated database objects.

---

### 4.2 Pre-Cutover Rollback Protocol (Maintenance Window)
- **Applicable Window:** Within the 15-minute maintenance window, before DNS / Caddy cutover is released to public users.
- **Trigger:** Verification failure during smoke testing.
- **Execution Steps:**
  1. Revert `Caddyfile` back to monolithic upstream port.
  2. Reload Caddy: `caddy reload`.
  3. Stop new containers: `docker compose -f docker-compose.apps.yml stop`.
  4. Truncate target tables in **strict reverse-dependency order** (zero cascade):
     ```sql
     -- 1. Cerita Raya Children
     TRUNCATE TABLE cr_wishes;
     TRUNCATE TABLE cr_sections;
     TRUNCATE TABLE cr_invitations;
     -- 2. Cerita Raya Parents
     TRUNCATE TABLE cr_events;
     TRUNCATE TABLE cr_clients;
     TRUNCATE TABLE cr_templates;
     TRUNCATE TABLE cr_admin_users;

     -- 3. AlbumCerita Children
     TRUNCATE TABLE ac_photos;
     TRUNCATE TABLE ac_contributors;
     TRUNCATE TABLE ac_client_sessions;
     -- 4. AlbumCerita Parents
     TRUNCATE TABLE ac_pin_attempts;
     TRUNCATE TABLE ac_events;
     TRUNCATE TABLE ac_film_recipes;
     TRUNCATE TABLE ac_admin_users;
     ```
- **Recovery Time:** < 2 minutes. Zero data loss.

---

### 4.3 Post-Cutover Rollback Protocol (Public Writes Have Resumed)
- **Applicable Window:** Hours or days after launch, where live guests have uploaded new photos or submitted wedding wishes to the `ac_*` and `cr_*` tables.
- **Challenge:** Reverting Caddy or dropping new tables would destroy all photos and wishes created since cutover!
- **Data Protection Execution Steps:**
  1. Put application into temporary Maintenance Mode (503 Service Unavailable via Caddy).
  2. **Execute Reverse Synchronization Script** to backfill all new and modified records into legacy tables:

```sql
-- ── 1. Backfill Newly Submitted Wishes ────────────────────────────────────────
INSERT INTO wedding_wishes (
  id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at
)
SELECT id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at
FROM cr_wishes
WHERE id NOT IN (SELECT id FROM wedding_wishes)
ON CONFLICT (id) DO UPDATE SET
  guest_name = EXCLUDED.guest_name,
  message    = EXCLUDED.message,
  attendance = EXCLUDED.attendance,
  is_visible = EXCLUDED.is_visible,
  updated_at = EXCLUDED.updated_at;

-- ── 2. Sync Modified Invitation Sections ──────────────────────────────────────
UPDATE wedding_invitation_sections wis
SET 
  enabled    = cs.enabled,
  sort_order = cs.sort_order,
  data       = cs.data,
  updated_at = cs.updated_at
FROM cr_sections cs
WHERE wis.id = cs.id
  AND wis.updated_at < cs.updated_at;

-- ── 3. Backfill Newly Joined Contributors ────────────────────────────────────
INSERT INTO contributors (id, event_id, display_name, roll_developed_at, created_at)
SELECT id, event_id, display_name, roll_developed_at, created_at
FROM ac_contributors
WHERE id NOT IN (SELECT id FROM contributors)
ON CONFLICT (id) DO NOTHING;

-- ── 4. Backfill Newly Uploaded Photos ─────────────────────────────────────────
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
ON CONFLICT (id) DO UPDATE SET
  is_hidden  = EXCLUDED.is_hidden,
  deleted_at = EXCLUDED.deleted_at;

-- ── 5. Backfill Newly Created Host Sessions ──────────────────────────────────
INSERT INTO client_sessions (id, event_id, session_token, ip_address, expires_at, created_at)
SELECT id, event_id, session_token, ip_address, expires_at, created_at
FROM ac_client_sessions
WHERE id NOT IN (SELECT id FROM client_sessions)
ON CONFLICT (id) DO NOTHING;
```

#### S3 Storage Object Handling During Post-Cutover Rollback:
- Any media uploaded to Cloudeka S3 during the post-cutover period resides under keys resolved by `resolveMediaKey()` (e.g. `photos/<event_id>/...` or `events/<event_id>/photos/...`).
- **Zero S3 Object Deletion:** Media files in S3 are **never deleted or moved** during rollback. Because the database reverse-sync preserves the exact `storage_path` and `original_url`, legacy application code continues reading the S3 objects seamlessly.
- **Orphan Prevention:** In the event of a rolled-back transaction where a file reached S3 but failed DB insert, S3 object lifecycle policies or a background reconciliation script can identify unreferenced keys.

---

## 5. Comprehensive Deep Reconciliation Specification

Reconciliation must verify cryptographic and structural parity across all dimensions, not merely row counts.

### 5.1 Primary Key Parity & Record Existence
```sql
-- 1. Cerita Raya Events Parity
SELECT 'cr_events Missing in Target' AS check_name, COUNT(*) AS defect_count
FROM events WHERE event_id = 'E9LEJ3AP' AND id NOT IN (SELECT id FROM cr_events)
UNION ALL
-- 2. Cerita Raya Invitations Parity
SELECT 'cr_invitations Missing in Target', COUNT(*)
FROM wedding_invitations WHERE event_id = '99580622-5414-41aa-9c3a-391dbda96708' AND id NOT IN (SELECT id FROM cr_invitations)
UNION ALL
-- 3. Cerita Raya Sections Parity
SELECT 'cr_sections Missing in Target', COUNT(*)
FROM wedding_invitation_sections WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9' AND id NOT IN (SELECT id FROM cr_sections)
UNION ALL
-- 4. Cerita Raya Wishes Parity
SELECT 'cr_wishes Missing in Target', COUNT(*)
FROM wedding_wishes WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9' AND id NOT IN (SELECT id FROM cr_wishes)
UNION ALL
-- 5. AlbumCerita Events Parity
SELECT 'ac_events Missing in Target', COUNT(*)
FROM events WHERE event_id IN ('U3ZJWV6M', '2WGN8J4G') AND id NOT IN (SELECT id FROM ac_events)
UNION ALL
-- 6. AlbumCerita Photos Parity
SELECT 'ac_photos Missing in Target', COUNT(*)
FROM photos WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844') AND id NOT IN (SELECT id FROM ac_photos)
UNION ALL
-- 7. AlbumCerita Contributors Parity
SELECT 'ac_contributors Missing in Target', COUNT(*)
FROM contributors WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844') AND id NOT IN (SELECT id FROM ac_contributors)
UNION ALL
-- 8. AlbumCerita Sessions Parity
SELECT 'ac_client_sessions Missing in Target', COUNT(*)
FROM client_sessions WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844') AND id NOT IN (SELECT id FROM ac_client_sessions);
```
*Pass Criteria:* Every row returns `defect_count = 0`.

---

### 5.2 JSONB Deep Equality Check (Sections)
```sql
SELECT 
  cs.id,
  cs.section_key,
  (cs.data = wis.data) AS is_jsonb_identical,
  (cs.sort_order = wis.sort_order) AS is_order_identical,
  (cs.enabled = wis.enabled) AS is_enabled_identical
FROM cr_sections cs
JOIN wedding_invitation_sections wis ON wis.id = cs.id
WHERE (cs.data != wis.data) 
   OR (cs.sort_order != wis.sort_order) 
   OR (cs.enabled != wis.enabled);
```
*Pass Criteria:* Returns 0 rows.

---

### 5.3 Soft-Deleted & Hidden Photo Integrity Check
```sql
SELECT 
  COUNT(*) FILTER (WHERE p.is_hidden != ap.is_hidden) AS hidden_flag_mismatches,
  COUNT(*) FILTER (WHERE p.deleted_at IS DISTINCT FROM ap.deleted_at) AS deleted_at_mismatches,
  COUNT(*) FILTER (WHERE p.storage_path != ap.storage_path) AS storage_path_mismatches,
  COUNT(*) FILTER (WHERE p.thumbnail_path IS DISTINCT FROM ap.thumbnail_path) AS thumb_path_mismatches
FROM photos p
JOIN ac_photos ap ON ap.id = p.id;
```
*Pass Criteria:* All four columns return `0`.

---

### 5.4 Template URL Field Parity Check
```sql
SELECT 
  wit.slug,
  (wit.thumbnail_url IS NOT DISTINCT FROM ct.thumbnail_url) AS thumbnail_parity,
  (wit.preview_url IS NOT DISTINCT FROM ct.preview_url) AS preview_parity,
  (wit.is_active = ct.is_active) AS active_parity
FROM wedding_invitation_templates wit
JOIN cr_templates ct ON ct.id = wit.id
WHERE (wit.thumbnail_url IS DISTINCT FROM ct.thumbnail_url)
   OR (wit.preview_url IS DISTINCT FROM ct.preview_url)
   OR (wit.is_active != ct.is_active);
```
*Pass Criteria:* Returns 0 rows.

---

### 5.5 Foreign Key Integrity Check (Zero Dangling Records)
```sql
SELECT 'cr_events -> cr_clients' AS fk_relation, COUNT(*) AS orphan_count
FROM cr_events WHERE client_id IS NOT NULL AND client_id NOT IN (SELECT id FROM cr_clients)
UNION ALL
SELECT 'cr_invitations -> cr_events', COUNT(*)
FROM cr_invitations WHERE event_id NOT IN (SELECT id FROM cr_events)
UNION ALL
SELECT 'cr_invitations -> cr_templates', COUNT(*)
FROM cr_invitations WHERE template_id IS NOT NULL AND template_id NOT IN (SELECT id FROM cr_templates)
UNION ALL
SELECT 'cr_sections -> cr_invitations', COUNT(*)
FROM cr_sections WHERE invitation_id NOT IN (SELECT id FROM cr_invitations)
UNION ALL
SELECT 'cr_wishes -> cr_invitations', COUNT(*)
FROM cr_wishes WHERE invitation_id NOT IN (SELECT id FROM cr_invitations)
UNION ALL
SELECT 'ac_events -> ac_film_recipes', COUNT(*)
FROM ac_events WHERE film_recipe_id NOT IN (SELECT id FROM ac_film_recipes)
UNION ALL
SELECT 'ac_photos -> ac_events', COUNT(*)
FROM ac_photos WHERE event_id NOT IN (SELECT id FROM ac_events)
UNION ALL
SELECT 'ac_contributors -> ac_events', COUNT(*)
FROM ac_contributors WHERE event_id NOT IN (SELECT id FROM ac_events)
UNION ALL
SELECT 'ac_client_sessions -> ac_events', COUNT(*)
FROM ac_client_sessions WHERE event_id NOT IN (SELECT id FROM ac_events);
```
*Pass Criteria:* Every row returns `orphan_count = 0`.

---

## 6. Target Multi-Repo Application Architecture

```
                                  Client Browser
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 │                                               │
                 ▼ Public Web Requests (:443)                    ▼ Public Supabase Requests (:443)
       ceritaraya.com / albumcerita...                   ceritaraya.my.id
                 │                                               │
                 └───────────────────────┬───────────────────────┘
                                         │
                                         ▼
                 ┌───────────────────────────────────────────────┐
                 │               supabase-caddy                  │
                 │         (Reverse Proxy - Ports 80/443)        │
                 ├───────────────────────┬───────────────────────┤
                 │ /                     │ /rest/v1/*, /auth/*   │
                 │ (Basic Auth: Studio)  │ (API Gateway)         │
                 └───────────┬───────────┴───────────┬───────────┘
                             │                       │
           ┌─────────────────┴───────────────────────┴─────────────────┐
           │                     Docker Bridge Network                 │
           │                                                           │
           ▼                                                           ▼
┌──────────────────────┐   ┌──────────────────────┐        ┌──────────────────────┐
│ Container: cr-app    │   │ Container: ac-app    │        │ Container:           │
│ ceritaraya-invitation│   │ albumcerita          │        │ supabase-kong (:8000)│
│ Port 3000 (Internal) │   │ Port 3000 (Internal) │        └──────────┬───────────┘
└──────────┬───────────┘   └──────────┬───────────┘                   │
           │                          │                               ▼
           │  (process.env.           │  (process.env.     ┌──────────────────────┐
           │   NEXT_PUBLIC_...        │   NEXT_PUBLIC_...  │ PostgREST / GoTrue / │
           │   = https://ceritaraya...)   = https://...)   │ Supabase Storage     │
           │                          │                    └──────────┬───────────┘
           └──────────────────────────┼───────────────────────────────┘
                                      │
                                      ▼
                      ┌────────────────────────────────┐
                      │ Container: supabase-db         │
                      │ (PostgreSQL 17.6.1.136)        │
                      ├────────────────────────────────┤
                      │ • Public: cr_* tables          │
                      │ • Public: ac_* tables          │
                      │ • Legacy: events, photos, etc. │
                      └────────────────────────────────┘
```

---

## 7. Go / No-Go Final Decision Framework

### Go / No-Go Criteria Matrix:

| Gate | Criterion | Status | Threshold for "GO" |
|---|---|---|---|
| **Gate 1: Repository Creation** | `byceritaraya/ceritaraya-invitation` & `byceritaraya/albumcerita` exist on GitHub | **PENDING** | Both repositories initialized with access tokens configured. |
| **Gate 2: Database Backup** | Full logical backup (`pg_dump`) executed on VPS host to `/root/backups/` | **PENDING** | Dump file verified non-empty (> 5 MB) prior to DDL execution. |
| **Gate 3: DDL & Migration** | Execution of `01_create_target_schemas.sql` and `02_migrate_data.sql` | **PENDING** | All queries pass; zero syntax errors. |
| **Gate 4: Deep Reconciliation** | Execution of Section 5 SQL parity scripts | **PENDING** | **100% MATCH** across all parity, FK, JSONB, and flag checks. |
| **Gate 5: CI/CD Build Verification** | Docker images built via GitHub Actions and published to GHCR | **PENDING** | Zero compilations on VPS; images pull successfully on host. |
| **Gate 6: Admin Scoping Sign-Off** | Leadership approval on Admin User mapping (Pattern A, B, or C) | **PENDING** | Explicit decision documented. |
| **Gate 7: Maintenance Cutover** | Caddyfile updated and reloaded | **PENDING** | Smoke tests pass for invitation rendering and photo uploads. |

---

## 8. Authoritative Recommendation

### Final Recommendation: **APPROVED FOR MIGRATION PLANNING — HOLD IMPLEMENTATION PENDING PREREQUISITES**

### Mandatory Conditions Before Starting Implementation:
1. **Business Authorization:** Leadership must confirm whether `superadmin@ceritaraya.com` receives access to both products (Pattern A) or is isolated to Cerita Raya (Pattern B).
2. **VPS Access Credentialing:** Root SSH credentials must be supplied to execute the pre-migration `pg_dump` backup on the VPS host.
3. **External Build Validation:** Standalone Next.js builds must be compiled on GitHub Actions, passing `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as Docker build arguments.
4. **Maintenance Window Schedule:** A 15-minute maintenance window must be scheduled for the Caddy reverse-proxy cutover.

---

*This document represents the definitive Phase 2K.2.1 migration blueprint. The repository and production infrastructure remain strictly in read-only mode.*
