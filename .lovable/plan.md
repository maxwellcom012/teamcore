# خطة: مراقبة التزام اللاعبين بالاستبيان اليومي (Wellness / sRPE)

الاعتماد على مصدرين موثوقين لإثبات الاتصال:
1. **App Heartbeat** — نبضة عند فتح التطبيق.
2. **Silent Web Push Receipt** — إشعار صامت يُرسَل خلال النافذة؛ وصوله دليل قوي أن الجهاز كان online.

النتائج **إرشادية فقط** — لا عقوبات آلية، لا تغيير availability.

---

## المعمارية

```text
┌──────────────────────────────────────────────────────────┐
│ نافذة الاستبيان (مثلاً 06:00 → 12:00)                    │
├──────────────────────────────────────────────────────────┤
│ 06:00 ─► push #1  ──► SW يستقبل ──► POST /push-received  │
│ 06:30 ─► push #2                                          │
│ 07:00 ─► push #3                                          │
│ ...    (كل 30 دقيقة حتى نهاية النافذة أو إجابة اللاعب)   │
│                                                           │
│ متوازيًا: كلما فتح اللاعب التطبيق ─► /wellness-heartbeat │
└──────────────────────────────────────────────────────────┘
       │
       ▼
تصنيف نهاية اليوم لكل لاعب:
  ✅ Green    : أجاب
  ⬜ Gray     : لم يجب، لا نبضات ولا push_receipt → offline محتمل
  🟡 Yellow   : لم يجب، heartbeat فقط (فتح التطبيق دقائق ثم أغلق)
  🔴 Red      : لم يجب، وصله push_receipt واحد على الأقل داخل النافذة
  ❔ Unknown  : لا subscription أصلاً (لم يفعّل الإشعارات / iOS بدون تثبيت)
```

---

## المكونات

### 1) جدول جديد واحد: `presence_signals`
- `id`, `profile_id`, `player_id`
- `signal_type`: `heartbeat` | `push_received`
- `occurred_at` (timestamptz)
- `push_id` (nullable — يربط الإشعار المُرسَل بالاستلام)
- `user_agent`, `platform` (اختياري للتشخيص)
- RLS: اللاعب يُدرج نبضاته فقط. المدرب/الإداري يقرأ لاعبيه.
- Cron: حذف السجلات الأقدم من 60 يوم.

### 2) جدول جديد: `wellness_push_dispatches`
- `id`, `player_id`, `scheduled_for`, `sent_at`, `window_date`
- `delivered_at` (يُملأ عند وصول `/push-received`)
- للربط بين ما أرسلناه وما وصل فعلاً.

### 3) إعدادات في `module_settings` (Wellness)
- `survey_window_start` (default 06:00)
- `survey_window_end` (default 12:00)
- `push_repeat_minutes` (default 30)
- `compliance_tracking_enabled` (toggle)

### 4) Client-side Heartbeat
Hook خفيف يعمل داخل `_authenticated` فقط:
- عند mount، عند `visibilitychange → visible`، وكل 5 دقائق.
- Throttle: نبضة واحدة كحد أقصى كل 60 ثانية.
- POST → `/api/public/wellness/heartbeat` مع bearer token.
- معطّل في preview/dev.

### 5) Service Worker — Silent Push Handler
- الـ SW الحالي (أو ملف مخصص لو ما فيه) يستقبل الإشعارات.
- عند وصول push بنوع `wellness-check`:
  - يستخرج `push_id` من payload.
  - يرسل `POST /api/public/wellness/push-received` بـ `{ push_id }` باستخدام `event.waitUntil(fetch(...))`.
  - **لا يعرض إشعار مرئي** (silent) — أو نعرض تذكير لطيف اختياريًا حسب رغبة الأدمن.
- استخدام مفاتيح `VAPID_*` الموجودة أصلاً.

### 6) Cron داخل Postgres (`pg_cron` + `pg_net`)
- يعمل كل 15 دقيقة بين `survey_window_start` و `survey_window_end`.
- لكل لاعب لديه `push_subscription` نشط ولم يجب بعد اليوم:
  - يستدعي `/api/public/wellness/dispatch-push` الذي يرسل web push موقّع بـ VAPID.
  - يسجّل الإرسال في `wellness_push_dispatches`.

### 7) Server Routes الجديدة (تحت `/api/public/wellness/`)
- `POST /heartbeat` — يتطلب bearer، يُدرج `heartbeat`.
- `POST /push-received` — يُدرج `push_received` ويحدّث `delivered_at`. يقبل الطلب حتى بدون bearer (SW قد لا يملك session جاهزة)، لكن يتحقق من `push_id` صالح وحديث (< 24 ساعة) وغير مُستخدم.
- `POST /dispatch-push` — يستدعيه cron فقط، محمي بـ `apikey` header (anon key كما في المشروع).

### 8) دالة SQL للتصنيف
`get_wellness_compliance(_player_id, _from, _to)`:
- تُرجع صف/يوم بحقول: `submitted`, `heartbeat_count`, `push_dispatched`, `push_delivered`, `classification`.
- تُستخدم في Player Intelligence و Squad Intelligence.

### 9) الواجهات
- **Player Intelligence** → بطاقة جديدة **"Wellness Compliance"**:
  - شبكة آخر 14 يوم بألوان (أخضر/رمادي/أصفر/أحمر/رمادي فاتح=Unknown).
  - Tooltip يوضح: "استلم N إشعار — فتح التطبيق M مرة — لم يُقدّم إجابة".
- **Squad Intelligence** → قسم **"Compliance Watchlist"**:
  - لاعبون لديهم ≥ 3 أيام حمراء في آخر 14 يوم.
- **Modal الخصوصية** عند أول دخول بعد التحديث:
  - "التطبيق يسجّل أوقات فتحك ووصول إشعارات التذكير اليومية لتأكيد التزامك. لا نتتبع موقعك ولا نشاطك خارج التطبيق."
  - زر قبول/رفض. الرفض = تعطيل الإشعارات لهذا اللاعب.
- **Module Settings → Wellness**: toggle "Compliance Tracking" + إعدادات النافذة.

---

## قيود يجب توضيحها للمدرب داخل الواجهة

- **iOS**: يعمل فقط لو ثبّت اللاعب PWA على الشاشة الرئيسية (iOS 16.4+) ووافق على الإشعارات. غير ذلك = Unknown.
- **Android**: يعمل بشكل موثوق مع أي متصفح حديث.
- **رفض الإشعارات**: نعرض علامة "لم يفعّل الإشعارات" بدل الأحمر، لتجنّب الظلم.
- **Push لا يضمن online لحظة الإرسال**: قد يصل متأخرًا عند عودة الاتصال. نعتبر `delivered_at` هو الوقت الفعلي للاتصال، وهو ما يهمنا.

---

## مراحل التنفيذ

1. **Migration**: الجدولان + دالة `get_wellness_compliance` + RLS + GRANTs + cron retention.
2. **Server routes**: `heartbeat`, `push-received`, `dispatch-push`.
3. **SW**: تحديث ملف الـ service worker لاستقبال silent push وإرسال receipt.
4. **Client heartbeat hook** + تسجيله في `_authenticated` layout.
5. **Privacy modal** + toggle في Module Settings + إعدادات النافذة.
6. **UI**: بطاقة Compliance في Player Intelligence + Watchlist في Squad Intelligence.
7. **pg_cron**: جدولة `dispatch-push` كل 15 دقيقة داخل النافذة.

---

## ما تم استبعاده ولماذا

- **تتبع IP/شبكة الجهاز**: مستحيل من الويب وانتهاك خصوصية.
- **Background Sync API**: غير موثوق على iOS، وقد يوقفه المتصفح لأيام.
- **Geolocation / أذونات حساسة**: خارج نطاق الرياضة تمامًا.
- **إشعار مرئي مزعج كل 30 دقيقة**: نستخدم silent push افتراضيًا؛ نترك خيار "تذكير مرئي واحد" للأدمن.

---

هل أبدأ التنفيذ بهذا التصميم؟ أو تريد تعديل النافذة الافتراضية (06:00–12:00) أو الفاصل الزمني للإشعارات (30 دقيقة) قبل البدء؟
