# SHABANA FC — Full Project Blueprint Document

## Goal
Produce one complete, self-contained Markdown file that documents the entire project so it can be rebuilt from scratch with the same architecture, modules, features, data model and look & feel.

## Deliverable
`docs/PROJECT_BLUEPRINT.md` (single file, English with Arabic notes where useful), plus a downloadable copy as an artifact.

## Document outline

1. **Overview & product vision** — football club management + performance analysis platform (SHABANA FC), user types (Admin, Coach, Analyst, Medical, Player), branding (dark pitch-green theme, brand red, "TORE BOBE" slogan).
2. **Tech stack & conventions** — TanStack Start v1 + React 19, Vite 7, Tailwind v4 (CSS-first tokens in `src/styles.css`), shadcn/Radix UI, TanStack Query, Supabase (Postgres + RLS + Auth + Storage), server functions (`createServerFn`) and public API routes (`src/routes/api/public/*`), Recharts, SheetJS, pdf/pptx export libs, Vitest.
3. **Repository layout** — full annotated tree: `src/routes` (file-based routing rules), `src/lib` (per-domain `*.functions.ts`, `*.shared.ts`, `*.server.ts`), `src/components`, `src/hooks`, `src/integrations/supabase`, `src/tests`, `supabase/migrations`, `public/` (PWA assets, `sw.js`).
4. **Database model** — every table grouped by domain (identity & roles, seasons, players, attendance, wellness, sRPE/training load, injuries, corrective programs, matches, match analysis events, time breakdown, notifications/push, presence signals, module & site settings, audit logs, sync/offline), with key columns, relationships, RLS policy pattern, GRANT rules, and the list of RPC/SECURITY DEFINER functions and triggers.
5. **Permissions & modules system** — role → module → access level (Off / View only / View & Manage), permission keys, `use-permissions` hook, `require-permission` server guard, `module-guard`, admin-approval activation flow, player-account restrictions.
6. **Module-by-module feature spec** — for each module: purpose, routes, permissions, tables, server functions, UI components, business rules. Covers Dashboard, Players & profiles, Squad/Team, Attendance (+ offline sync), Wellness (+ intelligence), Training Load / sRPE, Player State (ACWR, strain, risk matrix), Injuries, Corrective Programs, Matches (CRUD, trash/restore, squad, participation), Tagging Workspace, Match Visualization (maps engine), Match Analysis dashboards, Match Time Breakdown (Excel import + activity density chart), Statistics engines (player/team), Comparison & Radars, Reports & Exports (PDF/PPTX/XLSX), AI Assistant alerts, Notifications & push, Backup / Restore / Reset, Site & module settings, Audit logs.
7. **Analysis engine architecture** — the registry/manifest pipeline: workspace engine, dashboard data engine, analytics metrics, intelligence rules, coach insights, profiles, report sections/templates, export manager; registry registration via side-effect imports and the `sideEffects` list in `package.json` that must be preserved to avoid tree-shaking.
8. **Design system** — token list (oklch), theme variants (default/midnight/sunset/ocean), fonts, gradients, shadows, category colors, radar/chart styling rules, and the "no hardcoded colors" rule.
9. **PWA, offline & sync** — manifest, icons/splash, service worker versioning strategy, precache + offline page, IndexedDB outbox pattern, local-ID aliasing, sync conflicts UI, pull-to-refresh, safe-area handling, presence heartbeats and silent push receipts.
10. **Notifications** — VAPID web push, subscriptions table, templates & schedules, cron windows (wellness 06:00–12:00, sRPE session+1h→+7h, corrective reminders), relogin push.
11. **Testing & quality** — unit / integration / e2e / performance-regression suites, thresholds file, lint & format setup, how to run.
12. **Rebuild runbook** — ordered steps: scaffold app → enable backend → apply migrations in order → seed roles/permissions/modules/season → create admin → configure auth & storage buckets → set secrets (VAPID etc.) → generate PWA assets → build UI shell → build modules in dependency order → verify with tests → deploy.
13. **Appendices** — env vars, secrets list, permission-key reference table, migration file list, npm dependency list with purpose.

## Technical notes
- Sources of truth read while writing: `supabase/migrations/*` (55 files), `src/integrations/supabase/types.ts`, `src/lib/**`, `src/routes/**`, `src/styles.css`, `public/sw.js`, `package.json`, existing `.lovable/audit-phase-*.md`.
- Documentation only — no application code, schema or behaviour changes.
- The file will be long (expected 1,500–2,500 lines); it stays a single file for portability, with a table of contents at the top.
