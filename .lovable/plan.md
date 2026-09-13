# تحسين وضوح صفحة Squad Benchmarks

المشكلة التي وصفها المستخدم: فقاعات مخطط Role Profile لا تُظهر أي لاعب هي، ورموز مثل P10 / P30 وحرف P غير مفهومة في جدول Position ranking.

## التعديلات المطلوبة

### 1. مخطط Role Profile (الفقاعات)
- إضافة اسم اللاعب بجانب كل فقاعة مباشرة (label دائم صغير) — مثل Wyscout/The Analyst.
- تحسين الـ tooltip ليظهر: اسم اللاعب، قيمة المحور السيني، قيمة المحور الصادي، والدقائق.
- توضيح أن حجم الفقاعة = الدقائق (موجود، يُبقى).

### 2. جدول Position ranking — شرح الـ Percentile
- استبدال P10 / P30 بنص واضح: عرض "62nd" مع شريط، أو الأفضل عرض رقم الـ percentile كـ "Top 20%" / "Above average" / "Below average" حسب النطاق:
  - P75+ → "Top tier" (أخضر/primary)
  - P40–75 → "Above average"
  - P15–40 → "Below average"
  - أقل من P15 → "Needs focus"
- إضافة سطر شرح ثابت أسفل عنوان الجدول: "Percentile = موقع اللاعب مقارنة بزملائه في نفس المركز. 70 يعني أفضل من 70% من المجموعة."
- إضافة tooltip على كل خلية يشرح بالكلمات: مثال "Clearances: 3.16 per 90 — أفضل من 10% فقط من قلوب الدفاع في العينة".

### 3. مخطط Top five
- إضافة سطر توضيحي أعلى المخطط: "الترتيب حسب موقع اللاعب داخل مجموعة مركزه (percentile)، وليس القيمة الخام."

### 4. بديل اختياري (سؤال للمستخدم)
هل تفضّل:
- (أ) إبقاء الفقاعات مع الأسماء، أو
- (ب) استبدال Role Profile بمخطط شريطي مزدوج (pass accuracy مقابل interceptions) لكل لاعب؟

## ملاحظات تقنية
- الملفات: `src/components/team-benchmarks/benchmark-charts.tsx` (labels + tooltip)، `src/components/team-benchmarks/team-benchmarks-view.tsx` (نصوص الشرح واستبدال P-values بتصنيفات نصية).
- بدون أي تغيير في الحسابات أو قاعدة البيانات — عرض فقط.
- إضافة/تحديث اختبارات وحدة إن لزم، ثم typecheck + build.
