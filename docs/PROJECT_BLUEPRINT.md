# SHABANA FC — Complete Project Blueprint

> A single, self-contained rebuild specification for the SHABANA FC club management
> and football performance-analysis platform. Everything needed to recreate the
> project from zero with the same architecture, modules, data model, engines and
> visual identity.
>
> وثيقة مرجعية كاملة: تكفي لإعادة بناء المشروع من الصفر بنفس الهيكل والمميزات.

---

## Table of contents

1. [Overview and product vision](#1-overview-and-product-vision)
2. [Tech stack and conventions](#2-tech-stack-and-conventions)
3. [Repository layout](#3-repository-layout)
4. [Database model](#4-database-model)
5. [Permissions and modules system](#5-permissions-and-modules-system)
6. [Module-by-module feature spec](#6-module-by-module-feature-spec)
7. [Analysis engine architecture](#7-analysis-engine-architecture)
8. [Design system](#8-design-system)
9. [PWA, offline and sync](#9-pwa-offline-and-sync)
10. [Notifications and push](#10-notifications-and-push)
11. [Testing and quality](#11-testing-and-quality)
12. [Rebuild runbook](#12-rebuild-runbook)
13. [Appendices](#13-appendices)

---

## 1. Overview and product vision

SHABANA FC is a production football-club platform combining **squad management**,
**player wellbeing monitoring** and a **professional match-analysis suite**
(tagging, visualization, statistics, reports and exports). It runs as an installable
PWA that works offline on phones, tablets and desktop.

### Core value pillars

| Pillar | What it delivers |
| --- | --- |
| Squad operations | Players, seasons, availability, attendance, users and roles |
| Athlete monitoring | Wellness surveys, sRPE training load, ACWR/strain player state, injuries, corrective programs |
| Match analysis | Live event tagging, possession sequences, pitch maps, 150+ analytics metrics, tactical intelligence, statistics and radars |
| Reporting | Composable report documents, PDF / PPTX / XLSX exports |
| Automation | AI assistant alerts, scheduled push reminders, compliance tracking |
| Governance | Granular role→module permissions, audit logs, backup / restore / reset |

### User types

- **Admin** — full control, settings, roles, users, backup and reset.
- **Coach** — squad, matches, tagging, analysis, attendance, load.
- **Analyst** — match analysis, tagging, statistics, reports (read-heavy).
- **Club staff** — limited operational views.
- **Player** — personal-only surface: own wellness, own sRPE, own correctives,
  own stats, own notifications. Never sees squad-wide data.

### Brand

Dark "pitch at night" theme, pitch-green primary, brand-red accent, Space Grotesk
display + Inter body, and the club slogan **"TORE BOBE"** with a shimmer animation
on the splash screen and player dashboard.

---

## 2. Tech stack and conventions

### Runtime and framework

- **TanStack Start v1** (full-stack React 19, SSR + server functions), **Vite 7**.
- **TanStack Router** file-based routing (`src/routes`), generated `routeTree.gen.ts`
  (never hand-edited).
- **TanStack Query v5** for all client data, with
  `@tanstack/react-query-persist-client` + `query-sync-storage-persister` for offline cache.
- **Tailwind CSS v4** CSS-first: all tokens live in `src/styles.css` under
  `@theme inline`; there is no `tailwind.config.js`.
- **shadcn/ui + Radix primitives** in `src/components/ui`.
- **Supabase** (Postgres, RLS, Auth, Storage) as the backend.
- **Recharts** charts, **xlsx (SheetJS)** import/export, **web-push /
  @block65/webcrypto-web-push** for VAPID push, **idb** for IndexedDB, **zod** +
  **react-hook-form** for forms, **date-fns**, **lucide-react**, **sonner** toasts.
- **Vitest** for unit / integration / e2e / performance-regression suites.

### Server boundaries (hard rules)

| Need | Mechanism |
| --- | --- |
| App-internal RPC | `createServerFn` from `@tanstack/react-start`, in `src/lib/*.functions.ts` |
| Server-only helpers | `src/lib/*.server.ts` (never imported by components directly) |
| Webhooks / cron / external callers | file routes under `src/routes/api/public/*` |
| Authenticated server fn | `.middleware([requireSupabaseAuth])`, uses `context.supabase` (RLS as the user) |
| Privileged work | `supabaseAdmin` imported dynamically **inside** the handler, after verifying the caller |

`process.env.*` is read inside handlers only. Client config uses `import.meta.env.VITE_*`.
Protected server functions are never called from a public route loader; they live under
`_authenticated` or are called from components via `useServerFn` + `useQuery`.

### Naming conventions

```
src/lib/<domain>.functions.ts   server functions (RPC surface)
src/lib/<domain>.shared.ts      isomorphic pure logic / types
src/lib/<domain>.server.ts      server-only helpers
src/lib/<engine>/core/          engine kernel (registry, types, orchestrator)
src/lib/<engine>/<plural>/      registered units (metrics, rules, widgets, sections…)
src/components/<domain>/        UI for that domain
src/routes/_authenticated/…     every authenticated page
```

### Tree-shaking contract (critical)

Engines register themselves through **side-effect imports**. `package.json`
`sideEffects` must keep this list, or registries silently come up empty in a
production build:

```json
"sideEffects": ["*.css",
  "**/maps/maps/**", "**/analytics/metrics/**", "**/intelligence/rules/**",
  "**/coach-insights/rules/**", "**/profile/profiles/**", "**/report/sections/**",
  "**/report-template/templates/**", "**/dashboard/widgets/**",
  "**/export-manager/exporters/**", "**/pdf-export/templates/**",
  "**/pptx-export/templates/**", "**/player-statistics/calculators/**",
  "**/team-statistics/calculators/**"]
```

Registries also key their singleton on `Symbol.for(...)` so duplicate module
instances share one registry.

---

## 3. Repository layout

```text
public/
  sw.js                     service worker (cache version "club-shell-v10")
  manifest.webmanifest      PWA manifest (icons, maskable, shortcuts)
  offline.html              offline fallback document
  favicon / apple-touch / maskable icons (SHABANA FC crest)
src/
  routes/
    __root.tsx              html shell, head links, providers, Toaster
    index.tsx  auth.tsx  sign-up.tsx  forgot-password.tsx  reset-password.tsx
    _authenticated/route.tsx  auth gate (redirects to /auth)
    _authenticated/*.tsx      ~95 route files (see §6)
    api/public/hooks/*.ts     cron + webhook endpoints
  components/
    ui/                     shadcn primitives
    layout/                 app-shell, app-sidebar, pull-to-refresh, sync badge
    dashboard/              analysis dashboard shell, grid, widgets, page factory
    matches/                match forms, squad picker, tagging/, maps/
    report/                 report shell, pages, sections, TOC
    <domain>/               players, wellness, attendance, corrective, injuries,
                            notifications, radar, player-comparison, statistics…
  lib/
    <domain>.functions.ts   server functions per domain
    workspace/ dashboard/ analytics/ intelligence/ coach-insights/ profile/
    report/ report-template/ export-manager/ pdf-export/ pptx-export/
    player-statistics/ team-statistics/ matches/ player-state/ time-breakdown/
    offline/                idb db, attendance outbox, sync engine
    football-context/ pitch-orientation/ radar/ player-radar/ team-profile/
  hooks/                    use-permissions, use-auth, use-mobile,
                            use-club-branding, use-sync-status, use-presence-heartbeat
  integrations/supabase/    client, client.server, auth-middleware, auth-attacher, types
  tests/                    unit, integration, e2e, performance, performance-regression
supabase/migrations/        55 ordered SQL migrations
```

---

## 4. Database model

All tables live in `public`. Every table follows the same creation contract:

```sql
CREATE TABLE public.x (...);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.x TO authenticated;
GRANT ALL ON public.x TO service_role;
ALTER TABLE public.x ENABLE ROW LEVEL SECURITY;
CREATE POLICY ... USING (public.has_permission(auth.uid(), 'domain.view'));
```

### 4.1 Table inventory (43 tables)

**Identity, roles and settings**

| Table | Purpose |
| --- | --- |
| `profiles` | one row per auth user: display name, email, avatar path, status (`pending`/`active`/`disabled`), last login/activity |
| `roles` | role catalogue: `admin`, `coach`, `analyst`, `staff`, `player` |
| `permissions` | permission catalogue keyed by `domain.action` (48 keys) |
| `role_permissions` | join `role_id` ↔ `permission_id` (grant matrix) |
| `user_roles` | join user ↔ role (roles are NEVER stored on profiles) |
| `user_preferences` | theme variant, locale, notification opt-ins |
| `site_settings` | club branding, logo, name, colors, feature flags |
| `module_settings` | per-module on/off switch (`module_key`, `is_active`) |
| `auth_settings` | `require_admin_approval` and auth policy flags |
| `audit_logs` | actor, action, entity, before/after payload, timestamp |
| `seasons` | season name, start/end, `is_current` |

**Squad**

| Table | Purpose |
| --- | --- |
| `players` | player card: profile link, shirt number, position, foot, DOB, height/weight, photo, status, `deleted_at` |
| `player_availability` | availability windows and reasons per player |
| `injuries` | injury registry: type, body area, severity, dates, RTP status |

**Monitoring**

| Table | Purpose |
| --- | --- |
| `wellness_questions` | configurable survey questions, scale, weight, reverse flag |
| `wellness_submissions` | one per player per day: total score, computed flags |
| `wellness_answers` | per-question answers of a submission |
| `wellness_push_dispatches` | dedupe ledger for wellness reminder pushes |
| `srpe_submissions` | session RPE + duration → load, per player/session |
| `attendance_sessions` | training/match session: date, type, title, location |
| `attendance_records` | per player per session: status, minutes late, note |
| `presence_signals` | passive connectivity: heartbeats and silent push receipts |

**Corrective programs**

| Table | Purpose |
| --- | --- |
| `corrective_exercises` | fixed library (Mobility, Strength, Stability, Technique/GDS) with photos |
| `corrective_programs` | program definition (title, target area, level) |
| `corrective_program_exercises` | program ↔ exercise with sets/reps/order |
| `corrective_assignments` | program (or custom) assigned to a player with dates |
| `corrective_assignment_progress` | per-exercise completion state and timestamps |

**Match analysis**

| Table | Purpose |
| --- | --- |
| `matches` | fixture: opponent, competition, venue, date, formation, score, status (`draft`→`submitted`→`approved`), `deleted_at` for trash |
| `match_squads` | selected squad, starters, shirt numbers, positions |
| `match_participations` | minutes on/off, substitutions, captain |
| `match_events` | tagged events: type, period, clock, normalized x/y (and end x/y), player, receiver, outcome, qualifiers |
| `match_possessions` | possession sequences: index, team, start/end, phase |
| `match_player_stats` | materialized per-player match statistics |
| `match_time_breakdown_actions` | per-half action counts by minute bucket: total / good / bad |

**Notifications and sync**

| Table | Purpose |
| --- | --- |
| `notifications` | in-app inbox rows with `opened_at` |
| `notification_templates` | reusable title/body templates with variables |
| `notification_schedules` | cron-like scheduling of templates to audiences |
| `push_subscriptions` | VAPID endpoints per user/device |
| `announcements` | club-wide announcements |
| `sync_queue` | server-side record of offline mutations |
| `sync_conflicts` | conflicting offline writes awaiting resolution |

**AI assistant**

| Table | Purpose |
| --- | --- |
| `ai_alerts` | generated alerts: type, severity, subject player, payload, state (new/ack/snoozed/resolved) |
| `ai_assistant_settings` | detection thresholds and scan configuration |

### 4.2 Database functions (SECURITY DEFINER)

| Function | Role |
| --- | --- |
| `has_role(_user_id, _role)` | role check without RLS recursion |
| `has_permission(_user_id, _key)` | permission check used by nearly every policy |
| `is_module_active(_key)` | module gate inside policies |
| `is_player(_user_id)` | player-only branches |
| `get_current_season()` | active season id |
| `get_current_availability(...)` | availability resolution |
| `get_profile_status(_user_id)` | activation state for the auth gate |
| `get_public_branding()` | branding for the unauthenticated login screen |
| `get_wellness_compliance(...)` | compliance % combining presence signals |
| `player_has_open_injury(_player_id)` | availability/injury cross-check |
| `record_login`, `touch_activity` | presence bookkeeping |
| `presence_signals_cleanup`, `wellness_push_dispatches_cleanup` | retention jobs |
| `reset_club_data()` | wipes all operational data, preserves corrective library |

Hardening rule applied project-wide: `REVOKE EXECUTE ... FROM PUBLIC` (and from
`authenticated` where the function is internal) on every SECURITY DEFINER function;
each function sets `search_path = public` and guards permissions internally.

### 4.3 Triggers

- `updated_at` touch triggers on mutable tables.
- New corrective assignment → enqueue push notification.
- Audit trigger writing to `audit_logs` on sensitive tables.
- Profile bootstrap on `auth.users` insert (profile + default `player` role).

---

## 5. Permissions and modules system

### 5.1 Model

```text
role ──< role_permissions >── permission
user ──< user_roles >── role
module_settings.is_active  gates whole feature areas independently
```

Effective access for a UI element = **module active** AND **user holds the
permission key**. Access levels in the Roles UI are expressed as
**Off / View only / View & Manage**, mapping to the absence of keys, the `.view`
key, or `.view` + `.manage`/`.export`/etc.

### 5.2 Permission keys (48)

```
ai.view ai.manage
attendance.view attendance.manage attendance.export
audit.view
availability.view availability.manage
corrective.view corrective.manage corrective.complete corrective.export
injuries.view injuries.manage injuries.export
load.view load.manage
match_analysis.view match_analysis.manage match_analysis.tag match_analysis.review
match_analysis.lineup match_analysis.export match_analysis.delete match_analysis.settings
notifications.view notifications.manage
player_state.view player_state.manage
players.view players.manage
roles.manage
seasons.view seasons.manage
settings.manage
srpe.view srpe.manage srpe.submit srpe.export
stats.view stats.manage
users.view users.manage
wellness.view wellness.manage wellness.submit wellness.export
```

### 5.3 Default role grants

| Role | Keys | Notes |
| --- | --- | --- |
| `admin` | 47 | everything except player-only self actions |
| `coach` | 29 | squad, matches, tagging, attendance, load, wellness view |
| `analyst` | 20 | match analysis, statistics, reports, read-only squad |
| `staff` | 6 | operational read + attendance marking |
| `player` | 5 | `wellness.submit`, `srpe.submit`, `corrective.complete`, `notifications.view`, `stats.view` |

The Roles page hides the **Administration** module when editing the `player` role
(a player account can never be escalated to admin from the UI).

### 5.4 Enforcement layers

1. **Database** — RLS policies calling `has_permission` / `has_role` / `is_module_active`;
   player rows scoped with `profile_id = auth.uid()`.
2. **Server functions** — `src/lib/require-permission.ts` guard and
   `src/lib/module-guard.ts` before any read/write.
3. **Client** — `useSanctionedPermissions` (`src/hooks/use-permissions.ts`) exposes
   `can(key)`, `roleKeys`, `isModuleActive`; sidebar items and widgets declare
   `permission` and `module` and are filtered out when denied.
4. **Routing** — `_authenticated/route.tsx` gate plus per-route permission checks.

### 5.5 Modules (10)

`attendance`, `wellness`, `srpe`, `corrective`, `injuries`, `gps` (reserved),
`ai_assistant`, `player_state`, `match_analysis`, `time_breakdown`.

Toggling a module off hides its sidebar entries, blocks its routes and disables
its server functions.

---

## 6. Module-by-module feature spec

### 6.1 Auth and onboarding

Routes: `/` (redirect), `/auth`, `/sign-up`, `/forgot-password`, `/reset-password`.

- Email/password auth with persistent sessions; Google provider supported.
- **Admin approval flow**: when `auth_settings.require_admin_approval` is on, new
  profiles land as `pending`; admins activate from `/users`.
- Login screen pulls club branding through `get_public_branding()` (anon-safe).
- Splash screen with the animated "TORE BOBE" slogan.

### 6.2 Dashboard (`/dashboard`)

Role-aware home. Staff see squad KPIs (availability, squad size, attendance,
wellness compliance, AI alerts) each gated by its permission key. Players see a
personal dashboard where **unanswered wellness / sRPE surveys and pending
corrective work pulse** with an explicit call to action; every card is fully
clickable.

### 6.3 Players and squad

Routes: `/players`, `/players/new`, `/players/$id` (+ `/edit`, `/availability`,
`/intelligence`), `/players/compare`, `/team`, `/team/profile`, `/my-stats`,
`/availability-dashboard`, `/squad-intelligence`.

- Player CRUD with photo upload (client-side WebP compression in
  `src/lib/image-compress.ts`) and soft delete.
- Player profile tabs prioritise technical information (Career summary,
  Participation, Passing & creation, Attacking, Defending).
- **Comparison** view with TFA-style progression bars (Total / per 90) plus a
  Bars/Table toggle.
- **Radar** (`src/components/radar/`): position-aware templates, category-tinted
  wedges, gradients, vertex dots, HTML tooltips, and `defaultHiddenIds` to hide
  participation noise (still toggleable).
- `/my-stats` gives a player their own match data only (`stats.view`).

### 6.4 Attendance (module `attendance`)

Routes: `/attendance` (index, new, dashboard), `/attendance/$id` (view, edit, mark).

- Sessions + per-player records (present / absent / late / excused).
- **Fully offline-capable**: create, edit, delete queue to IndexedDB and sync when
  connectivity returns, with local-ID → server-ID alias rewriting.
- Professional multi-sheet **Excel export**: summary matrix plus explicit dates of
  each absence/late per player.

### 6.5 Wellness (module `wellness`)

Routes: `/wellness/today`, `/history`, `/dashboard`, `/questions`, `/settings`.

- Configurable questions with scale, weight and reverse scoring.
- Daily submission per player; players only ever see their own entries.
- **Wellness intelligence** (`src/lib/wellness-intelligence.shared.ts`): rolling
  baselines, z-score trends, drop detection and risk flags.
- Compliance tracking blends submissions with `presence_signals` (heartbeats and
  silent push receipts) to tell "offline" apart from "ignoring the survey".

### 6.6 Training load / sRPE (module `srpe`)

Routes: `/training-load` (index, submit, settings).

- session-RPE × duration → load; weekly acute/chronic aggregation.
- Players are routed to a personal view showing only their own submissions.

### 6.7 Player State (module `player_state`)

Route: `/player-state`. Engine: `src/lib/player-state/`.

Unifies readiness (wellness) and load (sRPE): ACWR, monotony, strain, weekly load,
readiness index — visualised as a risk matrix, an ACWR gauge and daily/weekly/monthly
trend charts.

### 6.8 Injuries (module `injuries`)

Routes: `/injuries` (index, new, dashboard), `/injuries/$id` (+ edit).
Registry with body area, severity, RTP readiness card and compliance-risk badge.
Fully hidden when the module is off.

### 6.9 Corrective programs (module `corrective`)

Routes: `/corrective-programs` (index, exercises, programs, programs/$id,
assignments, assignments/$id, dashboard) and the player side `/my-correctives`
(index, $id, history).

- Fixed exercise library of 34 Level-1 exercises across **Mobility (12),
  Strength, Stability (8), Technique/GDS (6)** with photos, defined in
  `src/lib/corrective.taxonomy.ts`.
- Assignments (library program or custom, where **program title is mandatory**),
  per-exercise progress with a slide-to-complete control.
- Coach report view of a past assignment is **static**: names and photos only,
  no interactive status buttons.
- New assignments trigger a push notification to the player.

### 6.10 Matches (module `match_analysis`)

Routes: `/matches`, `/matches/new`, `/matches/trash`, `/matches/$id` and its
children: `edit`, `squad`, `participation`, `tag`, `visualization`, `analysis`,
`time-breakdown`; plus `/matches/statistics` and `/matches/statistics/team`.

- Fixture CRUD (opponent, competition, venue, date, formation), lifecycle
  **draft → submitted → approved**, soft delete with a **Trash tab and restore**.
- Squad selection with formation, starters and substitutions; participation editor
  writes minutes played.
- **No card (yellow/red) tracking anywhere** — deliberately removed from the event
  schema, statistics and UI.

### 6.11 Tagging workspace

`src/components/matches/tagging/` — the analyst's live surface.

- Three-pane layout: event palette, pitch canvas, context panel.
- Match clock with keyboard shortcuts (`Space` play/pause, `Enter` save,
  `Ctrl+Z` undo, `F` filters, `B` bookmark).
- Pitch canvas with **normalized 150×100 coordinates**, formation overlay,
  tap-to-place events, receiver picker for passes.
- Event schema and possession engine in `src/lib/matches/`.
- **Period isolation**: a `periodLock` toggle restricts pitch and timeline to the
  selected half.
- Possession panel with simplified opponent handling and auto-switching guidance.
- Draft recovery dialog, filters and presets, layer manager, selection panel,
  bookmarks, event timeline.

### 6.12 Match visualization (maps engine)

`src/components/matches/maps/` — a plugin registry of pitch maps, independent of
tagging so the same shell can be reused in analysis, player, team, opposition and
season views. Registered maps:

`pass-map`, `shot-map` (with directional shot arrows), `set-pieces-map`,
`tackles-map`, `interceptions-map`, `clearances-map`, `defensive-actions-map`,
`goalkeeper-actions-map`, `ball-recoveries-map`, `ball-losses-map`.

Each map declares its `eventTypes`; `use-filtered-events` applies the shared
workspace filters. Aspect ratio is preserved (no pitch stretching).

### 6.13 Match analysis dashboards

`src/components/dashboard/` composes UI-independent dashboard data
(§7) into specialized pages: match analysis, match comparison, team analysis,
team comparison, opponent analysis, player analysis, season analysis, tournament
analysis, training analysis. Built from `dashboard-page-factory.ts` +
`dashboard-router.tsx` over a responsive `dashboard-grid`.

### 6.14 Match time breakdown (module `time_breakdown`)

Route: `/matches/$id/time-breakdown`.

- Per-half XLSX upload parsed client-side (SheetJS) into
  `match_time_breakdown_actions` — each action with **total / good / bad** counts
  and its minute, ordered exactly as in the sheet (halves may exceed 45/60 min).
- Visuals: `HalfTimeline` plus a modern **Activity Density Chart** (stacked
  Recharts area) with automatic **gap detection** for silent periods ≥ 2 minutes.

### 6.15 Statistics, comparison and radars

- `src/lib/player-statistics/` and `src/lib/team-statistics/`: calculator registries
  (participation, actions, scoring, advanced coordinate-based metrics such as
  touches in box, aerials won, possession won, defensive actions, dribbles
  attempted, chances created).
- Statistics center under `/matches/statistics` (player and team).
- Position-aware radar templates and the comparison progression bars.

### 6.16 Reports and exports

- `src/components/report/`: `ReportShell`, pages, sections, sidebar, TOC.
- `src/lib/report/sections/`: overview, summary, build-up, progression, attacking,
  defensive, transition, set-pieces.
- `src/lib/report-template/templates/`: assembled document templates.
- `src/lib/export-manager/`: registry + `ExportManager` orchestration.
- Exporters: **PDF** (`src/lib/pdf-export/`), **PPTX** (`src/lib/pptx-export/`),
  **XLSX** (`src/lib/xlsx-export.ts`), CSV (`src/lib/csv.ts`).

### 6.17 AI assistant (module `ai_assistant`)

Route: `/ai-assistant`, widget on the dashboard.
Detection logic in `src/lib/ai-assistant-scan.server.ts`, executed hourly by
`pg_cron` hitting `/api/public/hooks/ai-scan`. Detects sRPE spikes, attendance
absences and wellness drops; alerts can be acknowledged, snoozed or resolved and
thresholds are configurable.

### 6.18 Notifications and announcements

Routes: `/notifications` (inbox, templates, schedules, admin), `/announcements`.
See §10.

### 6.19 Administration

- `/users` — invite, activate/deactivate, assign roles.
- `/roles` — grouped module matrix with Off / View only / View & Manage.
- `/seasons` — create and activate seasons.
- `/module-settings` — module on/off.
- `/site-settings` — branding, plus the **Data Management** card:
  **Download backup** (`exportFullBackup`, 35+ tables → JSON),
  **Restore backup** (`restoreFullBackup`),
  **Reset club data** (calls `reset_club_data()`, requires re-entering the admin
  password via `verifyAdminPassword`, preserves the corrective library).
- `/audit-logs` — audit trail.
- `/mobile-app` — install guidance and registered devices.
- `/sync` — sync status and conflict resolution.
- `/preferences` — profile, theme variant, notification preferences.

---

## 7. Analysis engine architecture

Everything analytical is a **registry of small pure units** orchestrated by a
manifest-driven pipeline. Nothing in `src/lib/**` engines imports React.

```text
raw match_events + possessions + roster
        │
        ▼
football-context      normalization: pitch orientation, periods, zones, lanes
        │
        ▼
analytics/metrics     153 pure metric units (possession, build-up, progression,
        │             transition, pressing, territory, chance creation, defending)
        ▼
intelligence/rules    tactical style classification (possession, build-up,
        │             progression, attacking, defensive, transition style)
        ▼
coach-insights/rules  natural-language coaching insights per phase
        │
        ▼
profile/profiles      player and team profile assembly
        │
        ▼
workspace/core        session lifecycle: one workspace per session, caching,
        │             disposal, diagnostics (workspace/debug)
        ▼
dashboard/core        UI-independent dashboard data + widgets
        │             (overview, metrics, insights, profiles, timeline,
        │              visualization, report)
        ▼
report/sections → report-template/templates → export-manager/exporters
                                                  ├── pdf-export/templates
                                                  ├── pptx-export/templates
                                                  └── xlsx
```

Rules that keep this working:

- Each unit file self-registers on import; barrel `index.ts` files import all units
  for their side effects.
- Registries are singletons keyed by `Symbol.for("shabana.<registry>")`.
- `package.json` `sideEffects` protects every registry folder from tree-shaking.
- `src/lib/workspace/debug/` exposes diagnostics rendered by a developer-only
  debug panel (`src/components/debug/`).

---

## 8. Design system

All colors are **oklch** tokens in `src/styles.css`; components never hardcode
`text-white`, `bg-black` or hex values.

### Core tokens

`--background --foreground --card --popover --primary --secondary --muted --accent
--destructive --warning --success --pitch --border --input --ring
--chart-1..5 --sidebar* --brand-red`

Default palette: deep charcoal-blue background `oklch(0.17 0.02 250)`, pitch-green
primary `oklch(0.72 0.19 148)`, brand red `oklch(0.62 0.22 25)`.

### Gradients, shadows, utilities

`--gradient-pitch`, `--gradient-surface`, `--gradient-brand`, `--shadow-glow`,
`--shadow-card`, exposed as `@utility bg-gradient-pitch`, `bg-gradient-brand`,
`text-gradient-brand`, `shadow-glow`, `shadow-card`.

### Statistic-category palette

`--cat-attacking --cat-creation --cat-defensive --cat-goalkeeping
--cat-participation --cat-other` — used by radar wedges and comparison bars.

### Theme variants

`data-theme` on `<html>`: default (pitch), `midnight` (violet), `sunset` (orange),
`ocean` (cyan). Each overrides background/card/primary/sidebar/gradient tokens.

### Typography and motion

Space Grotesk (`--font-display`, headings) + Inter (`--font-sans`), loaded via a
`<link>` in `__root.tsx` (never `@import` a URL in CSS under Tailwind v4).
Animations: `animate-splash-in`, `animate-splash-pulse`, `animate-splash-dot`,
`animate-slogan-reveal`, `animate-slogan-shimmer`.

### Layout rules

- Multi-item header rows use `grid-cols-[minmax(0,1fr)_auto]` on mobile promoted to
  `flex` at `sm:`, with `min-w-0` on text containers and `shrink-0` on fixed widgets.
- App shell: `h-[100dvh]`, `overflow-hidden`, internal scroll regions with `min-h-0`.
- Global thin themed scrollbars (`scrollbar-width` + `::-webkit-scrollbar`) so
  long pages never look unscrollable.
- Safe-area helpers `.safe-top/.safe-bottom/.safe-x` for notch/cutout devices.

---

## 9. PWA, offline and sync

### Install experience

- `manifest.webmanifest` with SHABANA FC crest in all sizes plus maskable icons,
  180×180 apple-touch-icon, standalone display, theme color from the design tokens.
- Android install prompt shown as a bottom sheet; iOS shows Add-to-Home-Screen
  instructions.
- `viewport-fit=cover` + `apple-mobile-web-app-status-bar-style=black-translucent`,
  compensated by the safe-area paddings.

### Service worker (`public/sw.js`, cache `club-shell-v10`)

- Precaches the app shell and `offline.html`; cleans up old
  `teamcore-shell-*` / `club-shell-*` caches on activate.
- Network-first for navigations with an offline fallback; cache-first for static assets.
- Handles `push` (including silent receipts) and `notificationclick`.
- Version bump on every shell change is the update mechanism; clients reload via a
  toast when a new worker takes control.

### Offline data

- `src/lib/offline/db.ts` — IndexedDB (via `idb`) stores.
- `src/lib/offline/attendance-outbox.ts` — queued create/edit/delete plus a
  persistent **local-ID ↔ server-ID alias map** (fixes "Local session not found"
  right after creating a session offline).
- `src/lib/offline/sync-engine.ts` — replays the outbox on reconnect, records
  `sync_queue` rows and raises `sync_conflicts` for divergent writes.
- TanStack Query cache is persisted to storage so screens render while offline;
  `use-sync-status` drives the header `SyncStatusBadge`.
- `PullToRefresh` (Instagram-style) arms only on a single finger at the very top,
  sets `touch-action: pan-y`, so one-finger scrolling works on iPad/touch screens.
- Presence heartbeats (`use-presence-heartbeat`) post to
  `/api/public/hooks/presence-heartbeat`.

---

## 10. Notifications and push

- **VAPID web push** with `@block65/webcrypto-web-push` on the edge runtime;
  subscriptions stored in `push_subscriptions`; helpers in `src/lib/webpush.ts`
  and `src/lib/push-triggers.server.ts`.
- **In-app inbox** (`notifications`) with unread dot in the top bar.
- **Templates** and **schedules** managed from `/notifications/templates` and
  `/notifications/schedules`.
- **Cron endpoints** (called by `pg_cron` against the stable project URL):

| Endpoint | Window / trigger |
| --- | --- |
| `/api/public/hooks/wellness-reminders` | 06:00–12:00 local, until the survey is submitted |
| `/api/public/hooks/srpe-reminders` | session start + 1h to + 7h |
| `/api/public/hooks/corrective-reminders` | pending assignments |
| `/api/public/hooks/corrective-assigned` | on new assignment (DB trigger) |
| `/api/public/hooks/corrective-completed` | completion receipt |
| `/api/public/hooks/ai-scan` | hourly AI detection scan |
| `/api/public/hooks/push-received` | silent receipt → `presence_signals` |
| `/api/public/hooks/presence-heartbeat` | app heartbeat → `presence_signals` |

Every public hook verifies its caller (shared secret / signature) before doing work.
A "please sign back in" push (`sendReloginPush`) fires on sign-out so PWA users can
restore their session quickly.

---

## 11. Testing and quality

```
src/tests/
  unit/                    analytics, intelligence, coach-insights, profile,
                           report, report-template, football-context engines
  integration/             workspace pipeline & cache, dashboard, report,
                           export, debug, failure recovery
  e2e/                     navigation, dashboard, workspace, match analysis,
                           report, export, failure paths
  performance/             benchmarks (workspace, dashboard, report, analytics, memory)
  performance-regression/  thresholds in performance-thresholds.ts
  builders/ fixtures/ helpers/ mocks/ utils/   deterministic data factories
```

Commands: `bun run test`, `bun run lint`, `bun run format`, `bun run build`.
130+ tests must pass before release; registry reset helpers keep suites isolated.

---

## 12. Rebuild runbook

1. **Scaffold** a TanStack Start v1 + React 19 + Vite 7 project with Tailwind v4
   and shadcn/ui. Copy `src/styles.css` tokens first — everything else depends on them.
2. **Enable the backend** (Supabase). Do not hand-edit generated files under
   `src/integrations/supabase/`.
3. **Apply migrations in filename order** (55 files). Each new table needs
   `GRANT` + `ENABLE ROW LEVEL SECURITY` + policies in the same migration.
4. **Seed reference data**: roles, the 48 permissions, the default role→permission
   matrix, the 10 module rows, the current season, wellness questions and the
   34 corrective exercises.
5. **Create the admin account**, set `auth_settings.require_admin_approval`.
6. **Configure auth** (email + Google provider), storage buckets for avatars,
   player photos, club logo and exercise images, with per-bucket policies.
7. **Set secrets**: VAPID public/private keys, hook shared secret. Client reads
   `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`.
8. **Generate PWA assets**: crest icons (all sizes + maskable), apple-touch-icon,
   `manifest.webmanifest`, `offline.html`, `sw.js` with a fresh cache version.
9. **Build the shell**: `__root.tsx` (head links, providers, `<Toaster />`),
   `_authenticated/route.tsx` gate, `AppShell` + `AppSidebar` + `PullToRefresh`.
10. **Build modules in dependency order**: seasons → users/roles/permissions →
    players → attendance → wellness → sRPE → player state → injuries → corrective →
    matches → tagging → maps → analytics engines → dashboards → statistics/radars →
    reports/exports → AI assistant → notifications → backup/reset.
11. **Restore `package.json` `sideEffects`** exactly (§2) before the first production build.
12. **Verify**: `bun run test`, `bun run lint`, `bun run build`, then a manual pass
    on desktop Chrome/Firefox, iPad landscape/portrait and Android PWA install.
13. **Deploy**, then register the `pg_cron` jobs against the stable project URL for
    the hooks in §10.

---

## 13. Appendices

### A. Environment and secrets

| Name | Scope | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | client | backend URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | client | anon/publishable key |
| `VITE_SUPABASE_PROJECT_ID` | client | project reference |
| `SUPABASE_SERVICE_ROLE_KEY` | server | privileged admin client (never exposed) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | server | web push |
| `PUBLIC_HOOK_SECRET` | server | verifies cron/webhook callers |

### B. Runtime dependencies (purpose)

| Package | Purpose |
| --- | --- |
| `@tanstack/react-start`, `react-router`, `router-plugin` | framework + routing |
| `@tanstack/react-query` (+ persist-client, sync-storage-persister) | data layer + offline cache |
| `@supabase/supabase-js` | backend client |
| `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css`, `tailwind-merge`, `clsx`, `class-variance-authority` | styling |
| `@radix-ui/*`, `cmdk`, `vaul`, `sonner`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `embla-carousel-react`, `lucide-react` | UI primitives |
| `react-hook-form`, `@hookform/resolvers`, `zod`, `@tanstack/zod-adapter` | forms & validation |
| `recharts` | charts |
| `xlsx` | Excel import/export |
| `idb` | IndexedDB offline stores |
| `web-push`, `@block65/webcrypto-web-push` | VAPID push (node + edge) |
| `date-fns` | date math |

Dev: `vite`, `vitest`, `typescript`, `eslint` (+ prettier plugins), `nitro`,
`@vitejs/plugin-react`, `vite-tsconfig-paths`, `@lovable.dev/vite-tanstack-config`.

### C. Route map (authenticated)

```text
/dashboard
/players  /players/new  /players/$id{,/edit,/availability,/intelligence}  /players/compare
/team  /team/profile  /my-stats  /availability-dashboard  /squad-intelligence
/attendance{,/new,/dashboard}  /attendance/$id{,/edit,/mark}
/wellness/{today,history,dashboard,questions,settings}
/training-load{,/submit,/settings}
/player-state
/injuries{,/new,/dashboard}  /injuries/$id{,/edit}
/corrective-programs/{exercises,programs,programs/$id,assignments,assignments/$id,dashboard}
/my-correctives{,/$id,/history}
/matches{,/new,/trash}  /matches/$id{,/edit,/squad,/participation,/tag,/visualization,/analysis,/time-breakdown}
/matches/statistics{,/team}
/notifications{,/templates,/templates/new,/templates/$id,/schedules,/schedules/new,/schedules/$id,/admin}
/announcements{,/new,/$id}
/ai-assistant
/users  /roles  /seasons  /module-settings  /site-settings  /audit-logs
/mobile-app{,/devices}  /sync{,/conflicts,/conflicts/$id}  /preferences
```

### D. Non-negotiable invariants

1. Roles live in `user_roles`, never on `profiles`.
2. Every public table: `GRANT` + RLS + policies in the same migration.
3. No hardcoded colors in components — semantic tokens only.
4. `package.json` `sideEffects` must list every registry folder.
5. No card (yellow/red) tracking and no "discipline" metrics anywhere.
6. Player accounts see only their own data, at DB, server and UI layers.
7. Never edit `src/routeTree.gen.ts` or generated Supabase integration files.
8. Server-only code never leaks into the client graph (`*.server.ts` naming).
9. `reset_club_data()` preserves the corrective exercise library.
10. Service worker cache version must be bumped on every shell change.
