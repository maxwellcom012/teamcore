## المساعد الذكي لطاقم العمل — الخطة النهائية

تحويل Squad Intelligence إلى "عضو افتراضي في الطاقم الفني" يراقب اللاعبين يومياً ويرسل تنبيهات لـ Admin و Coach عند وجود حالة خطرة (حِمل sRPE مرتفع، غيابات/تأخيرات متكررة، هبوط في الـ wellness، تأخر في تنفيذ برامج التصحيح…).

### القرارات المعتمدة
- **Push notifications**: للحالات **الحرجة (critical) فقط** لتجنب إرهاق التنبيهات.
- **Coach scope**: يرى كل اللاعبين (النظام حالياً لا يربط coach بفريق فرعي — يمكن التوسع لاحقاً).
- **لغة النصوص التي يولّدها الذكاء الاصطناعي**: إنجليزية (اتساقاً مع باقي التطبيق).

---

### 1) موديول جديد قابل للتحكم
- إضافة قيمة `ai_assistant` إلى enum الخاص بالموديولات + صف افتراضي في `module_settings` (مفعّل).
- إدراجه في صفحة Modules ليمكن تفعيله/إيقافه.
- كل UI/API/Cron يخص هذه الميزة يفحص `isModuleActive('ai_assistant')` ويختفي بالكامل عند الإيقاف.

### 2) صلاحيات ضمن Roles
صلاحيات جديدة تحت module `ai_assistant`:
- `ai.view` — عرض التنبيهات وواجهة المساعد
- `ai.manage` — تعديل الحدود، snooze/dismiss، تشغيل الفحص يدوياً
- `ai.export` — تصدير سجل التنبيهات

الافتراضي:
- **Admin**: كامل (مقفول)
- **Coach**: `view` (المستقبِل الرئيسي للتنبيهات)
- **Staff / Analyst / Player**: لا شيء

كل هذا يظهر مباشرة في صفحة Roles الجديدة (Off / View only / View & Manage + إضافات) دون تعديل إضافي عليها.

### 3) جداول قاعدة البيانات
- **`ai_alerts`**: severity (info/warning/critical), category (load_spike, monotony, absence_pattern, wellness_drop, corrective_lag), player_id, title, summary (نص يولّده الذكاء الاصطناعي)، evidence (jsonb بالمقاييس)، status (open/acknowledged/snoozed/resolved)، acknowledged_by، snoozed_until.
- **`ai_alert_recipients`**: صف لكل مستلم (read/unread, notified_at) للتحكم بحالة القراءة لكل مستخدم.
- **`ai_assistant_settings`**: حدود قابلة للتعديل من `ai.manage`:
  - نسبة قفزة sRPE (افتراضي > 1.5× متوسط 7 أيام)
  - Monotony (weekly load / sd)
  - نمط الغياب (3 غيابات أو 2 تأخير خلال 14 يوم)
  - هبوط wellness (>15 نقطة عن متوسط 7 أيام أو <50 مطلق)
  - تأخر برنامج التصحيح (< 40% إتمام في اليوم 5)
  - فئات مفعلة، حدّ severity للـ push (افتراضي: critical فقط)

RLS + GRANTs بالنمط المعتاد.

### 4) محرك الكشف (منطق + صياغة ذكية)
1. **مسح منطقي (SQL / server function)**: يحسب المقاييس من الجداول الموجودة (`srpe_submissions`, `attendance_records`, `wellness_submissions`, `corrective_assignments`). هذه الطبقة هي التي تقرر متى يوجد تنبيه — رخيصة ومفهومة.
2. **طبقة الصياغة (Lovable AI, `google/gemini-3.6-flash`)**: تحوّل الأرقام إلى رسالة قصيرة بأسلوب طاقم فني:
   > "Ahmed's sRPE jumped 62% above his 7-day average yesterday while wellness dropped to 48. Consider a lighter session or recovery check."
   الذكاء الاصطناعي لا يقرر التنبيه، فقط يصيغه ويقترح الإجراء.
3. **Dedup**: نفس (player, category) مفتوح خلال 24 ساعة → يُحدَّث بدل التكرار.

### 5) التوصيل
- **لوحة Dashboard**: قسم "AI Assistant" لـ Admin/Coach يعرض التنبيهات المفتوحة مصنفة حسب الخطورة، مع أزرار Acknowledge / Snooze / Resolve ورابط لصفحة اللاعب.
- **جرس التنبيهات**: التنبيهات تدخل نظام الإشعارات القائم فيظهر الشارة على البِل.
- **Web Push (VAPID)**: يُرسل **فقط** للتنبيهات ذات severity = `critical` (مع احترام تفضيلات المستخدم).
- **Squad Intelligence**: قسم "Assistant Insights" أعلى الصفحة بملخص آخر 24 ساعة.
- **Player Intelligence**: عرض التنبيهات المفتوحة الخاصة باللاعب داخل صفحته.

### 6) التحكم اليدوي (لـ `ai.manage`)
- زر "Run scan now" يستدعي نفس الدالة التي يستخدمها الـ cron.
- Drawer لضبط الحدود.
- Snooze لفئة/لاعب لمدة N يوم.
- سجل تاريخي لكل التنبيهات ونتائجها.

### 7) الجدولة
`pg_cron` كل ساعة يستدعي `/api/public/hooks/ai-scan` (تأمين بـ anon `apikey` مثل باقي hooks المشروع). المسار يتحقق من تفعيل الموديول قبل أي عمل.

### 8) ترتيب التنفيذ
1. Migration: enum + module_settings + الجداول الثلاثة + الصلاحيات + منح افتراضي للـ roles.
2. Backend: دالة الكشف + مساعد الصياغة (AI) + hook عام + جدولة cron.
3. UI: ربط زر الموديول، قسم Dashboard، قسم Squad Intelligence، تنبيهات داخل Player Intelligence، Drawer الإعدادات.
4. دمج مع نظام Notifications + Push (critical فقط).
5. اختبار: فحص يدوي → ظهور تنبيه لـ Admin و Coach → Snooze/Resolve → إيقاف الموديول والتأكد من اختفاء كل شيء.

---

بانتظار موافقتك للبدء بالتنفيذ.
