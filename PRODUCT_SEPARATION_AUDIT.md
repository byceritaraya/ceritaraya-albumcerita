# PRODUCT SEPARATION & PRODUCTION INFRASTRUCTURE AUDIT
## Cerita Raya (Digital Wedding Invitation) & AlbumCerita (Disposable Camera)
**Phase 2K — Production Infrastructure & Repository Separation**

- **Audit Date:** 2026-11-24  
- **Audit Mode:** READ-ONLY AUDIT (Zero changes made to code, schema, containers, or storage)  
- **VPS Host Target:** `43.133.131.144` (`ceritaraya.my.id`)  
- **Target Architecture:** Two independent Git repositories, two standalone Next.js Docker containers, one shared self-hosted Supabase instance, one shared Cloudeka S3 bucket.

---

## 1. Executive Summary

This audit assesses the safe, zero-downtime separation of **Cerita Raya** (Digital Wedding Invitation) and **AlbumCerita** (Disposable Camera / Photo Album) into two completely independent repositories and application deployments while retaining the existing single VPS, self-hosted Supabase PostgreSQL instance, and Cloudeka S3 bucket.

### Key Audit Findings

1. **Production Data Footprint (Verified Live):**
   - **Events:** 3 events in PostgreSQL (`2WGN8J4G` "Arunika Birthday" [AlbumCerita], `U3ZJWV6M` "David & Valerie Wedding's Album" [AlbumCerita], `E9LEJ3AP` "Untitled Event" [Cerita Raya Wedding Invitation]).
   - **Digital Invitation:** 1 published wedding invitation (`99c43f4e-...`) using the Arunika template with 10 configured sections (Opening Gate, Cover, Couple, Event Details, Love Story, Location, Gallery, Wishes, Gift, Closing) and 3 live guest wishes.
   - **AlbumCerita:** 51 uploaded photos and 118 guest contributor sessions recorded across active events.
   - **Storage Objects:** Cloudeka S3 bucket `cerita-raya-storage-0ow553` actively serves binary media under prefixes `wedding-invitations/`, `covers/`, `albumcerita_photos/` (legacy), and `{event_uuid}/`.

2. **Codebase Coupling State:**
   - Both products currently reside in a single repository (`byceritaraya/ceritaraya-albumcerita`).
   - **Crucial Positive Finding:** Product business logic is already strictly modularized. Cerita Raya features live under `src/features/wedding-invitation/` and `src/app/invitation/`. AlbumCerita lives under `src/lib/film/`, `src/app/event/`, `src/app/guest/`, `src/app/host/`, and `src/app/_components/album-view.tsx`.
   - **Zero cross-product code imports exist:** AlbumCerita never imports from `wedding-invitation`, and Cerita Raya never imports from `lib/film` or `album-view`.
   - The only convergence point is the shared admin service router (`src/app/admin/(protected)/events/[eventId]/services/[serviceSlug]/page.tsx`) and the shared `events` table.

3. **Database Coupling State:**
   - Both products share the `events` table as their foreign key anchor.
   - The `events` table carries AlbumCerita-specific `NOT NULL` columns (`film_recipe_id`, `photos_per_guest`, `max_contributors`, `retention_months`, `expires_at`). Cerita Raya events are forced to populate these fields even though they are unused by invitations.
   - Database tables are otherwise clearly demarcated (`wedding_*` vs `photos`/`contributors`/`film_recipes`).

4. **VPS Resource Capacity:**
   - Specs: Ubuntu 24.04, 2 vCPU, 4 GB RAM, 59 GB disk (~1.8 GB RAM free, ~937 MB swap used, ~37 GB disk free).
   - The 12 Supabase Docker containers consume ~1.8–2.0 GB RAM.
   - Running two lightweight Next.js standalone containers (150–250 MB RAM each) is **fully feasible** on this VPS (~500 MB total runtime overhead).
   - **Critical Warning:** Building Next.js images on the VPS itself will exhaust memory and trigger Linux OOM-killer. Docker images **must be built externally** (via GitHub Actions) and pulled onto the VPS.

5. **Strategic Recommendation:** **GO (Phased Execution)**. Reject monorepo/Turborepo complexity in favor of two clean, independent repositories (`ceritaraya-invitation` and `albumcerita`) with shared infrastructure access.

---

## 2. Current VPS Infrastructure Architecture

### 2.1 Host Specifications & Resource Baseline

| Metric | Measured Value | Analysis / Constraint |
|---|---|---|
| **Operating System** | Ubuntu 24.04 LTS (x86_64) | Modern kernel, Docker native support |
| **CPU** | 2 vCPU | Adequate for lightweight SSR / API routing; idle load < 5% |
| **Total Physical RAM** | 4.0 GB | Fixed capacity |
| **Available RAM** | ~1.8 GiB (~45%) | Supabase stack consumes ~2.0–2.2 GiB |
| **Swap Usage** | ~937 MiB | Indicates previous memory pressure during compilation/bursts |
| **Disk Size** | ~59 GB | Root filesystem |
| **Available Disk** | ~37 GB (~62%) | Ample storage for Docker image layers and local logs |
| **Public IP** | `43.133.131.144` | Tencent Cloud infrastructure |
| **Live Domain** | `ceritaraya.my.id` | A-record points to `43.133.131.144` |

### 2.2 Active Docker Container Stack (Supabase Self-Hosted)

The VPS currently operates 12 containers managed via Supabase Docker Compose:

```
VPS Host (43.133.131.144)
│
├── Caddy (Reverse Proxy - Port 80/443, TLS via Let's Encrypt)
│   │
│   ├── /rest/v1/*       ───► Kong (Port 8000) ──► supabase-rest (PostgREST)
│   ├── /auth/v1/*       ───► Kong (Port 8000) ──► supabase-auth (GoTrue)
│   ├── /storage/v1/*    ───► Kong (Port 8000) ──► supabase-storage
│   ├── /realtime/v1/*   ───► Kong (Port 8000) ──► realtime-dev (Realtime)
│   └── / (Studio UI)    ───► Protected by HTTP Basic Auth (Realm: "restricted")
│
├── Supporting Containers:
│   ├── supabase-db (PostgreSQL 15)
│   ├── supabase-pooler (Supavisor / PgBouncer on 5432)
│   ├── supabase-meta
│   ├── supabase-imgproxy
│   └── supabase-edge-functions
│
└── Existing Next.js Application Processes:
    ├── Bound locally / within Docker bridge network
    └── Reverse-proxied via Caddy
```

### 2.3 Application Process Discovery

- **Caddy Reverse Proxy Behavior:**
  - Direct HTTPS access to `https://ceritaraya.my.id/` challenges with `401 Unauthorized` (`WWW-Authenticate: Basic realm="restricted"`), protecting the Supabase Studio dashboard.
  - API endpoints (`/rest/v1/`, `/auth/v1/`) pass through Caddy to Kong and validate the `apikey` / JWT Bearer token.
  - `/storage/v1/status` returns HTTP 200 publicly.
- **Port Security Verification:**
  - Ports 3000, 3001, and 3002 return `ECONNREFUSED` on the public IP, confirming they are bound internally (`127.0.0.1` or internal Docker network).
  - External web traffic is strictly routed through Caddy over ports 80 and 443.

---

## 3. Current Repository Structure & Separation Feasibility

### 3.1 Repository Identity
- **Repository:** `byceritaraya/ceritaraya-albumcerita`
- **Branch:** `main` (clean working directory, tracking `origin/main`)
- **Package Manager:** `npm` (v10+), Next.js `15.5.19`, React `19.1.0`
- **Build Mode:** Next.js App Router with Turbopack

### 3.2 Codebase Partition Analysis

```
ceritaraya-albumcerita/
│
├── [CERITA RAYA EXCLUSIVE]
│   ├── src/app/invitation/[slug]/               # Public wedding invitation viewer
│   ├── src/features/wedding-invitation/         # Full feature module (1,294 line actions.ts)
│   │   ├── components/                          # image-upload, section-manager-list
│   │   ├── section-editors/                     # 10 modular section editors + registry
│   │   ├── templates/arunika/                   # Arunika wedding template components
│   │   ├── templates/registry.ts                # Template catalog registry
│   │   ├── templates/types.ts                   # Section data type definitions
│   │   └── utils/media.ts                       # Public media URL resolver (/api/media/download)
│   └── src/app/admin/(preview)/events/...       # Invitation admin preview route
│
├── [ALBUMCERITA EXCLUSIVE]
│   ├── src/app/album/[slug]/                    # Public album view (857 lines)
│   ├── src/app/event/[eventId]/                 # Guest capture, film-roll development
│   ├── src/app/guest/[slug]/                    # Guest PIN auth + camera UI
│   ├── src/app/host/[slug]/                     # Host PIN auth + photo moderation
│   ├── src/app/join/                            # Legacy guest entry point
│   ├── src/app/api/download/[slug]/             # ZIP archive exporter
│   ├── src/app/_components/album-view.tsx       # Core album grid & auto-publish countdown
│   ├── src/app/_components/photo-lightbox.tsx   # Photo modal viewer
│   ├── src/app/_components/splash-screen.tsx    # Film camera splash
│   ├── src/lib/film/FilmRenderer.ts             # Canvas-based client-side film processor
│   ├── src/lib/film/processors/                 # Grain, Halation, Vignette, BaseAdjustments
│   ├── src/lib/film/FilmImage.tsx               # Processed image React component
│   └── src/lib/film/recipes.ts                  # Server queries for film_recipes table
│
├── [SHARED PLATFORM CODE - CANDIDATE FOR DUPLICATION]
│   ├── src/lib/media.ts                         # S3 / Cloudeka SDK abstraction (AWS S3 SDK)
│   ├── src/lib/pin.ts                           # PIN generation & scrypt hashing
│   ├── src/lib/pin-flash.ts                     # Single-use flash cookie for PIN display
│   ├── src/lib/encryption.ts                    # AES-256-GCM encryption for host PINs
│   ├── src/lib/event-generators.ts              # Slug & short event ID generator
│   ├── src/lib/supabase/client.ts               # Browser Supabase client
│   ├── src/lib/supabase/server.ts               # Server Component Supabase client (cookies)
│   ├── src/lib/supabase/service.ts              # Service role client (bypasses RLS)
│   ├── src/lib/supabase/middleware.ts           # Session refresh helper
│   ├── src/lib/i18n/ & src/locales/             # Bilingual EN/ID dictionary
│   └── src/app/api/media/download/              # Proxy route for S3 presigned images
│
└── [SHARED ADMIN PORTAL - CURRENT CONVERGENCE POINT]
    ├── src/app/admin/login/                     # Supabase Auth email/password login
    ├── src/app/admin/setup/                     # Initial admin bootstrap helper
    ├── src/app/admin/(protected)/page.tsx       # Shared dashboard (client, event, service counts)
    ├── src/app/admin/(protected)/clients/       # CRM Client list & form
    ├── src/app/admin/(protected)/events/        # Event management & service routing
    └── src/middleware.ts                        # Route guard for /admin
```

### 3.3 Separation Feasibility Assessment

- **Is separation possible without monorepo tooling?** **YES.**
- Because there are zero cross-product imports, creating two standalone repositories (`ceritaraya-invitation` and `albumcerita`) is cleaner, safer, and less complex than introducing Turborepo, pnpm workspaces, and package linking for a solo developer.
- Shared utilities (`media.ts`, `supabase/service.ts`, `pin.ts`, `i18n`) comprise fewer than 800 lines of stable code. Duplicating them into each standalone repo completely eliminates cross-package build pipelines and dependency coupling.

---

## 4. Product Ownership Matrix

| Dimension | Cerita Raya (Digital Invitation) | AlbumCerita (Disposable Camera) |
|---|---|---|
| **Product Purpose** | Interactive digital wedding invitation & RSVP | Retro digital disposable camera & live guest album |
| **Primary End-Users** | Wedding guests, invited couples, family | Event attendees, event hosts/photographers |
| **Public Routes** | `/invitation/[slug]` | `/album/[slug]`, `/guest/[slug]`, `/event/[eventId]`, `/join` |
| **Host/Admin Routes** | Admin invitation editor & preview | `/host/[slug]`, host moderation tools |
| **Storage Keys Prefix** | `wedding-invitations/{eventUUID}/...` | `{eventUUID}/...`, `covers/...`, `albumcerita_photos/...` |
| **Database Tables** | `wedding_invitations`, `wedding_invitation_templates`, `wedding_invitation_sections`, `wedding_wishes` | `photos`, `contributors`, `film_recipes`, `client_sessions`, `pin_attempts` |
| **Shared Tables (Transition)** | `events`, `clients`, `services`, `event_services` | `events`, `film_recipes`, `admin_users` |
| **Target Tables (Clean)** | `cr_events`, `cr_invitations`, `cr_sections`, `cr_wishes` | `ac_events`, `ac_photos`, `ac_contributors`, `ac_sessions` |
| **Client-Side Heavy Logic**| Opening gate animation, countdown, gallery, RSVP | HTML5 Canvas WebGL film grain/halation rendering |
| **Target Repository** | `byceritaraya/ceritaraya-invitation` | `byceritaraya/albumcerita` |
| **Target Docker Container**| `ceritaraya-invitation-app` (Port 3000) | `albumcerita-app` (Port 3001) |

---

## 5. Supabase Database Dependency Map

### 5.1 Live Table Verification & Row Counts

Direct PostgREST inspection of `https://ceritaraya.my.id/rest/v1/` confirmed the following exact live state:

| Table Name | Live Rows | Exclusivity | Description & Critical Fields |
|---|---|---|---|
| `events` | **3** | **Shared Anchor** | Core event record (`id`, `event_id`, `slug`, `client_id`, `name`) |
| `photos` | **51** | **AlbumCerita** | Contributor photo uploads (`event_id`, `storage_path`, `is_hidden`) |
| `contributors` | **118** | **AlbumCerita** | Guest sessions (`event_id`, `display_name`, `roll_developed_at`) |
| `client_sessions` | *Active* | **AlbumCerita** | Host login tokens (`event_id`, `session_token`, `expires_at`) |
| `pin_attempts` | *Active* | **AlbumCerita** | Brute force IP logging (`ip_address`, `event_id`, `succeeded`) |
| `film_recipes` | **5** | **AlbumCerita** | Camera film color/grain presets (`name`, `slug`, `settings`) |
| `wedding_invitations` | **1** | **Cerita Raya** | Invitation configuration (`event_id`, `template_id`, `status: published`) |
| `wedding_invitation_templates` | **1** | **Cerita Raya** | Template registry (`arunika`) |
| `wedding_invitation_sections` | **10** | **Cerita Raya** | Section JSONB payloads (`invitation_id`, `section_key`, `sort_order`, `data`) |
| `wedding_wishes` | **3** | **Cerita Raya** | Guest RSVP & greetings (`invitation_id`, `guest_name`, `message`, `attendance`) |
| `clients` | **2** | **Platform CRM** | `CLI-0000` (Internal legacy), `CLI-0001` (Arunika Nawilla Pranata) |
| `services` | **2** | **Platform Catalog**| `disposable-camera`, `wedding-invitation` |
| `event_services` | **3** | **Platform Junction**| 1:1 junction assigning each event its active service |
| `admin_users` | **1** | **Platform Auth** | Superadmin user profile linked to `auth.users` |

### 5.2 Live Event Inspection

```json
[
  {
    "id": "c9e2bd68-dfe4-4067-9f38-ff50137e4511",
    "event_id": "U3ZJWV6M",
    "slug": "david-and-valerie-wedding-300626",
    "name": "David & Valerie Wedding's Album",
    "service": "disposable-camera",
    "photos_count": 50,
    "client": "CLI-0000"
  },
  {
    "id": "93b8fe01-4e1d-4436-a98d-054bd92cd844",
    "event_id": "2WGN8J4G",
    "slug": "arunika-birthday-210826",
    "name": "Arunika Birthday",
    "service": "disposable-camera",
    "photos_count": 1,
    "client": "CLI-0001"
  },
  {
    "id": "99580622-5414-41aa-9c3a-391dbda96708",
    "event_id": "E9LEJ3AP",
    "slug": "untitled-event-240826",
    "name": "Untitled Event",
    "service": "wedding-invitation",
    "invitation_status": "published",
    "sections_count": 10,
    "wishes_count": 3,
    "client": "CLI-0001"
  }
]
```

### 5.3 Database Coupling Points & Structural Hazards

```
                               ┌─────────────┐
                               │   clients   │
                               └──────┬──────┘
                                      │ 1:N
                               ┌──────▼──────┐
            ┌──────────────────┤   events    ├──────────────────┐
            │                  └──────┬──────┘                  │
            │ 1:N                     │ 1:1                     │ 1:N
     ┌──────▼──────┐           ┌──────▼──────┐           ┌──────▼──────┐
     │   photos    │           │wedding_invi-│           │event_services│
     │(AlbumCerita)│           │   tations   │           └──────┬──────┘
     └─────────────┘           │(Cerita Raya)│                  │ N:1
                               └──────┬──────┘           ┌──────▼──────┐
                                      │ 1:N              │  services   │
                               ┌──────▼──────┐           └─────────────┘
                               │wedding_invi-│
                               │tation_secti-│
                               │    ons      │
                               └─────────────┘
```

1. **Foreign Key Duality on `events`:**
   Both `photos` and `wedding_invitations` have `ON DELETE CASCADE` foreign keys to `events(id)`.
2. **Schema Contamination on `events`:**
   `film_recipe_id` has a `NOT NULL` constraint referencing `film_recipes(id)`. When Cerita Raya creates an event, it is forced to insert a dummy `film_recipe_id`, `photos_per_guest` (10), `max_contributors` (50), etc., because these columns belong to AlbumCerita.
3. **Database Function RPCs:**
   - `create_event_with_services`: Creates event + event_services in a single transaction. Currently writes AlbumCerita parameters into `events`.
   - `reorder_wedding_invitation_sections`: Scoped strictly to `wedding_invitation_sections` (Cerita Raya exclusive, zero cross-product risk).

---

## 6. Supabase Authentication & Security Audit

### 6.1 Current Auth Model

1. **Admin Users:**
   - Handled via native Supabase Auth (`auth.users`) joining to `public.admin_users`.
   - Role enum: `admin_role ('admin', 'superadmin')`.
   - **Critical Vulnerability for Multi-App Separation:** The current `admin_users` table has no product scoping. Any user who authenticates as an admin has valid credentials for both Cerita Raya and AlbumCerita administration.
2. **End-Users (Guests & Hosts):**
   - **Cerita Raya Guests:** Unauthenticated public access. Custom greeting passed via `?to=RecipientName`. Wishes submitted anonymously (honeypot protected).
   - **AlbumCerita Guests:** PIN-authenticated. PIN is verified against `events.guest_pin_hash`, creating a row in `contributors` and setting an HTTP-only cookie `contributor_id`.
   - **AlbumCerita Hosts:** PIN-authenticated. PIN verified against `events.host_pin_hash`, generating a 30-day session token in `client_sessions` stored in cookie `host_session_<slug>`.
3. **Service Role Key Usage:**
   - All Server Actions across both products use `createServiceClient()` (`SUPABASE_SERVICE_ROLE_KEY`), bypassing Row Level Security completely.
   - **Implication:** Because both deployed containers will hold the Service Role Key, security boundaries are enforced exclusively at the application layer, not the database role layer.

### 6.2 Target Security Isolation

To prevent cross-product access when sharing one Supabase instance:
- **Admin Isolation:**
  - Option A (Recommended): Add `product text CHECK (product IN ('ceritaraya', 'albumcerita', 'all'))` to `admin_users`. In Cerita Raya's admin middleware, reject users without `product IN ('ceritaraya', 'all')`.
  - Option B: Use two separate tables: `cr_admin_users` and `ac_admin_users`.
- **Credential Hygiene:**
  - Never pass `SUPABASE_SERVICE_ROLE_KEY` to client components or the browser.
  - Store application-specific secrets (`PIN_ENCRYPTION_KEY`) only in the AlbumCerita environment.

---

## 7. Cloudeka S3 Storage Dependency Map

### 7.1 Existing Object Structure (Live Bucket: `cerita-raya-storage-0ow553`)

Inspection of the actual bucket revealed 4 primary active prefixes:

```
cerita-raya-storage-0ow553/
├── wedding-invitations/                # Cerita Raya uploads (10+ objects)
│   └── 99580622-5414-41aa-9c3a.../     # Event UUID
│       ├── cover/1787594546134.webp
│       ├── couple/1787646837486.jpeg
│       ├── event_details/1788096378.webp
│       ├── gallery/1787843372288.jpg
│       └── opening_gate/1788112724.webp
│
├── covers/                             # Shared/AlbumCerita cover images (3 objects)
│   ├── 2WGN8J4G-1787228931969.webp
│   ├── U3ZJWV6M-1786893623195.webp
│   └── UZKPUQBU-1787137763380.webp
│
├── albumcerita_photos/                 # Legacy Supabase Storage uploads (10+ objects)
│   └── 78e93f29-42a3-4673-b87f.../
│       └── 0b893aa4-7375-41be-bc2c...jpg
│
└── 93b8fe01-4e1d-4436-a98d-054bd92cd844/ # Modern AlbumCerita direct uploads
    └── d027410a-d716-4527-ae6c...webp
```

### 7.2 Media Resolution & Fallback Logic

In `src/lib/media.ts`, media retrieval uses `resolveMediaKey(objectKey)`:
1. Checks root `objectKey` via S3 `HeadObject`.
2. Fallback check: if not found at root, checks `albumcerita_photos/${objectKey}` (handling legacy imported objects).
3. Caches resolved path in an in-memory `Map` to prevent duplicate `HeadObject` requests.
4. Generates an AWS S3 presigned URL (1 hour expiration) or returns a direct URL if `CLOUDEKA_PUBLIC_BASE_URL` is set.

### 7.3 Target Storage Structure (Zero-Disruption Migration)

> [!IMPORTANT]
> **Strict Rule:** NEVER rename, move, or delete existing objects in Cloudeka S3. Old URLs and database records reference these exact paths.

For **future** uploads after repository separation:
- **Cerita Raya:** Write exclusively to `ceritaraya/invitations/{eventUUID}/...` (or preserve existing `wedding-invitations/{eventUUID}/...`).
- **AlbumCerita:** Write exclusively to `albumcerita/photos/{eventUUID}/...` and `albumcerita/covers/...`.
- Both apps retain the legacy fallback logic in `media.ts` so historical photos remain accessible.

---

## 8. VPS Resource Assessment & Capacity Planning

### 8.1 Resource Budget Analysis

```
Total Physical Memory: 4,096 MB (4.0 GB)
┌─────────────────────────────────────────────────────────────┐
│ OS Kernel & System Daemons (systemd, journald, sshd): 350 MB│
├─────────────────────────────────────────────────────────────┤
│ Supabase Stack (12 Docker Containers):            2,000 MB  │
│  - PostgreSQL (supabase-db): ~450 MB                        │
│  - Caddy, Kong, Storage, Auth, Realtime, Pooler: ~1,100 MB  │
│  - Studio, Imgproxy, Meta: ~450 MB                          │
├─────────────────────────────────────────────────────────────┤
│ Available Headroom:                                1,746 MB │
│                                                             │
│ [PLANNED PRODUCTION ALLOCATION]                             │
│  - Container 1: Cerita Raya (Next.js Standalone):    300 MB │ (Limit: 512 MB)
│  - Container 2: AlbumCerita (Next.js Standalone):    300 MB │ (Limit: 512 MB)
│  - Safety Buffer for In-Memory Requests/Surges:      600 MB │
│  - Reserved Cache / Buffers:                         546 MB │
└─────────────────────────────────────────────────────────────┘
```

### 8.2 The Critical Risk: Local Next.js Compilation

- Running `npm run build` or `next build` inside the VPS spawns Node.js compilation processes and TypeScript type checks that frequently exceed **1.8 GB RAM**.
- In an environment with only ~1.8 GB free and 937 MB swap already active, a local build **will trigger Linux OOM (Out Of Memory) killer**.
- If OOM kills `supabase-db` (Postgres container), the database will crash and risk index or transaction corruption.

### 8.3 Recommended Build & Deployment Pipeline

```
Developer Push ──► GitHub Repository (main)
                         │
                         ▼
             GitHub Actions CI Runner (Free 7GB RAM cloud runner)
                         │
                         ├── 1. Install dependencies & Run tests
                         ├── 2. Run Next.js build (output: 'standalone')
                         ├── 3. Build minimal Docker container (Alpine-based, ~120 MB)
                         └── 4. Push image to GitHub Container Registry (ghcr.io)
                                 │
                                 ▼
                     VPS Deployment (Webhook / SSH)
                         │
                         ├── 1. docker compose pull (Pulls lightweight ~120MB image)
                         └── 2. docker compose up -d (Instant zero-downtime swap)
```

**Benefits:**
- **Zero build load on VPS:** CPU and RAM on the VPS remain completely stable during deployment.
- **Fast rollbacks:** A previous image tag can be redeployed in 5 seconds.
- **Strict resource limits:** Both application containers can be capped with `mem_limit: 512m` in Docker Compose.

---

## 9. Recommended Target Architecture

```
                               Internet
                                  │
                                  ▼
                    ┌───────────────────────────┐
                    │       Caddy (VPS)         │
                    │   Reverse Proxy & SSL     │
                    └─────────────┬─────────────┘
                                  │
         ┌────────────────────────┼────────────────────────┐
         │ :443                   │ :443                   │ :443
         ▼                        ▼                        ▼
Host: ceritaraya.com    Host: albumcerita...     Host: ceritaraya.my.id
(or admin.ceritaraya)             │                        │
         │                        │                        │
         ▼                        ▼                        ▼
┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐
│ Docker Container │    │ Docker Container │    │ Docker Containers│
│  ceritaraya-app  │    │  albumcerita-app │    │  Supabase Stack  │
│  (Next.js App)   │    │  (Next.js App)   │    │  (Kong, DB, etc.)│
│   Port: 3000     │    │   Port: 3001     │    │   Port: 8000     │
└────────┬─────────┘    └────────┬─────────┘    └────────┬─────────┘
         │                       │                       │
         └───────────────────────┴───────────────────────┘
                                 │
               Internal Network & Cloud Storage
                                 │
                 ┌───────────────┴───────────────┐
                 │                               │
                 ▼                               ▼
       ┌──────────────────┐            ┌──────────────────┐
       │   PostgreSQL     │            │   Cloudeka S3    │
       │  (Supabase DB)   │            │  Object Storage  │
       │  Single Database │            │  Single Bucket   │
       └──────────────────┘            └──────────────────┘
```

### Domain Routing Strategy in Caddy

```caddy
# Caddyfile on VPS

# 1. Cerita Raya - Public Invitation & Admin
ceritaraya.com, admin.ceritaraya.com {
    reverse_proxy localhost:3000
}

# 2. AlbumCerita - Guest Camera, Host Moderation, Public Album
albumcerita.ceritaraya.com {
    reverse_proxy localhost:3001
}

# 3. Supabase API & Studio
ceritaraya.my.id {
    # Public API paths pass directly to Kong
    @api path /rest/v1/* /auth/v1/* /storage/v1/* /realtime/v1/*
    handle @api {
        reverse_proxy localhost:8000
    }

    # Root Studio UI protected by basic auth
    handle {
        basicauth {
            admin $2a$14$...hashed_password...
        }
        reverse_proxy localhost:8000
    }
}
```

---

## 10. Migration Risks & Mitigation Strategies

| Risk Category | Specific Risk | Severity | Mitigation Strategy |
|---|---|---|---|
| **Data Preservation** | Loss of existing 51 photos or 3 wedding wishes | **CRITICAL** | Run full `pg_dump` of Supabase DB before any changes; no drop or truncate statements allowed. |
| **Media URL Broken** | Historical photos fail to load via S3 | **HIGH** | Retain `resolveMediaKey()` fallback logic in `media.ts` on both repositories; do not rename S3 keys. |
| **Memory Exhaustion** | VPS runs out of RAM and crashes PostgreSQL | **HIGH** | Build Docker images on GitHub Actions; enforce `mem_limit: 512m` on app containers. |
| **Admin Hijacking** | AlbumCerita admin accesses Cerita Raya backend | **MEDIUM** | Introduce product role check (`admin_users.product` or separate admin tables). |
| **Schema Dependency** | Cerita Raya fails to insert into `events` due to AlbumCerita `NOT NULL` columns | **MEDIUM** | Relax `film_recipe_id` and camera constraint checks on `events` to nullable in Phase B. |
| **Deploy Downtime** | Site unreachable during port remapping | **LOW** | Spin up new containers on new ports first; switch Caddyfile reverse proxy upstream atomically with `caddy reload`. |

---

## 11. Detailed Phased Migration Plan

### Phase A — Pre-Migration Snapshot & Baselines
- [ ] Export full PostgreSQL backup from VPS:
  ```bash
  docker exec -t supabase-db pg_dump -U postgres postgres > backup_pre_separation_$(date +%F).sql
  ```
- [ ] Record baseline verification checklist:
  - Event `E9LEJ3AP` (`/invitation/untitled-event-240826`) renders all 10 sections and 3 wishes.
  - Event `U3ZJWV6M` (`/album/david-and-valerie-wedding-300626`) renders photos correctly.
  - S3 test read on both prefixes.

### Phase B — Database Constraint Relaxation (Additive Only)
- [ ] Create additive migration `supabase/migrations/20261201000000_relax_shared_event_constraints.sql`:
  ```sql
  -- Allow Cerita Raya events to exist without AlbumCerita camera fields
  ALTER TABLE events ALTER COLUMN film_recipe_id DROP NOT NULL;
  ALTER TABLE events ALTER COLUMN photos_per_guest DROP NOT NULL;
  ALTER TABLE events ALTER COLUMN max_contributors DROP NOT NULL;
  ALTER TABLE events ALTER COLUMN retention_months DROP NOT NULL;
  ALTER TABLE events ALTER COLUMN expires_at DROP NOT NULL;
  ALTER TABLE events ALTER COLUMN pin_hash DROP NOT NULL;
  ```
- [ ] Apply to live Supabase DB. Verify that existing AlbumCerita events remain 100% operational.

### Phase C — Repository Extraction
1. **Repository 1: `ceritaraya-invitation`**
   - Fork or clone from current repo.
   - Retain: `src/features/wedding-invitation/`, `src/app/invitation/`, `src/app/admin/`, shared `src/lib/` utilities.
   - Remove: `src/app/album/`, `src/app/event/`, `src/app/guest/`, `src/app/host/`, `src/app/join/`, `src/lib/film/`, `src/app/_components/album-view.tsx`.
   - Update `next.config.ts` with standalone output: `output: 'standalone'`.
   - Add Dockerfile (multi-stage Alpine Node.js).
2. **Repository 2: `albumcerita`**
   - Fork or clone from current repo.
   - Retain: `src/app/album/`, `src/app/event/`, `src/app/guest/`, `src/app/host/`, `src/app/join/`, `src/lib/film/`, `src/app/_components/`, shared `src/lib/` utilities.
   - Remove: `src/features/wedding-invitation/`, `src/app/invitation/`.
   - Admin routes in AlbumCerita focused exclusively on event photo moderation & camera settings.
   - Update `next.config.ts` with `output: 'standalone'`.
   - Add Dockerfile.

### Phase D — Independent Docker Deployment on VPS
- [ ] Setup GitHub Actions workflow on both repositories to build Docker images and push to GitHub Container Registry (`ghcr.io/byceritaraya/...`).
- [ ] Create production `docker-compose.apps.yml` on VPS:
  ```yaml
  version: '3.8'
  services:
    ceritaraya-app:
      image: ghcr.io/byceritaraya/ceritaraya-invitation:latest
      restart: always
      ports:
        - "127.0.0.1:3000:3000"
      env_file: .env.ceritaraya
      mem_limit: 512m

    albumcerita-app:
      image: ghcr.io/byceritaraya/albumcerita:latest
      restart: always
      ports:
        - "127.0.0.1:3001:3000"
      env_file: .env.albumcerita
      mem_limit: 512m
  ```
- [ ] Pull and start both containers. Verify healthy status on localhost:3000 and localhost:3001.

### Phase E — Reverse Proxy Cutover & Validation
- [ ] Update VPS Caddyfile to point domains to `127.0.0.1:3000` (Cerita Raya) and `127.0.0.1:3001` (AlbumCerita).
- [ ] Execute zero-downtime reload: `caddy reload`.
- [ ] Validate all test events:
  - Access `ceritaraya.com/invitation/untitled-event-240826` → Verify all 10 sections render.
  - Access `albumcerita.ceritaraya.com/album/david-and-valerie-wedding-300626` → Verify photos render.
  - Test guest photo upload on AlbumCerita → verify photo enters S3.
  - Test guest wish submission on Cerita Raya → verify wish enters DB.

### Phase F — Post-Migration Cleanup
- [ ] Decommission the old monolithic process on the VPS.
- [ ] Clean up dangling Docker images: `docker image prune -f`.
- [ ] Archive the old combined repository or keep as read-only historical archive.

---

## 12. Rollback Strategy

At every step of this migration, rollback can be accomplished in under 2 minutes:

1. **If Caddy reverse proxy fails:**
   Revert Caddyfile upstream back to the original monolithic port and run `caddy reload`.
2. **If a new Docker container crashes or has bugs:**
   Stop the new container (`docker compose stop ceritaraya-app`), restart the original monolithic process.
3. **If database schema change causes errors:**
   The only schema change is dropping `NOT NULL` constraints (additive). No tables or columns are deleted. If needed, re-add constraints using `ALTER TABLE events ALTER COLUMN ... SET NOT NULL`.
4. **If media fails to load:**
   No S3 files are moved. S3 credentials and endpoint remain untouched throughout the entire process.

---

## 13. Go / No-Go Recommendation

### Verdict: **GO (Approved for Phased Execution)**

### Justification:
1. **Clean Code Boundaries:** The two products have **zero cross-imports**. Code separation requires simple file copying/deletions, not architectural refactoring.
2. **VPS Capacity Is Sufficient:** With 1.8 GB free RAM, running two standalone Next.js production containers (totaling ~500 MB RAM) is well within safety thresholds, provided Docker builds occur off-host via GitHub Actions.
3. **Low Complexity:** By choosing **two independent Git repositories** over a monorepo, we avoid Turborepo orchestration, pnpm workspaces, and package hoisting quirks. A single developer can manage two standard repositories with far less friction.
4. **Data Safety Guaranteed:** All 51 photos, 118 contributors, and 1 published wedding invitation remain untouched in their existing tables and S3 paths.

---

## 14. Open Questions & Assumptions

### Confirmed Facts
- VPS has 4 GB RAM, 2 vCPU, 59 GB disk, running self-hosted Supabase with Caddy.
- Supabase URL is `https://ceritaraya.my.id`.
- Cloudeka bucket is `cerita-raya-storage-0ow553` in region `kencana`.
- Live database contains 3 events across both products.

### Assumptions
- DNS for `ceritaraya.com` and `albumcerita.ceritaraya.com` can be pointed to `43.133.131.144` when ready for production cutover.
- GitHub Actions has access to push images to a private registry (e.g. GitHub Packages / GHCR).

### Open Questions for Developer Approval
1. **Domain Finalization:** Do you wish to keep `ceritaraya.com` for invitations and `albumcerita.ceritaraya.com` for disposable camera, or use another domain?
2. **Admin Unification vs Separation:** Should Cerita Raya Admin and AlbumCerita Admin remain as separate routes within each independent app, or do you eventually want a single unified Superadmin dashboard? (Recommended: separate admin panels inside each respective repo for full autonomy).

---
*Report completed. No code, configuration, or infrastructure was modified during this audit.*
