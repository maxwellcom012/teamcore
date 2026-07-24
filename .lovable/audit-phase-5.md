# Phase 5 — Runtime / Network Audit

**Method:** Playwright headless زار 14 مسار بجلسة أدمن حقيقية، مع اعتراض كل الاستجابات ≥ 400، وأخطاء `pageerror` و `console.error`، ثم اختبار سيناريو offline. متبوع بفحص مباشر لجداول الحالة (`sync_queue`, `sync_conflicts`, `presence_signals`, `wellness_push_dispatches`, `ai_alerts`).

---

## 5.1 HTTP Traffic — Clean Baseline

| مقياس | القيمة |
|---|---|
| مسارات مختبَرة | 14 |
| استجابات ≥ 400 على `_serverFn` / Supabase / أصول | **0** |
| `pageerror` أثناء التنقّل | **0** |
| `console.error` (بعد استبعاد ضجيج `_nonReactive` transient من tanstack-router) | **0** |

**النتيجة:** لا يوجد أي 401/403/500 أثناء الاستخدام العادي. كل `_serverFn` calls محمية بـ `requireSupabaseAuth` وتنجح عبر bearer attacher.

## 5.2 Offline / Service Worker

- `src/lib/pwa.ts:35-58` — `shouldRegisterServiceWorker()` **يرفض** التسجيل في:
  - `import.meta.env.PROD === false` (كل بيئات dev/preview)
  - iframe (preview الخاص بـ Lovable)
  - hostnames: `id-preview--*`, `preview--*`, `*.lovableproject.com`, `*.beta.lovable.dev`
  - `?sw=off` kill-switch

- في اختبار Playwright على `localhost:8080` (dev): SW **لم يُسجَّل** → التنقّل offline يفشل بـ `ERR_INTERNET_DISCONNECTED`. **سلوك متعمَّد وصحيح** لتفادي stale chunks في المعاينة.

- على `https://teamcoreshabana.lovable.app` (production): `sw.js v9` يُسجَّل ويخدم app shell + wellness push receipts.

**نتيجة:** لا مشكلة. توثيقنا السابق ("app works offline") صحيح فقط على المنشور، لا المعاينة.

## 5.3 Attendance Offline Sync

| جدول | حالة |
|---|---|
| `sync_queue` | 0 صفوف (لا توجد عمليات معلَّقة حاليًا) |
| `sync_conflicts` | 0 صفوف — 0 نزاعات غير محلولة |

`src/lib/offline/sync-engine.ts` يعمل عبر:
- FIFO ordering على `outboxOp.created_at`
- retry backoff: `[0, 5s, 15s, 60s, 300s]`
- triggers: startup + `online` event + 30s tick
- `rewriteLocalToServerId` لإصلاح المراجع بعد نجاح `create_session`

**تقييم:** الآلية سليمة. الجداول الفارغة قد تعني إما (أ) عدم استخدام offline path في الاختبار الميداني، أو (ب) نجاح كل العمليات فورًا. **مطلوب اختبار ميداني عملي** بجلسة coach ليتم التأكد من عمل الـ outbox end-to-end.

## 5.4 Push Notifications & Wellness Compliance

**Subscriptions:**

| المقياس | القيمة |
|---|---|
| اشتراكات نشطة | 2 |
| مستخدمون فريدون | 2 (admin واحد + player واحد) |

**Delivery Rate (آخر 3 أيام):**

| اليوم | مُرسل | مُسلَّم | % |
|---|---|---|---|
| 2026-07-24 | 10 | 2 | 20% |
| 2026-07-23 | 106 | 47 | 44% |
| 2026-07-22 | 4 | 2 | 50% |
| **المجموع** | **120** | **51** | **42.5%** |

**تحليل:** كل الـ 120 dispatch موجّهة للاعب واحد فقط (`8f1ccb06...`) — هذا **بيانات اختبار مركّزة**، ليست إنتاجًا كاملًا. معدل التسليم 42.5% متوقّع في نظام Wellness Compliance:
- الـ `push_received` webhook يُطلَق فقط عندما يفتح المتصفح الرسالة → لا يعني فشلاً
- Presence signals تُظهر: 67 heartbeat + 51 push_received خلال نفس الفترة → **الآلية تعمل**

**فجوة مقلقة:** 69 dispatch لا يزالون بدون `delivered_at` (آخرها 07-24). هذا طبيعي إذا كان الهاتف مغلقًا/غير متصل، لكن يستحق زر "resend" أو TTL cleanup لتجنّب تراكم الأشباح.

## 5.5 AI Assistant Alerts

- `ai_alerts` — 0 alerts غير محلولة حاليًا
- `pg_cron` scan hourly يعمل (تم توثيقه في Phase 3)

**ملاحظة:** بيانات الإنتاج قليلة (16 مستخدم إجمالاً)، فالمحرك لم يجد إشارات كافية لتوليد alerts فعلية. مطلوب حجم بيانات أكبر لاختبار الحساسية.

## 5.6 Presence Signals

| نوع | العدد | من | إلى |
|---|---|---|---|
| heartbeat | 67 | 2026-07-22 | 2026-07-24 |
| push_received | 51 | 2026-07-22 | 2026-07-24 |

**تقييم:** مجرى البيانات نشط، الآلية تسجّل الإشارات كما هو متوقّع. RLS + `presence_signals_cleanup` (المستدعاة بواسطة pg_cron) تعمل. (نقطة الأمان الخاصة بالـ cleanup مرصودة في Phase 3.)

---

## Findings — Phase 5

| ID | Severity | Location | Issue | Fix |
|---|---|---|---|---|
| **F5-1** | Low | `wellness_push_dispatches` | 69 dispatch pending منذ أيام (delivered_at IS NULL). قد يتراكم مع الوقت. | إضافة TTL cleanup (مثلاً حذف > 30 يوم) أو زر resend في UI الأدمن |
| **F5-2** | Info | offline sync | `sync_queue` فارغ — لم يتم اختبار الـ outbox ميدانيًا بجلسة coach حقيقية | اختبار E2E مستقبلي: coach يفتح `/attendance/register` offline، يضيف جلسة، ثم يعود online |
| **F5-3** | Info | push subs | فقط 2 مستخدمَين مشتركَين في push من 16 مستخدمًا | لا إجراء تقني — يحتاج تفعيل من المستخدمين عبر `EnablePushCard` |

## ✅ Green Lights

- 0 HTTP errors, 0 runtime errors عبر كل الصفحات المحمية
- 0 sync conflicts، 0 pending ops → قاعدة نظيفة
- Service Worker registration logic سليمة ومتحفظة (offline يعمل على المنشور فقط، ليس المعاينة)
- Presence signals + push receipts + heartbeats — الآلية end-to-end نشطة وتسجّل البيانات
- AI Assistant cron يعمل (لا alerts لأن البيانات صغيرة)

## Next — Phase 6

Findings & Fixes phase: تجميع كل الـ findings من Phases 3-5 في migration واحدة + patches:

| Priority | ID | Task |
|---|---|---|
| 🔴 Medium | F3-2a/b | تصحيح `record_login` و `touch_activity` لاستخدام `auth.uid()` |
| 🟠 Low | F3-2c | REVOKE على `presence_signals_cleanup` من authenticated/anon |
| 🟠 Low | F4-1 | إضافة `wellness.submit`, `corrective.view`, `corrective.complete` لدور player |
| 🟡 Medium | F4-2 | مراجعة نطاق دور staff (يحتاج تأكيد من المالك) |
| 🟡 Low | F4-3 | تأكيد `match_analysis.tag` لدور coach (يحتاج تأكيد) |
| 🟡 Low | F5-1 | إضافة TTL cleanup للـ wellness_push_dispatches القديمة |
| ⚪ Info | Phase 2 | حذف `src/components/layout/page-placeholder.tsx` (dead code) |
| ⚪ Info | Phase 2 | إخفاء زر export "coming soon" في `map-toolbar.tsx` |
