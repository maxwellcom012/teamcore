# Phase 4 — Role-based E2E Testing

**Method:** Playwright headless + admin session (المتوفرة عبر `LOVABLE_BROWSER_AUTH_STATUS=injected`) + code inspection لحراس المسارات والـ server functions للأدوار الأخرى (Coach / Staff / Player) لعدم توفر جلسات فعلية لها.

---

## 4.1 Admin — Full Route Scan

اختبار 26 مسار حقيقي بجلسة أدمن مباشرة على `http://localhost:8080`. النتيجة:

| النتيجة | العدد | ملاحظات |
|---|---|---|
| ✅ يعمل بلا أخطاء | 25 / 26 | كل الصفحات ترجع HTTP 200، بدون `pageerror`، بدون 4xx/5xx على `_serverFn` |
| ⚠️ Redirect متعمَّد | 1 | `/my-correctives` → `/dashboard` لأن الأدمن ليس لاعبًا (guard في `my-correctives.tsx:17-22` — سلوك صحيح) |
| ❌ عطل حقيقي | 0 | — |

**سلوك ثانوي (Not-a-bug):**
- `/injuries` يعيد التوجيه إلى `/dashboard` لأن موديول `injuries.is_active = false` في `module_settings`. الحارس يعمل كما هو متوقّع.
- المسارات القديمة `/srpe`, `/settings`, `/audit`, `/match-analysis` ليست موجودة كملفات routes. الأسماء الفعلية: `/training-load`, `/site-settings`, `/audit-logs`, `/matches`. (كانت أخطاء في اختباري الأول، ليست في التطبيق.)

## 4.2 Player — Route & Function Access (Code Inspection)

**حراس المسارات** (`src/routes/_authenticated/`):

| المسار | حارس | يمر Player؟ |
|---|---|---|
| `/wellness/*` | `wellness.tsx:18-26` — يقبل إذا `me.player` **أو** `wellness.view/manage` | ✅ نعم (كـ player) |
| `/my-correctives/*` | `my-correctives.tsx:14-22` — يشترط `me.player` **و** موديول corrective مفعّل | ✅ نعم |
| `/training-load/submit` | لا حارس مسار — الصفحة نفسها تعرض form إذا `player` موجود | ✅ نعم |

**Server Functions المستدعاة من الـ Player**:

| Function | فحص الصلاحية | يعمل للاعب؟ |
|---|---|---|
| `submitWellness` (`wellness.functions.ts:148`) | `requireSupabaseAuth` + `resolveMyPlayerId` — لا يشترط `wellness.submit` | ✅ يعمل — RLS + player_id resolution هي بوابة الأمان الفعلية |
| `submitSrpe` (`srpe.functions.ts:391`) | `requireSupabaseAuth` + بحث عن `players.profile_id = userId` | ✅ يعمل |
| `updateCorrectiveProgress` (`corrective.functions.ts` — لم يُستدع فحص `corrective.complete`) | RLS على `corrective_assignment_progress` + player_id ownership | ✅ يعمل |

**نتيجة:** رغم أن Phase 1 رصد أن الـ Player يفتقد صلاحيات `wellness.submit`, `corrective.view`, `corrective.complete` في جدول `role_permissions`، إلا أن هذا **لا يمنع** الوظيفة الفعلية لأن التصميم يعتمد على:
- عضوية الـ player عبر `players.profile_id = auth.uid()`
- RLS على الجداول (ownership-based)
- الصلاحيات المفقودة مستخدمة فقط في UI decorations (مثل `hasPermission("srpe.manage")` لإظهار زر تعديل)

هذا يعني الفجوة هي **data-hygiene** (المصفوفة غير دقيقة)، ليست **security-critical**. سنعالجها في Phase 6 لضمان اتساق UI logic.

## 4.3 Coach — Access Matrix (from DB)

Coach لديه 26 صلاحية تغطي: attendance, wellness (view/export فقط)، corrective (كامل)، match_analysis (بدون tag/settings)، players.manage، seasons.manage، notifications.manage.

**فجوات محتملة يحتاج التحقق منها لاحقًا بجلسة coach حقيقية:**
- `wellness.submit` مفقود من coach — منطقي (المدرب ليس لاعبًا)
- `match_analysis.tag` مفقود — هل هذا مقصود؟ يبدو أن المدرب لا يستطيع الوسم بينما analyst يستطيع. **قد يكون تصميميًا لكن يستحق تأكيد.**
- `injuries.manage/export` مفقودة رغم امتلاكه `injuries.view` — إذا فُعّل الموديول، سيرى المدرب البيانات بدون قدرة إدارة.

## 4.4 Staff — Nearly Empty Role

Staff لديه 5 صلاحيات فقط: `ai.view, attendance.export, attendance.manage, attendance.view, match_analysis.view`.

**التقييم:** هذا الدور غير مكتمل بشكل واضح. المستخدمون بدور Staff:
- لا يستطيعون رؤية wellness / srpe / players / corrective
- لا يستطيعون الوصول إلى معظم صفحات الـ dashboard

**قرار:** يحتاج مراجعة نطاق مع صاحب المشروع — هل Staff = "team manager" أم = "office admin"؟ سنطرحها في Phase 6.

## 4.5 Analyst — يبدو صحيحًا

Analyst لديه 16 صلاحية كلها `view/export/review/tag` — يتوافق مع دور تحليلي غير إداري. ✅

---

## Findings — Phase 4

| ID | Severity | Location | Issue | Fix |
|---|---|---|---|---|
| **F4-1** | Low | `role_permissions` (player role) | مصفوفة الصلاحيات لا تحتوي `wellness.submit`, `corrective.view`, `corrective.complete` رغم أن اللاعب يستخدمها فعليًا. UI checks تعتمد على `me.player` بدلًا منها، لكن التناقض يربك المطوّرين. | إضافة الصلاحيات إلى دور player في migration واحدة |
| **F4-2** | Medium | `role_permissions` (staff role) | Staff يمتلك 5 صلاحيات فقط ولا يستطيع رؤية wellness / players / corrective / srpe. غير قابل للاستخدام عمليًا. | طلب توضيح نطاق الدور من المالك ثم توسيعه |
| **F4-3** | Low | `role_permissions` (coach role) | Coach يفتقد `match_analysis.tag` — قد يكون مقصودًا (يبقى مهمة الـ analyst). يحتاج تأكيدًا. | تأكيد مع المالك |
| **F4-4** | Info | Multiple routes | 4 أسماء مسارات قديمة في الوثائق (`/srpe`, `/settings`, `/audit`, `/match-analysis`) لم تعد موجودة. | تحديث الوثائق الداخلية فقط |

## ✅ Green Lights

- كل مسارات الـ authenticated shell (26 مسار) تُحمَّل بلا أخطاء runtime للأدمن
- كل server functions محمية بـ `requireSupabaseAuth`
- الحراس متسقة: بعضها يفحص الصلاحية، والباقي يعتمد على RLS + ownership resolution (تصميم صحيح)
- لا 401/403/500 على `_serverFn` أثناء التنقّل الطبيعي

## Next — Phase 5

Runtime / Network audit: مراقبة sync queue, offline behaviour, push receipts, and heartbeat signals تحت أحمال حقيقية.
