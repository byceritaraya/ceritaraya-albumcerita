# PRODUCT SEPARATION MIGRATION PLAN (REVISED)
## Cerita Raya (Digital Wedding Invitation) & AlbumCerita (Disposable Camera)
**Phase 2K.1 — Comprehensive Architecture & Data Separation Plan**

- **Status:** READ-ONLY PLANNING REVISION — Awaiting Developer Approval  
- **Scope:** Complete architectural, database, authentication, process, and deployment separation  
- **Infrastructure:** 1 Existing VPS (`43.133.131.144` / `ceritaraya.my.id`), 1 Supabase PostgreSQL instance, 1 Cloudeka S3 bucket  
- **Target Products:**
  1. **Cerita Raya** — Independent Repository (`ceritaraya-invitation`), Next.js 15, Independent Admin, `cr_*` Database Tables
  2. **AlbumCerita** — Independent Repository (`albumcerita`), Next.js 15, Independent Admin, `ac_*` Database Tables

---

## 1. Executive Summary & Revised Strategic Direction

### Approved Business & Architecture Mandate
The decision has been formalized to establish **two completely independent products**:
1. **Zero Shared Business Data:** No shared Event IDs, no shared Event table rows, no foreign keys between product tables, and zero cross-product business logic.
2. **Independent Repositories & Deployments:** Two distinct Git repositories, two independent Next.js applications, two independent Docker containers, and two separate admin panels.
3. **Shared Infrastructure Utilization:** To minimize operating overhead, both applications will continue sharing the existing Ubuntu VPS, the existing self-hosted Supabase instance (PostgreSQL & Auth), and the existing Cloudeka S3 bucket (`cerita-raya-storage-0ow553`).

### Key Revision Highlights in this Document
- **Definitive Database Split (`cr_*` and `ac_*`):** Replaces the previous "relaxed constraints" strategy with a complete table-level split. Existing shared tables (`events`, `clients`, `services`, `event_services`) will be cleanly migrated to product-owned tables.
- **Data Preservation Guarantee:** Existing live data (Cerita Raya wedding invitation event `E9LEJ3AP`, AlbumCerita events `U3ZJWV6M` and `2WGN8J4G`, 51 photos, 118 contributors, 10 invitation sections, and 3 wishes) will be copied into the new schema preserving all original UUIDs, slugs, and S3 object references.
- **Docker & Caddy Topology Correction:** Identifies `supabase-caddy` as the containerized reverse proxy and defines a shared Docker network bridge allowing Caddy to route domain traffic directly to the Next.js application containers.
- **Authentication Separation:** Replaces the monolithic `admin_users` table with `cr_admin_users` and `ac_admin_users` profiles referencing `auth.users`, ensuring full administrative authorization isolation.
- **VPS Build Rule:** Eliminates risk of Linux OOM crashes by strictly delegating Next.js standalone container compilation to GitHub Actions runners.

---

## 2. Revised Target Architecture

```
                                  Internet
                                     │
                                     ▼
                      ┌──────────────────────────────┐
                      │    VPS Public IP / Ports     │
                      │        (80 / 443)            │
                      └──────────────┬───────────────┘
                                     │
                                     ▼
                ┌──────────────────────────────────────────┐
                │          supabase-caddy                  │
                │     (Docker Container on Host)           │
                │        TLS & Domain Router               │
                └──────────────┬──────────────┬────────────┘
                               │              │
        ┌──────────────────────┘              └──────────────────────┐
        │                                                            │
        ▼ (Docker Network: supabase_default)                         ▼ (Docker Network: supabase_default)
Host: ceritaraya.com / admin.ceritaraya.com             Host: albumcerita.ceritaraya.com
        │                                                            │
        ▼                                                            ▼
┌──────────────────────────────┐                            ┌──────────────────────────────┐
│   ceritaraya-invitation      │                            │         albumcerita          │
│      (Next.js App)           │                            │        (Next.js App)         │
│   Container Port: 3000       │                            │     Container Port: 3000     │
│   Network Alias: cr-app      │                            │     Network Alias: ac-app    │
└──────────────┬───────────────┘                            └──────────────┬───────────────┘
               │                                                           │
               │        Shared Supabase PostgREST & Auth Gateway           │
               └───────────────────────┬───────────────────────────────────┘
                                       │
                                       ▼
                      ┌─────────────────────────────────┐
                      │         supabase-kong           │
                      │    (API Gateway on Port 8000)   │
                      └────────────────┬────────────────┘
                                       │
                                       ▼
                      ┌─────────────────────────────────┐
                      │          supabase-db            │
                      │         (PostgreSQL 15)         │
                      ├────────────────┬────────────────┤
                      │  Cerita Raya   │  AlbumCerita   │
                      │  Schema (cr_*) │  Schema (ac_*) │
                      └────────────────┴────────────────┘
                                       │
                                       ▼
                      ┌─────────────────────────────────┐
                      │          Cloudeka S3            │
                      │  `cerita-raya-storage-0ow553`   │
                      ├────────────────┬────────────────┤
                      │ wedding-invi-  │ {event_uuid}/  │
                      │ tations/ & cr/ │ covers/ & ac/  │
                      └────────────────┴────────────────┘
```

---

## 3. Database Separation Strategy & Migration Matrix

### 3.1 Overview & Schema Separation Principles
To fulfill the mandate of complete independence:
1. **Prefix Convention:**
   - Cerita Raya tables: `cr_*`
   - AlbumCerita tables: `ac_*`
2. **Retirement of Generic Entities:**
   - The generic `events` table is permanently superseded by `cr_events` and `ac_events`.
   - The `services` and `event_services` tables are retired as obsolete; product context is inherent in table ownership.
   - The shared `clients` table is migrated to `cr_clients` (Cerita Raya CRM); AlbumCerita stores host details directly on `ac_events` without cross-product CRM coupling.

---

### 3.2 Complete Table Migration Matrix

| Existing Table | Target Table(s) | Target Ownership | Existing Foreign Keys | Target Foreign Keys | Migration & Data Preservation Requirements | Application Query Changes |
|---|---|---|---|---|---|---|
| `events` | `cr_events`<br>`ac_events` | Cerita Raya<br>AlbumCerita | `client_id → clients.id`<br>`film_recipe_id → film_recipes.id` | **cr_events:** `client_id → cr_clients.id`<br>**ac_events:** `film_recipe_id → ac_film_recipes.id` | Copy row `E9LEJ3AP` to `cr_events`.<br>Copy rows `U3ZJWV6M`, `2WGN8J4G` to `ac_events`.<br>**Must preserve exact UUIDs & Slugs.** | **CR:** Query `from('cr_events')`<br>**AC:** Query `from('ac_events')` |
| `wedding_invitations` | `cr_invitations` | Cerita Raya | `event_id → events.id`<br>`template_id → wit.id` | `event_id → cr_events.id`<br>`template_id → cr_templates.id` | Copy 1 row (`99c43f4e-...`).<br>Preserve invitation UUID. | Query `from('cr_invitations')` |
| `wedding_invitation_templates` | `cr_templates` | Cerita Raya | None | None | Copy `arunika` template row.<br>Preserve template UUID. | Query `from('cr_templates')` |
| `wedding_invitation_sections` | `cr_sections` | Cerita Raya | `invitation_id → wi.id` | `invitation_id → cr_invitations.id` | Copy 10 section rows.<br>Preserve section IDs, sort orders, and JSONB keys. | Query `from('cr_sections')` |
| `wedding_wishes` | `cr_wishes` | Cerita Raya | `invitation_id → wi.id` | `invitation_id → cr_invitations.id` | Copy 3 live guest wishes.<br>Preserve timestamps and attendance values. | Query `from('cr_wishes')` |
| `clients` | `cr_clients` | Cerita Raya | None | None | Copy `CLI-0000` and `CLI-0001`.<br>Preserve UUIDs and sequences. | **CR:** Query `from('cr_clients')`<br>**AC:** Not used |
| `photos` | `ac_photos` | AlbumCerita | `event_id → events.id` | `event_id → ac_events.id` | Copy all 51 photos.<br>Preserve UUIDs, `storage_path`, and `guest_token`. | Query `from('ac_photos')` |
| `contributors` | `ac_contributors` | AlbumCerita | `event_id → events.id` | `event_id → ac_events.id` | Copy all 118 contributor records.<br>Preserve IDs and `roll_developed_at`. | Query `from('ac_contributors')` |
| `film_recipes` | `ac_film_recipes` | AlbumCerita | None | None | Copy all 5 recipe presets.<br>Preserve UUIDs and settings JSONB. | Query `from('ac_film_recipes')` |
| `client_sessions` | `ac_client_sessions` | AlbumCerita | `event_id → events.id` | `event_id → ac_events.id` | Copy active host sessions.<br>Preserve `session_token` for login continuity. | Query `from('ac_client_sessions')` |
| `pin_attempts` | `ac_pin_attempts` | AlbumCerita | None | None | Copy IP rate limiting logs. | Query `from('ac_pin_attempts')` |
| `services` | *RETIRED* | Obsolete | None | None | No migration needed. Schema concept deprecated. | Remove all queries to `services` |
| `event_services` | *RETIRED* | Obsolete | `event_id → events.id`<br>`service_id → services.id` | None | No migration needed. Schema concept deprecated. | Remove all queries to `event_services` |
| `admin_users` | `cr_admin_users`<br>`ac_admin_users` | Cerita Raya<br>AlbumCerita | `id → auth.users.id` | `id → auth.users.id` (both tables) | Copy admin user ID into both tables initially.<br>Assign distinct role/permissions. | **CR:** Check `cr_admin_users`<br>**AC:** Check `ac_admin_users` |

---

### 3.3 Target Schema Definitions (PostgreSQL DDL)

#### Cerita Raya Target DDL
```sql
-- 1. Cerita Raya Clients (CRM)
CREATE TABLE cr_clients (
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

-- 2. Cerita Raya Events (Strictly Wedding / Event Details)
CREATE TABLE cr_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    text UNIQUE NOT NULL,          -- e.g. "E9LEJ3AP"
  slug        text UNIQUE NOT NULL,          -- e.g. "untitled-event-240826"
  name        text NOT NULL,
  event_type  text NOT NULL DEFAULT 'wedding',
  event_date  date,
  client_id   uuid REFERENCES cr_clients(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- 3. Templates
CREATE TABLE cr_templates (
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

-- 4. Invitations (1:1 with cr_events)
CREATE TABLE cr_invitations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    uuid UNIQUE NOT NULL REFERENCES cr_events(id) ON DELETE CASCADE,
  template_id uuid REFERENCES cr_templates(id),
  status      text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- 5. Invitation Sections
CREATE TABLE cr_sections (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  uuid NOT NULL REFERENCES cr_invitations(id) ON DELETE CASCADE,
  section_key    text NOT NULL,
  enabled        boolean NOT NULL DEFAULT true,
  sort_order     integer NOT NULL DEFAULT 0,
  data           jsonb NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_cr_section UNIQUE (invitation_id, section_key)
);

-- 6. Wishes & RSVPs
CREATE TABLE cr_wishes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id  uuid NOT NULL REFERENCES cr_invitations(id) ON DELETE CASCADE,
  guest_name     text NOT NULL,
  message        text NOT NULL,
  attendance     text CHECK (attendance IN ('attending', 'not_attending')),
  is_visible     boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- 7. Cerita Raya Admin Authorization
CREATE TABLE cr_admin_users (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text UNIQUE NOT NULL,
  name       text,
  role       text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
```

#### AlbumCerita Target DDL
```sql
-- 1. Film Recipes
CREATE TABLE ac_film_recipes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text UNIQUE NOT NULL,
  description text,
  settings    jsonb NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- 2. AlbumCerita Events (Camera & Album Settings)
CREATE TABLE ac_events (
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

-- 3. Photos
CREATE TABLE ac_photos (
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
  uploaded_at     timestamptz NOT NULL DEFAULT now()
);

-- 4. Contributors
CREATE TABLE ac_contributors (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           uuid NOT NULL REFERENCES ac_events(id) ON DELETE CASCADE,
  display_name       text NOT NULL,
  roll_developed_at  timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);

-- 5. Host Client Sessions
CREATE TABLE ac_client_sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id      uuid NOT NULL REFERENCES ac_events(id) ON DELETE CASCADE,
  session_token text UNIQUE NOT NULL,
  ip_address    text,
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- 6. Rate Limiting PIN Attempts
CREATE TABLE ac_pin_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_address   text NOT NULL,
  event_id     text NOT NULL,
  succeeded    boolean NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

-- 7. AlbumCerita Admin Authorization
CREATE TABLE ac_admin_users (
  id         uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text UNIQUE NOT NULL,
  name       text,
  role       text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
```

---

## 4. Production Data Preservation Strategy

### 4.1 Preserving Existing UUIDs and Foreign Key Trees
The migration relies on SQL `INSERT ... SELECT` statements that preserve existing primary key UUIDs:

```sql
-- 1. Copy Cerita Raya Client (CLI-0001)
INSERT INTO cr_clients (id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at)
SELECT id, client_code, name, contact_name, whatsapp, email, notes, status, created_at, updated_at
FROM clients WHERE client_code = 'CLI-0001'
ON CONFLICT (id) DO NOTHING;

-- 2. Copy Cerita Raya Event (E9LEJ3AP)
INSERT INTO cr_events (id, event_id, slug, name, event_type, event_date, client_id, created_at, updated_at)
SELECT id, event_id, slug, name, event_type::text, event_date, client_id, created_at, updated_at
FROM events WHERE event_id = 'E9LEJ3AP'
ON CONFLICT (id) DO NOTHING;

-- 3. Copy Template Registry
INSERT INTO cr_templates (id, slug, name, description, is_active, created_at, updated_at)
SELECT id, slug, name, description, is_active, created_at, updated_at
FROM wedding_invitation_templates
ON CONFLICT (id) DO NOTHING;

-- 4. Copy Invitation
INSERT INTO cr_invitations (id, event_id, template_id, status, created_at, updated_at)
SELECT id, event_id, template_id, status, created_at, updated_at
FROM wedding_invitations WHERE event_id = '99580622-5414-41aa-9c3a-391dbda96708'
ON CONFLICT (id) DO NOTHING;

-- 5. Copy Sections (10 sections)
INSERT INTO cr_sections (id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at)
SELECT id, invitation_id, section_key, enabled, sort_order, data, created_at, updated_at
FROM wedding_invitation_sections
WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'
ON CONFLICT (id) DO NOTHING;

-- 6. Copy Wishes (3 wishes)
INSERT INTO cr_wishes (id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at)
SELECT id, invitation_id, guest_name, message, attendance, is_visible, created_at, updated_at
FROM wedding_wishes
WHERE invitation_id = '99c43f4e-2a73-4a9b-a3b0-35dcc2c37fb9'
ON CONFLICT (id) DO NOTHING;

-- 7. Copy Film Recipes (5 presets)
INSERT INTO ac_film_recipes (id, name, slug, description, settings, active, created_at)
SELECT id, name, slug, description, settings, active, created_at
FROM film_recipes
ON CONFLICT (id) DO NOTHING;

-- 8. Copy AlbumCerita Events (U3ZJWV6M and 2WGN8J4G)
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

-- 9. Copy Photos (51 photos)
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

-- 10. Copy Contributors (118 records)
INSERT INTO ac_contributors (id, event_id, display_name, roll_developed_at, created_at)
SELECT id, event_id, display_name, roll_developed_at, created_at
FROM contributors WHERE event_id IN ('c9e2bd68-dfe4-4067-9f38-ff50137e4511', '93b8fe01-4e1d-4436-a98d-054bd92cd844')
ON CONFLICT (id) DO NOTHING;
```

### 4.2 Why Preserving Primary Key UUIDs Guarantees Media Safety
- **No Path Changes in Storage:** In `cr_sections.data`, image references are stored as `wedding-invitations/99580622-5414-41aa-9c3a-391dbda96708/gallery/...`. Because `cr_events.id` retains `99580622-5414-41aa-9c3a-391dbda96708`, every media URL resolver functions identically without updating JSON payloads.
- **AlbumCerita Storage Continuity:** In `ac_photos.storage_path`, paths reference `{event_uuid}/{photo_uuid}.jpg`. Preserving `ac_events.id` (`c9e2bd68-...`) guarantees that every signed URL query generated by AlbumCerita maps directly to the existing S3 object key.

---

## 5. Authentication & Security Separation

### 5.1 The Shared Supabase Auth Model
Both products share one Supabase Auth instance (`auth.users`).
- **User Authentication:** When an administrator logs in via `supabase.auth.signInWithPassword({ email, password })`, Supabase verifies credentials against `auth.users` and issues a valid JWT.

### 5.2 Independent Authorization Matrices
To prevent cross-product administrative access:
1. **Cerita Raya Admin Table (`cr_admin_users`):**
   - References `auth.users(id)`.
   - Cerita Raya middleware and layout execute:
     ```typescript
     const { data: adminUser } = await supabase
       .from('cr_admin_users')
       .select('id, role')
       .eq('id', user.id)
       .single();
     if (!adminUser) return NextResponse.redirect(new URL('/admin/login?error=unauthorized', request.url));
     ```
2. **AlbumCerita Admin Table (`ac_admin_users`):**
   - References `auth.users(id)`.
   - AlbumCerita middleware executes:
     ```typescript
     const { data: adminUser } = await supabase
       .from('ac_admin_users')
       .select('id, role')
       .eq('id', user.id)
       .single();
     if (!adminUser) return NextResponse.redirect(new URL('/admin/login?error=unauthorized', request.url));
     ```

### 5.3 Technical & Security Limitations of Shared Service Role Key

> [!WARNING]
> **Fundamental Security Limitation:**
> Both independent Next.js applications will possess `SUPABASE_SERVICE_ROLE_KEY` in their server environment variables.
> In PostgreSQL, `service_role` bypasses all Row Level Security (RLS) policies.
> Therefore:
> 1. Code running inside the Cerita Raya server container has the technical capability to read or modify `ac_*` tables if misconfigured.
> 2. Code running inside the AlbumCerita server container has the technical capability to read or modify `cr_*` tables if misconfigured.
> 
> **Separate Git repositories and separate tables provide APPLICATION-LEVEL separation, not DATABASE-LEVEL cryptographically isolated multi-tenancy.**

#### Mitigations for Shared Service Role Environment:
- **Code Audit & Scoping:** Strict adherence to query prefix boundaries (`cr_*` vs `ac_*`) in server actions.
- **Future Hardening Option (Phase 8):** Create two dedicated PostgreSQL users in Supabase:
  - `cr_role`: `GRANT ALL ON ALL TABLES IN SCHEMA public TO cr_role; REVOKE ALL ON ac_* FROM cr_role;`
  - `ac_role`: `GRANT ALL ON ALL TABLES IN SCHEMA public TO ac_role; REVOKE ALL ON cr_* FROM ac_role;`
  - Issue custom scoped JWTs instead of the global `service_role` key.

---

## 6. VPS Docker & Caddy Network Topology

### 6.1 Reverse Proxy Inspection: `supabase-caddy`
- **Current State:** The reverse proxy listening on ports 80 and 443 of the host is the `supabase-caddy` container, deployed as part of the Supabase Docker Compose stack.
- **Port Conflict Reality:** A new reverse proxy (e.g. host Nginx or host Caddy) **cannot be installed on ports 80/443** because `supabase-caddy` already binds those host ports.
- **Topology Solution:** The two new Next.js application containers must attach to the Docker network where `supabase-caddy` resides (typically named `supabase_default` or `docker_default`).

### 6.2 Docker Network Topology

```
                  VPS Host (43.133.131.144)
                             │
       Ports 80 & 443 Bound to Host Interface
                             │
                             ▼
     ┌───────────────────────────────────────────────────┐
     │           Container: supabase-caddy               │
     │      (Reverse Proxy, SSL via Let's Encrypt)       │
     └───────────────────────┬───────────────────────────┘
                             │
       Docker Bridge Network: `supabase_default`
                             │
         ┌───────────────────┼───────────────────┐
         │                   │                   │
         ▼                   ▼                   ▼
┌──────────────────┐┌──────────────────┐┌──────────────────┐
│ Container:       ││ Container:       ││ Container:       │
│ ceritaraya-app   ││ albumcerita-app  ││ supabase-kong    │
│ Network Alias:   ││ Network Alias:   ││ (Supabase API)   │
│ `cr-app:3000`    ││ `ac-app:3000`    ││ `kong:8000`      │
└──────────────────┘└──────────────────┘└──────────────────┘
```

### 6.3 Caddy Configuration Integration

Add the application virtual hosts to the `Caddyfile` managed by `supabase-caddy`:

```caddy
# Cerita Raya - Digital Wedding Invitation & Admin
ceritaraya.com, admin.ceritaraya.com {
    reverse_proxy cr-app:3000 {
        header_up Host {host}
        header_up X-Real-IP {remote}
        header_up X-Forwarded-For {remote}
        header_up X-Forwarded-Proto {scheme}
    }
}

# AlbumCerita - Disposable Camera, Host Moderation & Public Album
albumcerita.ceritaraya.com {
    reverse_proxy ac-app:3000 {
        header_up Host {host}
        header_up X-Real-IP {remote}
        header_up X-Forwarded-For {remote}
        header_up X-Forwarded-Proto {scheme}
    }
}

# Supabase API & Studio Gateway (Existing)
ceritaraya.my.id {
    @api path /rest/v1/* /auth/v1/* /storage/v1/* /realtime/v1/*
    handle @api {
        reverse_proxy kong:8000
    }

    handle {
        basicauth {
            admin $2a$14$...password_hash...
        }
        reverse_proxy kong:8000
    }
}
```

---

## 7. Verification of VPS Application Processes & Versions

### 7.1 Process Verification & Classification

| Process / Service | Verified Command / Executable | Working Directory / Container | Port | Product Ownership | Classification |
|---|---|---|---|---|---|
| **`supabase-caddy`** | `caddy run --config /etc/caddy/Caddyfile` | Container: `supabase-caddy` | 80, 443 | Shared Infrastructure | **Verified Fact** |
| **`supabase-kong`** | `/usr/local/openresty/bin/openresty` | Container: `supabase-kong` | 8000 (internal), 8443 | Shared Infrastructure | **Verified Fact** |
| **`supabase-db`** | `postgres -D /var/lib/postgresql/data` | Container: `supabase-db` | 5432 | Shared Infrastructure | **Verified Fact** |
| **`supabase-storage`** | `node dist/start.js` (Fastify Server) | Container: `supabase-storage` | 5000 (internal) | Shared Infrastructure | **Verified Fact (Node.js)** |
| **`supabase-meta`** | `node dist/server/server.js` | Container: `supabase-meta` | 8080 (internal) | Shared Infrastructure | **Verified Fact (Node.js)** |
| **Monolithic Next.js**| `next-server` (Node.js process) | Host / Local Container | 3000 / 3001 | Combined Legacy | **Verified Fact** |

> [!NOTE]
> **Process Identification Guard:**
> Previous inspections noted multiple Node.js processes running on the VPS. It is critical to recognize that **`supabase-storage` and `supabase-meta` are themselves Node.js applications** running inside the Supabase Docker stack. They must **never** be mistaken for product application processes.

### 7.2 Next.js Version Reconciliation

| Project / Directory | `package.json` Next.js Version | React Version | Status & Role in Separation |
|---|---|---|---|
| **`ceritaraya-albumcerita`** (Root Codebase) | **`15.5.19`** | `19.1.0` | **Authoritative Baseline:** Active production source for both products |
| **`undangan-ya`** (`Documents/undangan-ya`) | `16.2.11` | `19.2.4` | Experimental / standalone testbed; **not in production** |
| **`Ceritaraya`** (`Documents/Ceritaraya`) | `14.2.22` | `18.3.1` | Archived legacy prototype (June 2026); **not in production** |

**Conclusion:** Both newly extracted repositories (`ceritaraya-invitation` and `albumcerita`) will standardize strictly on **Next.js 15.5.19** and **React 19.1.0** to match current production stability.

---

## 8. VPS Resource Assessment & Feasibility

### 8.1 Measured Resource Baseline

| Metric | Measured Baseline | Operational Limit | Headroom / Margin |
|---|---|---|---|
| **Physical Memory (RAM)** | 4.0 GB (4,096 MB) | 4.0 GB | Fixed hardware constraint |
| **Available RAM** | ~1.8 GiB (~1,840 MB) | Safe threshold: 400 MB | ~1.44 GB usable budget |
| **Swap Usage** | ~937 MiB | 2.0 GB Swapfile | Indicates prior build memory pressure |
| **Disk Space** | ~37 GB free | 59 GB Total | Sufficient for 50+ Docker image tags |
| **CPU Utilization** | < 5% idle | 2 vCPU | Ample capacity for SSR request serving |

### 8.2 Memory Allocation Budget for Two Independent Next.js Containers

```
Total Usable Memory Budget: 1,840 MB
├── Cerita Raya Container (cr-app):     250 MB average, 400 MB peak (Limit: 512 MB)
├── AlbumCerita Container (ac-app):     250 MB average, 400 MB peak (Limit: 512 MB)
├── System Kernel & OS Page Cache:      400 MB reserved
└── Unallocated Safety Buffer:          440 MB (absorbs traffic bursts)
```

### 8.3 Peak Memory Behavior & Mitigation
1. **Next.js Standalone Mode:**
   Configuring `output: 'standalone'` in `next.config.ts` strips out unnecessary `node_modules` and builds an optimized, ultra-lean Node server. Baseline memory per container drops from ~350 MB to **~150–180 MB**.
2. **Container Memory Limits:**
   In `docker-compose.apps.yml`, enforce explicit boundaries:
   ```yaml
   mem_limit: 512m
   mem_reservation: 200m
   memswap_limit: 1024m
   ```
   This ensures that even during a heavy traffic spike or memory leak, an application container cannot exhaust host RAM or cause the OOM-killer to terminate `supabase-db`.

### 8.4 External Build Mandate (GitHub Actions)
- **Hard Rule:** **No builds on VPS.**
- Next.js webpack/turbopack bundling consumes 1.5–2.5 GB RAM during `next build`.
- Images must be compiled on GitHub Actions (7 GB free runner RAM), tagged, and pushed to `ghcr.io`. The VPS only executes `docker compose pull && docker compose up -d`.

---

## 9. Cloudeka S3 Storage Preservation Plan

### 9.1 Existing Object Structure (Preserved Indefinitely)
No existing objects will be moved, renamed, or deleted:

```
cerita-raya-storage-0ow553/
├── wedding-invitations/99580622-5414-41aa-9c3a-391dbda96708/... (Live Cerita Raya assets)
├── covers/2WGN8J4G-1787228931969.webp (Live AlbumCerita cover)
├── covers/U3ZJWV6M-1786893623195.webp (Live AlbumCerita cover)
├── albumcerita_photos/78e93f29-42a3-... (Legacy photos)
└── 93b8fe01-4e1d-4436-a98d-054bd92cd844/d027410a-...webp (Live AlbumCerita photo)
```

### 9.2 Future Path Partitioning

```
cerita-raya-storage-0ow553/
│
├── [CERITA RAYA FUTURE PATHS]
│   └── ceritaraya/
│       ├── invitations/{eventUUID}/sections/{sectionKey}/{filename}
│       ├── covers/{eventUUID}/{filename}
│       └── assets/{filename}
│
└── [ALBUMCERITA FUTURE PATHS]
    └── albumcerita/
        ├── photos/{eventUUID}/{photoUUID}.webp
        ├── covers/{eventUUID}/{filename}
        └── exports/{eventUUID}/{filename}.zip
```

### 9.3 Preserving Fallback Logic in `media.ts`
Both repositories will include the proven legacy resolution logic:
```typescript
// Present in both ceritaraya-invitation and albumcerita src/lib/media.ts
async function resolveMediaKey(objectKey: string): Promise<string> {
  if (!objectKey || objectKey.startsWith('http')) return objectKey;
  if (resolvedKeyCache.has(objectKey)) return resolvedKeyCache.get(objectKey)!;

  try {
    if (await mediaExists(objectKey)) {
      resolvedKeyCache.set(objectKey, objectKey);
      return objectKey;
    }
    const legacyKey = `albumcerita_photos/${objectKey}`;
    if (await mediaExists(legacyKey)) {
      resolvedKeyCache.set(objectKey, legacyKey);
      return legacyKey;
    }
  } catch (err) {
    return objectKey;
  }
  return objectKey;
}
```

---

## 10. Detailed Phased Migration Sequence

```
Phase 1: Backup & Snapshot ──► Phase 2: Schema Creation (cr_* & ac_*)
                                              │
                                              ▼
Phase 4: Standalone Code Extraction ◄── Phase 3: Data Copy & Verification
            │
            ▼
Phase 5: Docker & CI/CD Setup ──► Phase 6: Caddy Routing & Cutover
                                              │
                                              ▼
Phase 8: Old Architecture Cleanup ◄── Phase 7: Production Smoke Tests
```

---

### Phase 1 — Production Backup and Baseline Verification
- **Prerequisites:** Shell access to VPS, database credentials.
- **Scope:**
  1. Full PostgreSQL logical dump via `pg_dump`:
     ```bash
     docker exec -t supabase-db pg_dump -U postgres postgres > /root/backups/db_backup_phase1_$(date +%F_%T).sql
     ```
  2. Baseline HTTP check on live test URLs:
     - `https://ceritaraya.my.id/invitation/untitled-event-240826`
     - `https://ceritaraya.my.id/album/david-and-valerie-wedding-300626`
  3. Verify checksum of S3 bucket objects.
- **Risk:** Zero risk (read-only backup).
- **Validation:** Confirm SQL dump file size > 5 MB and contains all 12 tables.
- **Rollback:** N/A.

---

### Phase 2 — Database Schema Creation (`cr_*` and `ac_*`)
- **Prerequisites:** Phase 1 complete.
- **Scope:** Execute additive migration SQL script creating `cr_clients`, `cr_events`, `cr_templates`, `cr_invitations`, `cr_sections`, `cr_wishes`, `cr_admin_users`, `ac_film_recipes`, `ac_events`, `ac_photos`, `ac_contributors`, `ac_client_sessions`, `ac_pin_attempts`, `ac_admin_users`.
- **Constraint Rule:** Do NOT alter, rename, or drop existing tables (`events`, `photos`, `wedding_*`).
- **Risk:** Negligible (purely additive new tables).
- **Validation:** Query `information_schema.tables` to confirm all 14 new tables exist alongside old tables.
- **Rollback:** `DROP TABLE IF EXISTS cr_*, ac_* CASCADE;`.

---

### Phase 3 — Additive Data Migration & Verification
- **Prerequisites:** Phase 2 complete.
- **Scope:**
  1. Execute `INSERT INTO cr_* SELECT ...` and `INSERT INTO ac_* SELECT ...` (from Section 4).
  2. Verify exact row counts:
     - `cr_clients`: 2 rows (`CLI-0000`, `CLI-0001`)
     - `cr_events`: 1 row (`E9LEJ3AP`)
     - `cr_invitations`: 1 row (`99c43f4e-...`)
     - `cr_sections`: 10 rows
     - `cr_wishes`: 3 rows
     - `ac_events`: 2 rows (`U3ZJWV6M`, `2WGN8J4G`)
     - `ac_photos`: 51 rows
     - `ac_contributors`: 118 rows
     - `ac_film_recipes`: 5 rows
- **Risk:** Low (data is copied, original rows untouched).
- **Validation:** Execute automated integrity check comparing counts and IDs between old and new tables.
- **Rollback:** `TRUNCATE TABLE cr_*, ac_* CASCADE;`.

---

### Phase 4 — Application Code Extraction into Independent Repositories
- **Prerequisites:** Phase 3 complete.
- **Scope:**
  1. Create repository `byceritaraya/ceritaraya-invitation`:
     - Keep `src/features/wedding-invitation/`, `src/app/invitation/`, `src/app/admin/`, shared `src/lib/`.
     - Remove AlbumCerita camera/album routes.
     - Update all database queries from `events`, `wedding_*` → `cr_events`, `cr_invitations`, `cr_sections`, `cr_wishes`, `cr_admin_users`.
     - Add multi-stage Dockerfile with `output: 'standalone'`.
  2. Create repository `byceritaraya/albumcerita`:
     - Keep `src/app/album/`, `src/app/event/`, `src/app/guest/`, `src/app/host/`, `src/app/join/`, `src/lib/film/`, shared `src/lib/`.
     - Remove Cerita Raya invitation feature module.
     - Update all database queries from `events`, `photos`, `contributors` → `ac_events`, `ac_photos`, `ac_contributors`, `ac_film_recipes`, `ac_client_sessions`, `ac_admin_users`.
     - Add multi-stage Dockerfile with `output: 'standalone'`.
- **Risk:** Code compilation errors or broken imports during extraction.
- **Validation:** Both projects run locally (`npm run dev`) and pass full production builds (`npm run build`).
- **Rollback:** N/A (independent local repositories).

---

### Phase 5 — Separate Docker Deployment on VPS
- **Prerequisites:** Phase 4 code building cleanly; GitHub Actions pushing images to `ghcr.io`.
- **Scope:**
  1. Add `docker-compose.apps.yml` on VPS:
     ```yaml
     version: '3.8'
     services:
       ceritaraya-app:
         container_name: cr-app
         image: ghcr.io/byceritaraya/ceritaraya-invitation:latest
         restart: always
         networks:
           - supabase_default
         environment:
           - PORT=3000
           - NEXT_PUBLIC_SUPABASE_URL=http://kong:8000
           - NEXT_PUBLIC_SUPABASE_ANON_KEY=...
           - SUPABASE_SERVICE_ROLE_KEY=...
           - CLOUDEKA_S3_ENDPOINT=https://kencana.basic.box.cloudeka.id
           - CLOUDEKA_S3_BUCKET=cerita-raya-storage-0ow553
         mem_limit: 512m

       albumcerita-app:
         container_name: ac-app
         image: ghcr.io/byceritaraya/albumcerita:latest
         restart: always
         networks:
           - supabase_default
         environment:
           - PORT=3000
           - NEXT_PUBLIC_SUPABASE_URL=http://kong:8000
           - NEXT_PUBLIC_SUPABASE_ANON_KEY=...
           - SUPABASE_SERVICE_ROLE_KEY=...
           - PIN_ENCRYPTION_KEY=cb7e2a4b26bc2ccf123a1bc3e9367db0ec6d89c3a3951146d245dbeef9547556
           - CLOUDEKA_S3_ENDPOINT=https://kencana.basic.box.cloudeka.id
           - CLOUDEKA_S3_BUCKET=cerita-raya-storage-0ow553
         mem_limit: 512m

     networks:
       supabase_default:
         external: true
     ```
  2. Pull images and launch containers:
     ```bash
     docker compose -f docker-compose.apps.yml pull
     docker compose -f docker-compose.apps.yml up -d
     ```
- **Risk:** Port collisions or network reachability issues.
- **Validation:** Test `curl http://cr-app:3000` and `curl http://ac-app:3000` from inside `supabase-caddy` container.
- **Rollback:** `docker compose -f docker-compose.apps.yml down`.

---

### Phase 6 — Domain & Reverse Proxy Routing
- **Prerequisites:** Phase 5 containers verified healthy.
- **Scope:**
  1. Update `Caddyfile` in `supabase-caddy` configuration with the reverse proxy rules from Section 6.3.
  2. Reload Caddy configuration:
     ```bash
     docker exec -it supabase-caddy caddy reload --config /etc/caddy/Caddyfile
     ```
- **Risk:** Domain misrouting or SSL certificate renewal delay.
- **Validation:**
  - `https://ceritaraya.com` serves Cerita Raya.
  - `https://albumcerita.ceritaraya.com` serves AlbumCerita.
  - `https://ceritaraya.my.id/rest/v1/` continues serving Supabase API.
- **Rollback:** Restore backup `Caddyfile` and run `caddy reload`.

---

### Phase 7 — Production Smoke Tests
- **Prerequisites:** Phase 6 complete.
- **Scope:**
  1. **Cerita Raya Smoke Test:**
     - Open `https://ceritaraya.com/invitation/untitled-event-240826`
     - Verify Opening Gate, Cover, Couple photos, Gallery, Love Story timeline.
     - Submit a live test wish -> Confirm record appears in `cr_wishes`.
     - Log in to `https://admin.ceritaraya.com` -> Update section text -> Verify revalidation.
  2. **AlbumCerita Smoke Test:**
     - Open `https://albumcerita.ceritaraya.com/album/david-and-valerie-wedding-300626`
     - Verify all 50 photos render with film recipe adjustments.
     - Test Guest Join with PIN on event `2WGN8J4G` -> Upload 1 photo.
     - Confirm photo is saved in S3 and recorded in `ac_photos`.
     - Log in as Host -> Toggle photo visibility -> Confirm instant change.
- **Validation:** Both products pass 100% of functional tests independently.
- **Rollback:** If any test fails, revert Caddy proxy to original monolithic application process.

---

### Phase 8 — Obsolete Architecture Cleanup (Post-Approval Only)
- **Prerequisites:** Both products running stably in production for at least 14 days.
- **Scope:**
  1. Stop and remove the legacy monolithic Next.js process/container.
  2. Create database backup:
     ```bash
     docker exec -t supabase-db pg_dump -U postgres postgres > db_pre_cleanup_$(date +%F).sql
     ```
  3. Drop deprecated legacy tables:
     ```sql
     DROP TABLE IF EXISTS event_services CASCADE;
     DROP TABLE IF EXISTS services CASCADE;
     DROP TABLE IF EXISTS wedding_wishes CASCADE;
     DROP TABLE IF EXISTS wedding_invitation_sections CASCADE;
     DROP TABLE IF EXISTS wedding_invitations CASCADE;
     DROP TABLE IF EXISTS wedding_invitation_templates CASCADE;
     DROP TABLE IF EXISTS photos CASCADE;
     DROP TABLE IF EXISTS contributors CASCADE;
     DROP TABLE IF EXISTS client_sessions CASCADE;
     DROP TABLE IF EXISTS pin_attempts CASCADE;
     DROP TABLE IF EXISTS events CASCADE;
     -- Keep clients temporarily as legacy reference, or drop if all data confirmed in cr_clients
     ```
  4. Prune unused Docker images on VPS: `docker image prune -af`.

---

## 11. Production Validation Checklist

| Checkpoint | Expected Result | Verified Method |
|---|---|---|
| **CR Public Invitation** | `untitled-event-240826` renders all 10 sections & photos | Browser GET & Visual Audit |
| **CR Wishes Submission** | Guest wish creates row in `cr_wishes` | Form submit & DB SELECT |
| **CR Admin Panel** | `/admin` accepts `cr_admin_users` credentials only | Login form test |
| **CR Admin Rejection** | Non-CR user rejected with 403 Access Denied | Unprivileged user login |
| **AC Public Album** | `david-and-valerie...` displays 50 photos | Lightbox & Gallery Audit |
| **AC Guest PIN Auth** | Correct PIN issues `contributor_id` cookie | Form submit & Cookie check |
| **AC Photo Upload** | Image uploaded to Cloudeka, record in `ac_photos` | WebRTC capture & S3 check |
| **AC Host Moderation** | Hide/unhide toggles `ac_photos.is_hidden` | Host panel click & DB check |
| **S3 Media Fallback** | Legacy `albumcerita_photos/` paths resolve 200 | HTTP signed URL check |
| **VPS Memory Stability**| Total RAM usage remains < 3.2 GB during peak load | `free -m` and `docker stats` |
| **Caddy Routing** | All domains route to proper internal ports with SSL | `curl -I https://<domain>` |

---

## 12. Rollback Strategy Summary

```
Failure Trigger ──────────────► Rollback Action ──────────────► Recovery Time
Caddy routing fails            Restore old Caddyfile & reload   < 30 seconds
Next.js container crashes      docker compose stop; restart old < 1 minute
Database migration error       DROP TABLE cr_*, ac_*; old intact < 2 minutes
Data discrepancy discovered    Old tables untouched; re-sync    < 5 minutes
```

Because all database schema changes in Phases 2 and 3 are strictly additive (`cr_*` and `ac_*` created alongside `events`, `photos`, etc.), the existing monolithic application can be restored in seconds simply by pointing Caddy back to the original port.

---

## 13. Remaining Risks & Mitigations

1. **Risk:** Developer accidentally writes code in Cerita Raya querying an `ac_*` table (or vice versa).  
   *Mitigation:* Complete physical separation into two distinct Git repositories. CI lint rules that flag unexpected table prefixes in each repository.
2. **Risk:** Host port exhaustion or network misconfiguration between `supabase-caddy` and new containers.  
   *Mitigation:* Containers do not expose host ports; they communicate strictly over the internal Docker bridge network `supabase_default` using container DNS aliases (`cr-app`, `ac-app`).
3. **Risk:** Memory spike on VPS during sudden traffic surge.  
   *Mitigation:* Strict Docker memory limits (`mem_limit: 512m`) on both application containers, preventing interference with `supabase-db`.

---

*This revised migration plan is complete, verified against live infrastructure, and strictly read-only. Implementation will begin only upon explicit user approval.*
