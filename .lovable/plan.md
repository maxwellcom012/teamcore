# Squad Benchmarks — إعادة تصميم بالأسلوب الاحترافي الحديث

المشكلة: مخطط Role Profile بفقاعات مجهولة الهوية غير مفيد، ورموز P10/P30 غير مفهومة.

القرار: نستخدم الأسلوب المعتمد في المنصات الكبرى (Opta/The Analyst، StatsBomb-Hudl، Wyscout): **جدول Percentile مع شرائح ملوّنة + رادار percentile لكل لاعب**، وحذف مخطط الفقاعات.

## 1. حذف Role Profile (الفقاعات)
لا قيمة تحليلية بدون تعريف اللاعبين. يُستبدل بـ:

**Percentile Radar (Pizza-style)** — نفس ما تستخدمه The Analyst و StatsBomb:
- اختيار لاعب من المجموعة (قائمة أو نقر على صفه في الجدول).
- محور لكل مقياس من مقاييس المركز، القيمة = الـ percentile (0–100).
- تلوين حسب الفئة (دفاعي / تمرير / هجومي) مع القيمة الخام مكتوبة على كل شريحة.
- خط مرجعي عند 50 = متوسط المجموعة.

## 2. Position ranking — لغة واضحة بدل P10/P30
- إزالة رمز "P". كل خلية تعرض: القيمة الخام (كبيرة) + شريط percentile ملوّن + تسمية نصية.
- التسميات والتلوين (معيار Opta/StatsBomb المعتاد):
  - 80–100 → "Elite"
  - 60–79 → "Above average"
  - 40–59 → "Average"
  - 20–39 → "Below average"
  - 0–19 → "Low"
- Tooltip على الخلية: "Clearances 3.16 per 90 — better than 10% of centre backs in this group (5 players)".
- سطر شرح تحت العنوان: "Percentile = ترتيب اللاعب داخل مجموعة مركزه. 70 = أفضل من 70% من المجموعة."
- تحذير عندما تكون المجموعة أقل من 5 لاعبين: "Small sample — percentiles indicative only."

## 3. Top five bar chart
- يبقى، لكن يعرض القيمة الخام على الشريط والـ percentile كتسمية نصية، لا "P".

## 4. توضيح عام
شريط صغير أعلى الصفحة: المجموعة، عدد اللاعبين المؤهلين، حد الدقائق، والمقاييس تُحسب per 90.

## ملاحظات تقنية
- ملف جديد: `src/components/team-benchmarks/benchmark-radar.tsx` (استخدام مكوّن الرادار الموجود في `src/components/radar/` إن توافق، وإلا Recharts RadarChart).
- حذف `BenchmarkScatter` من `benchmark-charts.tsx`.
- تعديل `team-benchmarks-view.tsx`: اختيار لاعب، تسميات percentile النصية، tooltips، تحذير حجم العينة.
- `src/lib/team-benchmarks/index.ts`: إضافة دالة تصنيف percentile → تسمية فقط؛ حقل `scatter` في المجموعات يُحذف أو يُستبدل بترتيب محاور الرادار.
- بدون أي تغيير في الحسابات أو قاعدة البيانات — عرض فقط.
- اختبارات وحدة لدالة التصنيف، ثم typecheck + build.
