# MONOREPO ARCHITECTURE AUDIT
## Cerita Raya + AlbumCerita — Phase 2J.8

**Prepared:** 2026-11-23  
**Status:** READ-ONLY AUDIT — No implementation authorised until approval  
**Scope:** `ceritaraya-albumcerita` repository, current state

---

## 1. Executive Summary

The existing codebase is a **single Next.js 15 application** that hosts two distinct product surfaces:

- **AlbumCerita** — Disposable Camera / Digital Photo Album (the original, fully implemented product)
- **Cerita Raya** — Digital Wedding Invitation (actively developed, in Phase 2J)

Both products share:
- One Next.js App Router application
- One Supabase PostgreSQL database
- One Cloudeka S3 bucket
- One admin panel
- One `events` table as the central entity
- One set of environment variables

The application already has a **services architecture** at the database level (`services`, `event_services` tables), where each event activates exactly one service (`disposable-camera` or `wedding-invitation`). This is a strong architectural foundation for multi-product separation.

**Go / No-Go Recommendation (preliminary):** A monorepo migration is feasible and advisable, but **not urgent right now**. The highest-value preparatory step is clarifying the `events` table ownership model before splitting. See Section 15 for the full Go / No-Go recommendation.

---

## 2. Existing Architecture

The current architecture is a **unified monolith** with these characteristics:

| Dimension | Current State |
|-----------|---------------|
| Framework | Next.js 15.5.19, App Router, TypeScript |
| Package manager | npm (package-lock.json present, no pnpm-workspace.yaml) |
| Build tool | Turbopack (dev + build) |
| Deployment | Single Vercel project (inferred) |
| Database | Supabase PostgreSQL |
| Auth | Supabase Auth (admin login only; guests use PIN cookies) |
| Storage | Cloudeka S3-compatible (StorageGRID) |
| Monorepo tooling | None — no Turborepo, no pnpm workspaces |
| Feature isolation | Partial — `src/features/wedding-invitation/` namespace exists |
| Shared code | `src/lib/` — used by both products without separation |

> [!IMPORTANT]
> The project uses **npm** (not pnpm). The proposed architecture uses pnpm workspaces + Turborepo. This requires a package manager migration as a prerequisite.

---

## 3. Current Folder Structure

Actual structure as found in the repository:

```
ceritaraya-albumcerita/
├── .env.example
├── .env.local
├── .gitignore
├── components.json
├── eslint.config.mjs
├── next.config.ts
├── package.json                        ← npm, single app
├── package-lock.json
├── postcss.config.mjs
├── tsconfig.json
├── public/
│   └── (default Next.js SVGs only)
│
├── docs/
│   └── self-hosted-supabase-migration.md
│
├── supabase/
│   └── migrations/                     ← 18 migration files
│       ├── 20260615000000_init_schema.sql            (AlbumCerita foundation)
│       ├── 20260618000000_sprint_3c_additive.sql
│       ├── 20260618000001_fix_client_sessions.sql
│       ├── 20260618000002_add_plain_guest_pin.sql
│       ├── 20260626000000_sprint_3da_publish.sql
│       ├── 20260719000000_sprint_3f_film_recipes.sql
│       ├── 20260719000001_add_roll_development_gate.sql
│       ├── 20260730000000_fix_film_recipe_settings.sql
│       ├── 20260812000000_add_auto_publish_at.sql
│       ├── 20260816000000_phase1_clients.sql          (Cerita Raya CRM)
│       ├── 20260816000001_phase1_services.sql         (service catalog)
│       ├── 20260816000002_phase1_event_services.sql   (junction)
│       ├── 20260816000003_phase1_events_client_id.sql
│       ├── 20260816000004_create_event_with_services_rpc.sql
│       ├── 20260816000005_add_host_pin_encrypted.sql
│       ├── 20260823000000_phase2j1_wedding_invitation_foundation.sql
│       ├── 20260823000001_phase2j2_update_section_constraint.sql
│       ├── 20260823000002_phase2j4a_reorder_rpc.sql
│       ├── 20260831000000_phase2j4i_add_opening_gate_section.sql
│       ├── 20260927000000_phase2j6_arunika_expansion.sql
│       ├── add_film_recipes.sql                       (unnumbered legacy)
│       ├── FINAL_PRODUCTION_SCHEMA.sql               (reference snapshot)
│       └── update_film_recipes_sprint_3f.sql          (unnumbered legacy)
│
└── src/
    ├── middleware.ts                    ← Supabase session refresh + admin guard
    │
    ├── app/
    │   ├── layout.tsx
    │   ├── page.tsx
    │   ├── globals.css
    │   ├── favicon.ico
    │   │
    │   ├── _components/                 ← App-level shared components
    │   │   ├── album-view.tsx           ← AlbumCerita: main public + host album UI
    │   │   ├── lang-switcher.tsx        ← Shared: language toggle
    │   │   ├── photo-lightbox.tsx       ← AlbumCerita: lightbox
    │   │   └── splash-screen.tsx        ← AlbumCerita: opening splash
    │   │
    │   ├── admin/                       ← Shared Admin (Superadmin) Panel
    │   │   ├── login/
    │   │   │   ├── actions.ts
    │   │   │   └── page.tsx
    │   │   ├── setup/page.tsx
    │   │   ├── (preview)/
    │   │   │   ├── layout.tsx
    │   │   │   └── events/[eventId]/services/wedding-invitation/preview/page.tsx
    │   │   └── (protected)/
    │   │       ├── layout.tsx
    │   │       ├── page.tsx             ← Admin dashboard
    │   │       ├── _components/
    │   │       │   ├── admin-sidebar.tsx
    │   │       │   └── shared-event-wizard.tsx
    │   │       ├── clients/             ← Cerita Raya: CRM
    │   │       │   ├── actions.ts
    │   │       │   ├── page.tsx
    │   │       │   ├── new/page.tsx
    │   │       │   └── [clientId]/
    │   │       │       ├── page.tsx
    │   │       │       ├── client-form.tsx
    │   │       │       └── events/new/page.tsx
    │   │       ├── events/              ← Shared event management
    │   │       │   ├── [eventId]/
    │   │       │   │   ├── actions.ts
    │   │       │   │   ├── page.tsx
    │   │       │   │   ├── not-found.tsx
    │   │       │   │   └── services/
    │   │       │   │       └── [serviceSlug]/
    │   │       │   │           ├── page.tsx       ← Service workspace router
    │   │       │   │           └── _components/   ← Service-specific components
    │   │       └── services/            ← Services admin section
    │   │
    │   ├── album/[slug]/page.tsx        ← AlbumCerita: public album (primary)
    │   ├── albumcerita/                 ← AlbumCerita: stub routes (placeholder)
    │   │   ├── [slug]/page.tsx
    │   │   └── event/page.tsx
    │   │
    │   ├── event/[eventId]/             ← AlbumCerita: guest camera/upload
    │   │   ├── actions.ts
    │   │   ├── event-page-client.tsx
    │   │   ├── gallery.tsx
    │   │   ├── page.tsx
    │   │   ├── upload-form.tsx
    │   │   └── film-roll/               ← AlbumCerita: film development UI
    │   │
    │   ├── guest/[slug]/                ← AlbumCerita: guest auth + camera view
    │   │   ├── actions.ts
    │   │   ├── guest-auth.tsx
    │   │   ├── guest-welcome.tsx
    │   │   └── page.tsx
    │   │
    │   ├── host/[slug]/                 ← AlbumCerita: host moderation panel
    │   │   ├── actions.ts
    │   │   ├── host-auth.tsx
    │   │   ├── host-welcome.tsx
    │   │   └── page.tsx
    │   │
    │   ├── invitation/[slug]/page.tsx   ← Cerita Raya: public invitation renderer
    │   │
    │   ├── join/                        ← AlbumCerita: event join (legacy entry)
    │   │   ├── actions.ts
    │   │   └── page.tsx
    │   │
    │   └── api/
    │       ├── download/[slug]/         ← AlbumCerita: bulk photo download
    │       └── media/download/          ← Shared: media proxy endpoint
    │
    ├── features/
    │   └── wedding-invitation/          ← Cerita Raya: feature module
    │       ├── actions.ts               ← All WI server actions (1,294 lines)
    │       ├── components/
    │       │   ├── image-upload.tsx
    │       │   └── section-manager-list.tsx
    │       ├── section-editors/         ← 10 section editors + registry
    │       │   ├── cover-editor.tsx
    │       │   ├── couple-editor.tsx
    │       │   ├── event-details-editor.tsx
    │       │   ├── gallery-editor.tsx
    │       │   ├── gift-editor.tsx
    │       │   ├── location-editor.tsx
    │       │   ├── love-story-editor.tsx
    │       │   ├── opening-gate-editor.tsx
    │       │   ├── closing-editor.tsx
    │       │   ├── wishes-editor.tsx
    │       │   ├── registry.ts
    │       │   ├── section-editor-sheet.tsx
    │       │   └── types.ts
    │       ├── templates/
    │       │   ├── arunika/             ← Arunika template (single implemented template)
    │       │   ├── registry.ts
    │       │   └── types.ts             ← Full section data type contracts
    │       └── utils/
    │           └── media.ts             ← Client-safe media URL resolution
    │
    ├── lib/                             ← Shared platform library
    │   ├── encryption.ts                ← AES-256-GCM PIN encryption
    │   ├── event-generators.ts          ← Event ID/slug generation
    │   ├── media.ts                     ← Cloudeka S3 abstraction (server-only)
    │   ├── pin.ts                       ← PIN hashing/verification
    │   ├── pin-flash.ts                 ← One-time PIN display cookie
    │   ├── film/                        ← AlbumCerita: film processing
    │   │   ├── FilmImage.tsx
    │   │   ├── FilmRenderer.ts          ← Client-side canvas film pipeline
    │   │   ├── processors/              ← 4 effect processors
    │   │   ├── recipes.ts               ← Server-side recipe queries
    │   │   └── types.ts
    │   ├── i18n/                        ← Shared: i18n (EN/ID)
    │   │   ├── context.tsx
    │   │   ├── server.ts
    │   │   └── use-t.ts
    │   └── supabase/                    ← Supabase client factory
    │       ├── client.ts                ← Browser client
    │       ├── middleware.ts            ← Session refresh middleware
    │       ├── server.ts               ← Server Component client
    │       └── service.ts              ← Service role client (bypasses RLS)
    │
    ├── locales/
    │   ├── en.ts
    │   └── id.ts
    │
    └── types/
        └── index.ts                     ← Stub only (unused)
```

> [!NOTE]
> There are also scratch/test files at the project root: `check_schema.js`, `query_db.ts`, `scratch_audit.js`, `test-*.ts`, `trial.js`, `dedup_import.ps1`. These are development utilities and are not part of any deployable build.

---

## 4. Product Boundary Map

### 4A. AlbumCerita — Disposable Camera / Digital Photo Album

**Status: FULLY IMPLEMENTED**

| Layer | Files / Routes |
|-------|---------------|
| Public routes | `/album/[slug]` — public album view (primary) |
| Public routes | `/event/[eventId]` — guest capture page |
| Public routes | `/guest/[slug]` — guest auth + camera |
| Public routes | `/host/[slug]` — host moderation |
| Public routes | `/join` — event join (legacy entry point) |
| Stub routes | `/albumcerita/[slug]`, `/albumcerita/event` — placeholders, NOT active |
| Guest actions | `src/app/guest/[slug]/actions.ts` — PIN auth, photo delete |
| Host actions | `src/app/host/[slug]/actions.ts` — host auth, photo visibility, publish/unpublish |
| Guest upload | `src/app/event/[eventId]/actions.ts` — photo upload, developRoll |
| API routes | `src/app/api/download/[slug]/` — ZIP archive download |
| UI components | `src/app/_components/album-view.tsx` — central album UI (857 lines) |
| UI components | `src/app/_components/photo-lightbox.tsx`, `splash-screen.tsx` |
| Film processing | `src/lib/film/FilmRenderer.ts` — client-side canvas pipeline |
| Film processing | `src/lib/film/processors/` — 4 effect processors (BaseAdjustment, Grain, Halation, Vignette) |
| Film processing | `src/lib/film/FilmImage.tsx` — React wrapper for film-rendered photos |
| Film recipes (server) | `src/lib/film/recipes.ts` — DB queries for `film_recipes` table |
| Film types | `src/lib/film/types.ts` — `FilmRecipe`, `FilmRecipeSettings` |
| Admin workspace | `src/app/admin/(protected)/events/[eventId]/services/[serviceSlug]/` → `disposable-camera` branch |
| Admin workspace | `DisposableCameraConfigWizard`, `DcTabs`, `DcAccessTab` components |

**Implemented AlbumCerita capabilities:**
- Guest PIN authentication via cookie session
- Host PIN authentication via `client_sessions` table
- Photo upload to Cloudeka S3 (`{eventUUID}/{filename}`)
- Film roll development gate (single-use, atomic)
- Film Recipe application (client-side, canvas-based)
- Photo visibility toggle (host moderation)
- Bulk hide/unhide
- Auto-publish scheduling
- Album publish/unpublish
- Public album viewing
- Photo lightbox
- ZIP download
- Language switcher (EN/ID)

**Frames and filters — planned, NOT yet implemented:**
- The `src/lib/film/processors/` directory implements brightness, contrast, saturation, warmth, grain, vignette, and halation — these are **film recipe effects**, not camera frames or creative filters.
- There is no `frames/` directory, no overlay system, no frame selector UI, and no database table for frames.
- **Camera frames and photo filters as a separate guest-selectable feature do not exist in the current codebase.**

---

### 4B. Cerita Raya — Digital Wedding Invitation

**Status: ACTIVELY IMPLEMENTED (Phase 2J)**

| Layer | Files / Routes |
|-------|---------------|
| Public route | `/invitation/[slug]` — public invitation renderer |
| Admin workspace | `/admin/events/[eventId]/services/wedding-invitation` |
| Admin workspace | `/admin/(preview)/events/[eventId]/services/wedding-invitation/preview` |
| Feature module | `src/features/wedding-invitation/` |
| Template registry | `src/features/wedding-invitation/templates/registry.ts` |
| Template (Arunika) | `src/features/wedding-invitation/templates/arunika/` |
| Section editors | `src/features/wedding-invitation/section-editors/` (10 editors) |
| Server actions | `src/features/wedding-invitation/actions.ts` (1,294 lines) |
| Media utility | `src/features/wedding-invitation/utils/media.ts` (client-safe URL resolver) |

**Implemented WI capabilities:**
- Opening Gate section (non-removable, always first)
- Cover section
- Couple section (bride/groom names, photos, family info)
- Event Details / Save the Date (countdown, date, time)
- Gallery (up to 20 images)
- Location / Event Schedule (multi-event: Akad, Reception, etc.)
- Our Story / Love Story (timeline with images)
- Wishes & RSVP (guest submission, honeypot)
- Wedding Gift (bank accounts)
- Closing section
- Section show/hide toggle
- Drag-and-drop reorder (DnD Kit)
- Image upload per section (Cloudeka S3: `wedding-invitations/{eventUUID}/{sectionKey}/...`)
- Image deletion with prefix validation (cross-event injection prevention)
- Publish / Unpublish invitation
- Preview mode (read-only admin preview)
- Arunika template (the single implemented template)
- Template registry (extensible)

**Save the Date — implemented as `event_details` section:**
- The `EventDetailsSectionData` type and `EventDetailsSectionEditor` implement a countdown/Save the Date feature.
- The renderer shows a fixed "SAVE THE DATE" heading with a configurable date/time.

**Not yet implemented (per registry and type definitions):**
- `live_stream`, `countdown`, `rsvp`, `video`, `music`, `custom_section` — defined in `SectionKey` type but have no registered editor or server-side validator.
- Multiple templates — only `arunika` exists in the template registry.
- Wishes moderation (is_visible admin toggle) — table has the column, but no admin UI was found for it.

---

### 4C. Shared Platform

| Layer | Files |
|-------|-------|
| Supabase clients | `src/lib/supabase/client.ts`, `server.ts`, `middleware.ts`, `service.ts` |
| Media abstraction | `src/lib/media.ts` — Cloudeka S3 (server-only) |
| PIN utilities | `src/lib/pin.ts`, `src/lib/pin-flash.ts` |
| Encryption | `src/lib/encryption.ts` |
| Event generators | `src/lib/event-generators.ts` |
| i18n | `src/lib/i18n/`, `src/locales/en.ts`, `src/locales/id.ts` |
| Middleware | `src/middleware.ts` — admin route guard |
| Media proxy | `src/app/api/media/download/` |
| Admin panel | `src/app/admin/` — shared admin for both products |

**Files that currently mix product responsibilities:**
- `src/app/admin/(protected)/events/[eventId]/services/[serviceSlug]/page.tsx` — dispatches between `disposable-camera` and `wedding-invitation` branches in the same file. This is the main mixing point.
- `src/app/_components/album-view.tsx` — imports from `src/app/event/[eventId]/upload-form` (AlbumCerita-specific), making it product-specific despite being in `_components`.
- `src/lib/film/recipes.ts` — AlbumCerita-specific logic living in the shared `lib/`.

---

## 5. Dependency Analysis

### Import Graph (Server Actions and Key Modules)

```
AlbumCerita guest/host routes
  → @/lib/supabase/service (createServiceClient)
  → @/lib/media (uploadMedia)
  → @/lib/pin (verifyPin)
  → @/lib/pin-flash (decodePinFlash)
  → @/lib/encryption (decryptText)

Cerita Raya /features/wedding-invitation/actions.ts
  → @/lib/supabase/service (createServiceClient)
  → @/lib/media (uploadMedia, deleteMedia)
  → ./templates/registry (getWeddingInvitationTemplate)
  → next/cache (revalidatePath)

Cerita Raya /invitation/[slug]/page.tsx
  → @/lib/supabase/service
  → @/features/wedding-invitation/templates/registry

Admin /events/[eventId]/services/[serviceSlug]/page.tsx
  → @/lib/supabase/service
  → @/lib/media (getMediaUrl)
  → @/lib/film/recipes (getActiveFilmRecipesForConfiguration)       ← AlbumCerita
  → @/lib/encryption (decryptText)
  → @/lib/pin-flash
  → @/features/wedding-invitation/templates/registry                 ← Cerita Raya
  → DisposableCameraConfigWizard (AlbumCerita)
  → WiWorkspace (Cerita Raya)

AlbumCerita /album/[slug]/page.tsx
  → @/lib/supabase/service
  → @/lib/media (getMediaUrl, getMediaUrls)
  → @/lib/film/types (FilmRecipe)
  → @/app/_components/album-view

src/app/_components/album-view.tsx
  → @/app/event/[eventId]/upload-form                                ← AlbumCerita-specific
  → @/lib/i18n/use-t
  → @/lib/film/types
```

### Key Findings

**No cross-product imports between AlbumCerita and Wedding Invitation feature code:**
- AlbumCerita code does not import from `src/features/wedding-invitation/`.
- Wedding Invitation code does not import from AlbumCerita-specific modules.
- The only mixing point is the admin service page that handles both by slug dispatch.

**AlbumCerita-specific code currently in shared `src/lib/`:**
- `src/lib/film/` — entirely AlbumCerita. Should move to an `albumcerita` package.
- `src/lib/pin.ts` — currently shared (used by both guest auth and host auth in AlbumCerita). The PIN mechanism is conceptually shared but only used by AlbumCerita today.
- `src/lib/pin-flash.ts` — used only by admin (applies to both, but admin-only).
- `src/lib/encryption.ts` — used by host PIN storage (AlbumCerita admin path).

**Genuine shared code (would become `packages/`):**
- `src/lib/supabase/` — 4 files, used everywhere.
- `src/lib/media.ts` — single storage abstraction, used by both.
- `src/lib/pin.ts` — PIN hashing/verification.
- `src/lib/i18n/` — language support.
- `src/lib/event-generators.ts` — slug/ID generation utilities.

**Circular dependencies:** None detected.

**Server-only modules (cannot be imported by client components):**
- `src/lib/media.ts` — AWS SDK, must stay server-only.
- `src/lib/supabase/service.ts` — service role key, must stay server-only.
- `src/lib/supabase/server.ts` — Next.js `cookies()`, must stay server-only.
- `src/lib/supabase/middleware.ts` — Next.js middleware context.
- `src/lib/pin.ts` — Node.js `crypto`, server-only.
- `src/lib/encryption.ts` — Node.js `crypto`, server-only.
- All `actions.ts` files — `'use server'` directive.

**Client-only modules:**
- `src/lib/film/FilmRenderer.ts` — `document`, `canvas`, browser APIs.
- `src/lib/film/FilmImage.tsx` — React component wrapping FilmRenderer.
- `src/app/_components/album-view.tsx` — `'use client'`.

**Next.js-specific modules that cannot move directly into generic packages:**
- Any file using `next/headers`, `next/cache`, `next/navigation` — these are Next.js RSC primitives. They can live in a package but require the consumer app to have Next.js installed.
- `src/middleware.ts` — must live at the app level.
- All `page.tsx`, `layout.tsx`, `actions.ts` files — Next.js App Router conventions.

---

## 6. Database Architecture Assessment

### Current Tables

**AlbumCerita-originated tables (original schema):**

| Table | Purpose | Notes |
|-------|---------|-------|
| `events` | Central event entity | Shared FK anchor for both products |
| `film_recipes` | Film effect presets | AlbumCerita-specific |
| `photos` | Guest photo uploads | AlbumCerita-specific |
| `contributors` | Guest participants | AlbumCerita-specific |
| `admin_users` | Supabase Auth admins | Shared platform |
| `client_sessions` | Host session tokens | AlbumCerita-specific (host moderation) |
| `pin_attempts` | Brute-force logging | AlbumCerita-specific |

**Phase 1 tables (Cerita Raya CRM layer):**

| Table | Purpose | Notes |
|-------|---------|-------|
| `clients` | Customer/couple records | Cerita Raya CRM |
| `services` | Service catalog | Shared — seeds `disposable-camera` and `wedding-invitation` |
| `event_services` | Event ↔ service junction | Shared architecture |

**Phase 2J tables (Wedding Invitation):**

| Table | Purpose | Notes |
|-------|---------|-------|
| `wedding_invitation_templates` | Template catalog | Cerita Raya-specific |
| `wedding_invitations` | 1:1 with events | Cerita Raya-specific |
| `wedding_invitation_sections` | Section content JSONB | Cerita Raya-specific |
| `wedding_wishes` | Guest wishes | Cerita Raya-specific |

### Critical Observation: `events` Table Duality

The `events` table is the shared root entity. However, its schema still carries **AlbumCerita-specific columns** that are not relevant to Wedding Invitation events:

```sql
-- AlbumCerita-specific columns on events:
film_recipe_id    uuid NOT NULL REFERENCES film_recipes(id)
photos_per_guest  integer NOT NULL
max_contributors  integer NOT NULL
retention_months  integer NOT NULL
expires_at        timestamptz NOT NULL
pin_hash          text NOT NULL        ← legacy guest PIN (pre-Phase 1)
guest_pin         text                 ← plain guest PIN (AlbumCerita)
guest_pin_hash    text                 ← hashed guest PIN (AlbumCerita)
host_pin_hash     text                 ← hashed host PIN (AlbumCerita)
host_pin_encrypted text               ← encrypted host PIN (AlbumCerita)
is_published      boolean              ← AlbumCerita publish state
state             event_state          ← duplicates is_published
auto_publish_at   timestamptz          ← AlbumCerita scheduled publish
host_name         text                 ← AlbumCerita host
theme             text                 ← AlbumCerita UI theme
cover_image_url   text                 ← Used by both products (image key)
```

Wedding Invitation events use the same `events` table but only need: `id`, `slug`, `event_id`, `name`, `event_type`, `created_at`, `updated_at`, `cover_image_url`, and `client_id`. The AlbumCerita-specific columns (`film_recipe_id`, `photos_per_guest`, etc.) are irrelevant to WI events but are `NOT NULL` constraints, which means every event must supply them even if unused.

> [!WARNING]
> `film_recipe_id` has a `NOT NULL` constraint and a foreign key to `film_recipes`. Every event — including Wedding Invitation events — currently requires a film recipe. This is an AlbumCerita constraint leaking into a shared table.

### RLS Assessment

RLS is enabled on all tables. The access pattern is:
- **Admin operations:** Use `createServiceClient()` (service role key) everywhere — bypasses RLS completely.
- **Public operations:** Use `createServiceClient()` as well — not `anon` client.
- **Browser client:** `createClient()` exists but appears unused in production paths; the anon key is present.

**Implication for multi-app deployment:** Since both products use `createServiceClient()` for all database access, RLS policies do not enforce product-level separation today. Two independent Vercel apps using the same `SUPABASE_SERVICE_ROLE_KEY` will have equal unrestricted database access. This is currently safe because the admin-panel is the only consumer of service role access, and business logic enforces product boundaries.

### Can Two Apps Share One Database?

**Yes, safely, with the current architecture.** Reasons:
1. Product tables are already separated (`wedding_invitation_*` vs `photos`, `contributors`, etc.).
2. `services` + `event_services` already enforces product routing at the data model level.
3. All server-side code uses the service role with explicit table scoping.
4. No cross-product data contamination risk exists in the current schema.

**Risk to monitor:** The shared `events` table has AlbumCerita-specific `NOT NULL` constraints. A future "Wedding Invitation only" event creation flow must supply dummy values for these columns, which is architecturally unclean. This should be resolved before migration.

### Storage Access Assessment

Both products use the same Cloudeka S3 bucket with path prefixes to separate data:
- AlbumCerita: `{eventUUID}/{filename}` (photos), `covers/{eventId}-{timestamp}.{ext}` (covers)
- Wedding Invitation: `wedding-invitations/{eventUUID}/{sectionKey}/{timestamp}-{random}.{ext}`

There is a legacy `albumcerita_photos/` prefix from when Supabase Storage was used. The `resolveMediaKey()` function in `src/lib/media.ts` handles this fallback transparently.

**Server-side access pattern:** All storage access flows through `src/lib/media.ts` on the server. No S3 credentials are exposed to the browser.

**Two-app deployment:** Both apps can safely share the same S3 bucket and credentials. Path prefixes provide logical separation. No conflict risk.

---

## 7. Shared Package Recommendations

Based on actual import analysis, these are the genuinely shared modules that would become packages in a monorepo:

### High-confidence shared packages

| Package | Current location | Used by |
|---------|-----------------|---------|
| `@ceritaraya/database` | `src/lib/supabase/` | All apps |
| `@ceritaraya/storage` | `src/lib/media.ts` | Both products + admin |
| `@ceritaraya/auth` | `src/lib/pin.ts`, `src/lib/encryption.ts` | Both products |
| `@ceritaraya/shared-utils` | `src/lib/event-generators.ts`, `src/lib/pin-flash.ts` | Admin + both |
| `@ceritaraya/i18n` | `src/lib/i18n/`, `src/locales/` | Both products |

### Product-specific packages (should NOT be shared)

| Module | Product | Reason |
|--------|---------|--------|
| `src/lib/film/` | AlbumCerita only | Canvas rendering, film recipes |
| `src/features/wedding-invitation/` | Cerita Raya only | Template system, section editors |
| `src/app/_components/album-view.tsx` | AlbumCerita only | Imports `upload-form.tsx` |

### Packages that should NOT be extracted yet

| Module | Reason |
|--------|--------|
| Supabase clients with Next.js cookies | `server.ts` uses `next/headers` — tied to Next.js |
| `revalidatePath` calls in actions | Next.js-specific, cannot be in a generic package |
| Any UI components | No shared design system exists yet; premature abstraction |

> [!TIP]
> Do not extract UI components into a shared package until there is an actual reuse need. Currently all UI is product-specific.

---

## 8. Independent Deployment Strategy

### Current deployment: One app → One Vercel project

A monorepo migration would change this to:

```
ceritaraya/ (repo root)
  ↓
  apps/
    digital-invitation/   → Vercel Project A
    albumcerita/          → Vercel Project B  
    admin/                → Vercel Project C
```

### Vercel + Monorepo Setup

Vercel natively supports monorepos. For each Vercel project:
- Set **Root Directory** to the app subdirectory (e.g., `apps/digital-invitation`)
- Vercel auto-detects Next.js and builds only that app
- Each project has its own environment variables

### Deployment triggers in Vercel monorepo

By default, Vercel rebuilds all projects on every push. Configure **Ignored Build Step** using the Vercel Git integration or the `vercel.json` `ignoreCommand` to scope deployments:

```json
// apps/albumcerita/vercel.json
{
  "ignoreCommand": "git diff HEAD^ HEAD --quiet -- . ../../packages/"
}
```

This triggers a build only if the app itself or shared packages changed.

### Environment variables per app

Each Vercel project would share most variables but could differ:

| Variable | digital-invitation | albumcerita | admin |
|----------|--------------------|-------------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✓ | ✓ | ✓ |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✓ | ✓ | ✓ |
| `SUPABASE_SERVICE_ROLE_KEY` | ✓ | ✓ | ✓ |
| `CLOUDEKA_*` | ✓ | ✓ | ✓ |
| `PIN_ENCRYPTION_KEY` | — | ✓ | ✓ |

> [!NOTE]
> `PIN_ENCRYPTION_KEY` is currently only used by AlbumCerita (host PIN encryption). The Wedding Invitation app does not need it at present.

### Database migration management

With one Supabase project, migrations remain in one place: `supabase/migrations/`. The admin or a designated person runs `supabase db push` before deploying apps that depend on new schema. This is the simplest strategy for a single developer.

### Rollback strategy

Vercel has instant rollback per project (redeploy a previous deployment). Database rollbacks require manual SQL reversal — Supabase does not support automatic migration rollback. Keep rollback SQL scripts alongside each migration file.

---

## 9. Domain and Routing Strategy

### Proposed domain arrangement (example only — not finalized)

| Subdomain | App | Purpose |
|-----------|-----|---------|
| `ceritaraya.com` | digital-invitation | Public invitation pages |
| `albumcerita.ceritaraya.com` | albumcerita | Guest capture, public album |
| `admin.ceritaraya.com` | admin | Superadmin panel |

### Event-specific URL mapping

Using the example event "Andi & Anggi" with shared `event.slug = "andi-anggi"`:

```
Digital Invitation:  ceritaraya.com/invitation/andi-anggi
AlbumCerita guest:   albumcerita.ceritaraya.com/guest/andi-anggi
AlbumCerita album:   albumcerita.ceritaraya.com/album/andi-anggi
AlbumCerita host:    albumcerita.ceritaraya.com/host/andi-anggi
Admin:               admin.ceritaraya.com/events/{eventId}
```

This works because both apps share the same `events.slug` column in the same database. No data duplication is needed.

### Cross-product CTA (Invitation → AlbumCerita)

The Wedding Invitation can link to the corresponding AlbumCerita event using `event.slug`:

```tsx
// Inside the invitation renderer (future implementation)
const albumUrl = `https://albumcerita.ceritaraya.com/guest/${event.slug}`;
```

Both apps reference the same `events` row via `slug`. No duplicate event creation is needed. This is the key architectural advantage of the shared `events` table.

### How the cross-product link would work in practice

1. Admin creates one event (gets a slug).
2. Admin activates both services (`disposable-camera` + `wedding-invitation`) via `event_services`.

> [!WARNING]
> Currently, the admin code at `/services/[serviceSlug]/page.tsx` **rejects events with more than one service** (`allEventServices.length > 1` returns an error page). The "Multiple Services" architecture is explicitly deferred. Cross-product CTA requires this constraint to be lifted first — but that is a separate phase from monorepo migration.

---

## 10. Monorepo vs Multirepo Comparison

| Factor | Monorepo | Multirepo |
|--------|----------|-----------|
| **Shared code** | Single source of truth; `packages/` imported directly | Requires publishing packages or copy-paste |
| **Independent deployment** | Supported (Vercel per-app projects) | Natural — each repo is a standalone project |
| **Maintenance** | One repo to manage; one PR can fix shared bugs | Context-switching between repos |
| **Git workflow** | Atomic cross-product changes in one PR | Cross-repo changes require coordinating PRs |
| **Build performance** | Turborepo caches and runs only affected apps | Each repo builds independently |
| **Risk of changes** | Shared package changes affect multiple apps; caught by CI | Isolated — changes in one repo don't risk the other |
| **Dependency management** | pnpm workspaces deduplicate node_modules | Each repo maintains its own node_modules |
| **Complexity for one developer** | Moderate setup cost; simpler day-to-day once running | Simpler to start; more friction when sharing code |
| **Migration cost** | Medium — requires restructure, pnpm migration, Turborepo config | Low — no restructure needed |

### Recommendation

**A monorepo is recommended — but only after the following preconditions are met:**

1. The `events` table's AlbumCerita `NOT NULL` constraints are relaxed (or events table is split into a base table + product-specific extension tables).
2. The "one event, one service" constraint in the admin is explicitly resolved (or maintained intentionally).
3. pnpm workspaces and Turborepo are introduced incrementally before moving any files.

**Why monorepo?** The shared infrastructure (`events` table, Cloudeka S3, Supabase, media abstraction) is deeply coupled. Any refactor to `src/lib/media.ts` or the Supabase client must be safe for both products simultaneously. A monorepo makes this visible and atomic. Multirepo would require extracting and publishing packages, adding significant operational overhead for a single developer.

**Why not monorepo right now?** The current codebase is a working production system with no broken boundaries. The migration has zero user-facing benefit and carries restructuring risk. The right time is when actively building the second independent deployment — not before.

---

## 11. Proposed Target Folder Structure

```
ceritaraya/                             ← monorepo root
│
├── package.json                        ← workspace root (private: true)
├── pnpm-workspace.yaml
├── turbo.json
│
├── apps/
│   ├── digital-invitation/             ← Next.js app: Cerita Raya
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── invitation/[slug]/  ← public invitation pages
│   │   │   │   ├── admin/              ← WI-specific admin workspace
│   │   │   │   └── api/
│   │   │   └── features/
│   │   │       └── wedding-invitation/ ← moved from current src/features/
│   │   └── ...
│   │
│   ├── albumcerita/                    ← Next.js app: AlbumCerita
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── album/[slug]/
│   │   │   │   ├── guest/[slug]/
│   │   │   │   ├── host/[slug]/
│   │   │   │   ├── event/[eventId]/
│   │   │   │   ├── join/
│   │   │   │   └── api/
│   │   │   └── lib/
│   │   │       └── film/               ← moved from src/lib/film/
│   │   └── ...
│   │
│   └── admin/                          ← Next.js app: Superadmin
│       ├── package.json
│       ├── next.config.ts
│       └── src/
│           └── app/
│               └── admin/              ← current src/app/admin/
│
├── packages/
│   ├── database/                       ← Supabase client factory
│   │   ├── package.json
│   │   └── src/
│   │       ├── client.ts
│   │       ├── server.ts
│   │       ├── middleware.ts
│   │       └── service.ts
│   │
│   ├── storage/                        ← Cloudeka S3 abstraction
│   │   ├── package.json
│   │   └── src/
│   │       └── media.ts
│   │
│   ├── authentication/                 ← PIN utilities + encryption
│   │   ├── package.json
│   │   └── src/
│   │       ├── pin.ts
│   │       ├── pin-flash.ts
│   │       └── encryption.ts
│   │
│   ├── event-core/                     ← Shared event types + generators
│   │   ├── package.json
│   │   └── src/
│   │       └── event-generators.ts
│   │
│   └── shared-utils/                   ← i18n, locales
│       ├── package.json
│       └── src/
│           ├── i18n/
│           └── locales/
│
└── supabase/
    └── migrations/                     ← stays as-is (single DB)
```

> [!NOTE]
> `shared-ui` is omitted from the above structure. There is currently no shared UI between the two products — AlbumCerita's design and Wedding Invitation's design are intentionally distinct. Creating a shared UI package prematurely would be over-engineering.

---

## 12. Phased Migration Roadmap

> [!IMPORTANT]
> Each phase is a prerequisite for the next. Do not skip phases or combine phases with the Multiple Services implementation.

---

### Phase M0 — Database Prerequisite (Before any code migration)

**Objective:** Eliminate AlbumCerita-specific `NOT NULL` constraints from the shared `events` table so that Wedding Invitation events can exist without dummy AlbumCerita data.

**Scope:** Database schema only.

**Affected files:** New migration file (e.g., `20261201000000_relax_event_constraints.sql`)

**What to change:**
- Make `film_recipe_id` nullable (or give it a nullable default) for WI-only events.
- Make `photos_per_guest`, `max_contributors`, `retention_months`, `expires_at` nullable or provide defaults for WI-only events.
- Existing AlbumCerita events are unaffected — they already have values.

**Risk level:** LOW — additive schema change, existing rows unaffected.

**Rollback:** Revert constraint to `NOT NULL` via a down migration.

**Testing:** Confirm existing AlbumCerita events still function. Confirm WI events can be created without AlbumCerita fields.

---

### Phase M1 — Package Manager Migration

**Objective:** Switch from npm to pnpm at the existing single-app level before introducing workspaces.

**Scope:** `package.json`, lock file, Vercel build settings.

**Affected files:**
- Delete `package-lock.json`
- Regenerate with `pnpm install`
- Update Vercel project: set `ENABLE_PNPM=1` or configure build command

**Risk level:** LOW — same packages, different lock file.

**Rollback:** Restore `package-lock.json`, revert Vercel build command.

**Testing:** `pnpm dev` and `pnpm build` must succeed. Run smoke test on all public routes.

---

### Phase M2 — Monorepo Scaffolding (No file moves)

**Objective:** Create the monorepo root structure around the existing app. Move the existing app into `apps/main/` as a temporary location, without breaking anything.

**Scope:**
- Create root `package.json` (workspaces)
- Create `pnpm-workspace.yaml`
- Create `turbo.json` with minimal pipeline
- Move existing `ceritaraya-albumcerita/` → `ceritaraya/apps/main/`
- Verify that `pnpm install` and `turbo build` work

**Risk level:** MEDIUM — path changes, Vercel root directory must be updated.

**Rollback:** Move `apps/main/` back to root, delete workspace config.

**Testing:** Full build must succeed. All routes must work. Vercel deployment must succeed.

---

### Phase M3 — Extract Shared Packages

**Objective:** Extract genuine shared code into `packages/` without touching any app code yet. Import from the package in the existing `apps/main/` app.

**Order of extraction:**
1. `packages/database` ← `src/lib/supabase/`
2. `packages/storage` ← `src/lib/media.ts`
3. `packages/authentication` ← `src/lib/pin.ts`, `src/lib/pin-flash.ts`, `src/lib/encryption.ts`
4. `packages/event-core` ← `src/lib/event-generators.ts`
5. `packages/shared-utils` ← `src/lib/i18n/`, `src/locales/`

**For each extraction:**
1. Create the package with its own `package.json` and `tsconfig.json`.
2. Update imports in `apps/main/` to `@ceritaraya/database` etc.
3. Verify build and all routes work after each extraction.

**Affected files:** All files in `src/lib/` that are being extracted; all files that import them.

**Risk level:** MEDIUM — import path changes throughout the app. Use TypeScript to catch all usages.

**Rollback:** Revert imports back to `@/lib/*` relative paths.

**Testing:** Full build and smoke test of all public routes after each package extraction.

---

### Phase M4 — Split into Product Apps

**Objective:** Create `apps/digital-invitation/` and `apps/albumcerita/` as separate Next.js projects. Move product-specific code into each.

**Sub-phase M4A — AlbumCerita split:**
1. Create `apps/albumcerita/` with its own `package.json`, `next.config.ts`, `tsconfig.json`.
2. Move: `src/app/album/`, `src/app/event/`, `src/app/guest/`, `src/app/host/`, `src/app/join/`, `src/app/api/download/`
3. Move: `src/app/_components/album-view.tsx`, `photo-lightbox.tsx`, `splash-screen.tsx`
4. Move: `src/lib/film/` → into `apps/albumcerita/src/lib/film/`
5. Update all imports to use `@ceritaraya/*` packages.

**Sub-phase M4B — Cerita Raya / Digital Invitation split:**
1. Create `apps/digital-invitation/` with its own `package.json`, `next.config.ts`, `tsconfig.json`.
2. Move: `src/app/invitation/`, `src/features/wedding-invitation/`
3. Update all imports.

**Sub-phase M4C — Admin split:**
1. Create `apps/admin/` with its own `package.json`.
2. Move: `src/app/admin/`, `src/middleware.ts`
3. The admin app imports from both product feature packages where needed (e.g., `@ceritaraya/wedding-invitation` for preview rendering).

**Risk level:** HIGH — multiple independent deployments, potential for broken imports, middleware changes.

**Rollback:** Keep `apps/main/` running in parallel until each new app is verified in production.

**Testing:**
- AlbumCerita: guest auth, photo upload, host moderation, public album, film rendering.
- Digital Invitation: invitation preview, section editing, wishes submission, publish/unpublish.
- Admin: login, event creation, service configuration for both products.

---

### Phase M5 — Multi-Project Vercel Deployment

**Objective:** Create three Vercel projects from the same monorepo.

**Scope:**
- `Vercel Project A`: Root directory = `apps/digital-invitation`
- `Vercel Project B`: Root directory = `apps/albumcerita`
- `Vercel Project C`: Root directory = `apps/admin`
- Configure ignored build steps per project.
- Set environment variables per project.
- Verify all three are building from the same Git repository.

**Risk level:** MEDIUM — domain configuration, environment variables.

**Rollback:** Keep old single-project deployment active until new deployments are verified.

---

## 13. Risks and Mitigations

| Risk | Severity | Mitigation |
|------|----------|------------|
| `events` table `NOT NULL` AlbumCerita constraints break WI-only event creation | HIGH | Phase M0 prerequisite — relax constraints before migration |
| pnpm workspace hoisting changes module resolution | MEDIUM | Test full build after Phase M1 before proceeding |
| Vercel Monorepo ignored-build config misconfigured → all three apps deploy on every commit | LOW | Configure and test `ignoreCommand` in `vercel.json` |
| Admin app imports from both product feature modules → becomes a dependency hub | MEDIUM | Accept this for now; the admin panel is legitimately cross-product |
| `src/middleware.ts` currently guards `/admin` only → splitting admin to its own app means middleware must be replicated | MEDIUM | Each app gets its own `middleware.ts`; product apps have no `/admin` to guard |
| `revalidatePath` in `features/wedding-invitation/actions.ts` hardcodes `/admin/*` paths | MEDIUM | These paths must be updated if admin moves to a different domain |
| Shared `events` table: AlbumCerita columns (`is_published`, `state`, `auto_publish_at`) have no equivalent in WI lifecycle | LOW | Do not remove columns; WI uses `wedding_invitations.status` for its own lifecycle |
| Legacy unnumbered migration files (`add_film_recipes.sql`, `update_film_recipes_sprint_3f.sql`) may be out of sequence | LOW | Audit migration order before applying to new environments |
| `src/app/_components/album-view.tsx` is 857 lines — it imports `upload-form.tsx` from a sibling route, creating tight coupling | MEDIUM | Move to `apps/albumcerita/src/components/` as part of Phase M4A |
| Client sessions (`client_sessions` table) used for host auth — shared with both apps via service role | LOW | No conflict; each app scopes its own session lookups by event slug |

---

## 14. Files and Modules That Should Not Be Moved

The following must remain in place or be handled with extra care:

| File | Reason |
|------|--------|
| `supabase/migrations/` | Single migration source for one Supabase project. Never split. |
| `src/lib/media.ts` | Contains legacy `albumcerita_photos/` prefix fallback that must remain intact until all legacy photos are migrated. |
| `src/lib/supabase/service.ts` | Service role key logic — must never be client-bundled. Keep in server-only package. |
| `src/middleware.ts` | Next.js middleware is app-specific. Each new app gets its own. Do not share via package. |
| `src/features/wedding-invitation/actions.ts` | Contains `revalidatePath('/admin/...')` — must be updated if admin URL changes. |
| `src/app/event/[eventId]/actions.ts` — `developRoll()` | The `roll_developed_at` NULL-check is an atomic gate. Any refactor must preserve the WHERE clause. |
| `.env.local` | Never moved, never committed. Each app gets its own `.env.local`. |

---

## 15. Go / No-Go Recommendation

### Current State Assessment

| Criterion | Status |
|-----------|--------|
| Product boundaries are clean (no cross-product imports) | ✅ |
| Shared infrastructure is well-abstracted (`src/lib/`) | ✅ |
| Database has clear product-specific table separation | ✅ |
| Services architecture (`event_services`) supports multi-product | ✅ |
| Package manager is npm (not pnpm) | ⚠️ Migration needed |
| `events` table has AlbumCerita NOT NULL constraints | ⚠️ Phase M0 required |
| Film recipe code is in shared `src/lib/` instead of AlbumCerita-specific | ⚠️ Minor cleanup |
| `album-view.tsx` imports from a sibling route — tight coupling | ⚠️ Minor cleanup |
| No Turborepo configuration exists | ⚠️ Setup needed |
| Admin service page mixes both product workspaces in one file | ✅ Acceptable pattern |
| All server actions are server-only (`'use server'`) | ✅ |
| All storage operations are server-side | ✅ |
| No circular dependencies | ✅ |

### Recommendation: **CONDITIONAL GO**

**Proceed with monorepo migration, subject to the following conditions:**

1. **Phase M0 must complete before Phase M4.** The `events` table constraint issue must be resolved at the database level before separating apps.

2. **Do not migrate while AlbumCerita or Cerita Raya has active production traffic that cannot tolerate downtime.** Each phase should be tested in a staging environment before production.

3. **Do not combine monorepo migration with Multiple Services implementation.** These are separate architectural changes with separate risk profiles.

4. **The migration is not urgent.** The current single-app structure is functioning correctly and is not a bottleneck. Prioritise product features over infrastructure until the second product is ready for independent deployment.

**Trigger condition for starting Phase M1:** When you need to deploy Digital Invitation and AlbumCerita to different domains with independent release cycles. Until that moment, the current unified app is simpler to maintain.

---

## Appendix: Environment Variables Reference

As found in `.env.example`:

```
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Cloudeka S3
CLOUDEKA_S3_ENDPOINT=
CLOUDEKA_S3_REGION=
CLOUDEKA_S3_BUCKET=
CLOUDEKA_ACCESS_KEY_ID=
CLOUDEKA_SECRET_ACCESS_KEY=
CLOUDEKA_PUBLIC_BASE_URL=       ← optional; enables public URLs instead of presigned

# PIN encryption (inferred from src/lib/encryption.ts)
PIN_ENCRYPTION_KEY=             ← 64-char hex (32 bytes), AES-256-GCM
```

> [!NOTE]
> `PIN_ENCRYPTION_KEY` is not in `.env.example` but is required by `src/lib/encryption.ts`. This should be added to `.env.example` before the monorepo migration to ensure it is documented for all future app environments.

---

*End of audit. No files have been modified. No code has been moved. This document describes the existing system and proposes a path forward — implementation requires explicit approval.*
