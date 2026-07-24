# Phase 1 — Inventory (Full-Stack Audit)

الهدف: خريطة شاملة لكل موديول → (Routes/UI ↔ Server Functions ↔ جداول DB ↔ Permissions ↔ Roles). هذه الوثيقة تُستخدم كمرجع للمراحل 2–6.

## 1) الموديولات المسجّلة في `module_settings`

| module_key | is_active | ملاحظة |
|---|---|---|
| `attendance` | ✅ | |
| `wellness` | ✅ | |
| `corrective` | ✅ | |
| `srpe` | ✅ | يشمل Training Load (بعد التوحيد) |
| `player_state` | ✅ | Risk/ACWR/Strain |
| `match_analysis` | ✅ | Phase 6 |
| `ai_assistant` | ✅ | |
| `injuries` | ⛔ متوقّف | لكن الصلاحيات والجداول باقية |
| `gps` | ⛔ متوقّف | لا واجهة/جداول فعلية بعد |

> الوحدات الإدارية (`admin`, `players`, `seasons`, `notifications`) ليست خاضعة لتوغل الموديول — دائماً متاحة حسب الصلاحية.

## 2) الخريطة لكل موديول

### Attendance ✅
- Routes: `attendance.{index,new,dashboard,$id,$id.mark,$id.edit}`
- Server fns: `attendance.functions.ts` (11)
- Tables: `attendance_sessions`, `attendance_records`
- Perms: `attendance.view / manage / export`

### Wellness ✅
- Routes: `wellness.{today,history,dashboard,questions,settings}`
- Server fns: `wellness.functions.ts` (15) + `wellness-intelligence.shared.ts`
- Tables: `wellness_submissions`, `wellness_answers`, `wellness_questions`, `wellness_push_dispatches`
- Perms: `wellness.view / manage / submit / export`

### sRPE / Training Load ✅
- Routes: `training-load.{index,submit,settings}`
- Server fns: `srpe.functions.ts` (7)
- Tables: `srpe_submissions`
- Perms: `srpe.view / manage / submit / export` + `load.manage` (srpe) + `load.view` (training_load) ⚠️ **الصلاحية `load.view` لا تزال ضمن موديول منفصل `training_load` بدل دمجها في `srpe`.**

### Corrective Programs ✅
- Routes: `corrective-programs.*` + `my-correctives.*`
- Server fns: `corrective.functions.ts` (30 — الأكبر)
- Tables: `corrective_exercises`, `corrective_programs`, `corrective_program_exercises`, `corrective_assignments`, `corrective_assignment_progress`
- Perms: `corrective.view / manage / complete / export`
- Storage bucket: `corrective-media`

### Injuries (⛔ متوقّف)
- Routes: `injuries.*` — محمية بـ `guardRoute({ module: 'injuries' })`
- Tables/Perms موجودة، لكن مخفية تماماً عن الواجهة.

### Player State ✅
- Route: `player-state`
- Server fns: منطق داخل `player-state/metrics.shared.ts`
- Tables: مشتقّة من (`srpe_submissions`, `wellness_submissions`, `player_availability`, `injuries`)
- Perms: `player_state.view / manage`

### Match Analysis ✅ (Phase 6)
- Routes: `matches.*`, `matches.$id.{squad,tag,visualization}`
- Server fns: `matches.functions.ts` (16), `analytics.functions.ts`, `intelligence.functions.ts`
- Tables: `matches`, `match_squads`, `match_events`, `match_possessions`, `match_player_stats`
- Perms: 8 (view/tag/lineup/review/manage/settings/export/delete)

### AI Assistant ✅
- Route: `ai-assistant`, hook: `/api/public/hooks/ai-scan`
- Server: `ai-assistant-scan.server.ts` + `ai-assistant.functions.ts`
- Tables: `ai_alerts`, `ai_alert_recipients`, `ai_assistant_settings`
- Perms: `ai.view / ai.manage`

### Notifications ✅
- Routes: `notifications.{index,admin,templates,schedules}`
- Server fns: `notifications.functions.ts` (15) + `push.functions.ts` + `push-subscriptions.functions.ts`
- Tables: `notifications`, `notification_templates`, `notification_schedules`, `push_subscriptions`
- Perms: `notifications.view / manage`

### Players / Availability / Seasons ✅
- Routes: `players.*`, `availability-dashboard`, `seasons`
- Tables: `players`, `profiles`, `player_availability`, `seasons`
- Perms: `players.view/manage`, `availability.view/manage`, `seasons.view/manage`

### Admin (Users / Roles / Audit / Settings) ✅
- Routes: `users`, `roles`, `audit-logs`, `site-settings`, `module-settings`, `preferences`
- Perms: `users.view/manage`, `roles.manage`, `audit.view`, `settings.manage`

### Sync (Offline) ✅
- Routes: `sync.{index,conflicts.index,conflicts.$id}`
- Tables: `sync_queue`, `sync_conflicts`
- محلي: IndexedDB (`src/lib/offline/db.ts`)

## 3) توزيع الصلاحيات على الأدوار (ملخّص)

| Role | admin | ai | attend | corr | inj | match | notif | p_state | players | seasons | srpe | t_load | wellness |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **admin** | 5 | 2 | 3 | 4 | 3 | 8 | 2 | 2 | 4 | 2 | 5 | 1 | 4 |
| **coach** | – | 1 | 3 | 4 | 1 | 3 | 2 | 1 | 4 | 1 | 4 | 1 | 2 |
| **analyst** | – | – | 2 | 2 | – | 4 | 1 | 1 | 2 | – | 2 | – | 2 |
| **staff** | – | 1 | 3 | – | – | 1 | – | – | – | – | – | – | – |
| **player** | – | – | – | – | – | – | – | – | – | – | 1 | 1 | – |

## 4) الملاحظات الأولية (لتحويلها لإصلاحات في Phase 6)

### 🔴 حرِج — أدوار بدون صلاحيات لأدواتها الأساسية
1. **Player بدون `wellness.submit`** — لكنه المستخدم الرئيسي لصفحة `wellness.today`. من المحتمل أن الصفحة تعتمد على قاعدة `is_player()` بدل الصلاحية، لكن هذا تناقض يجب توثيقه/إصلاحه.
2. **Player بدون `corrective.view` أو `corrective.complete`** — رغم وجود صفحات `my-correctives.*` مخصّصة له. يحتاج فحص فعلي: هل تعتمد على `is_player()` أم أنّ اللاعب يرى صفحة فارغة؟
3. **Staff دور شبه فارغ** (5 صلاحيات فقط). إمّا نُعيد تعريف نطاقه أو نضيف الصلاحيات التي يعمل بها فعلياً (announcements، view للجميع).

### 🟠 متوسّط — تنظيم
4. `training_load` موديول منفصل يحتوي صلاحية واحدة (`load.view`) فقط. باقي صلاحيات الحمل ضمن `srpe`. القرار السابق كان توحيدها — التوحيد لم يكتمل.
5. لا يوجد صلاحية `announcements.*` منفصلة — الصلاحية مبنية على أدوار داخل الكود مباشرة (سنتحقق في Phase 3).
6. لا يوجد صلاحية `sync.*` — أي مستخدم مسجّل يصل إلى `/sync`. مقبول إذا كان المحتوى شخصياً فقط.

### 🟡 معلومات
7. موديول `gps` معطّل ولا يوجد له جداول — إما نُنشئه أو نزيله من enum لاحقاً.
8. موديول `injuries` معطّل — يُخفى بالكامل عبر guardRoute ✓.

## 5) المخرَجات القابلة للتنفيذ

- ✅ خريطة موديول ↔ (route ↔ server fn ↔ table ↔ perm) جاهزة أعلاه.
- ⏭️ في **المرحلة 2 (Mock/Hardcoded hunt)** سنستخدم هذه الخريطة للتحقّق من ربط كل صفحة بـ server fn حقيقية.
- ⏭️ في **المرحلة 3 (DB Audit)** سنشغّل `supabase--linter` ونراجع RLS لكل جدول ظهر أعلاه.
- ⏭️ في **المرحلة 4 (Role E2E)** سنستخدم مصفوفة الصلاحيات لبناء سيناريوهات (خصوصاً Player و Staff بسبب الفجوات في القسم 4).

جاهز للانتقال إلى **المرحلة 2**؟
