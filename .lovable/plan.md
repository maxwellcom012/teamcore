# Wellness PDF Report — يومي / أسبوعي / شهري

## الهدف
إضافة إمكانية تصدير تقرير Wellness بصيغة PDF من لوحة تحكم Wellness، بثلاث فترات: **يومي، أسبوعي، شهري**. التقرير باللغة الإنجليزية (مثل باقي التطبيق) ويحتوي بالترتيب:

1. **Header**: شعار النادي + اسم النادي + عنوان التقرير + الفترة + تاريخ الإنشاء، مع خط ملون بهوية النادي.
2. **Summary**: متوسط الـ Score العام، عدد من أجاب/لم يجب، توزيع Green/Amber/Red، وجدول متوسطات الإجابات لكل سؤال.
3. **جدول اللاعبين بالترتيب** (رقم القميص ثم الاسم): كل لاعب في صف، والأعمدة هي الأسئلة + الـ Score + الـ Band (ملوّن أخضر/كهرمان/أحمر). اللاعب الذي لم يجب يظهر بعلامة "—".

### محتوى الجدول حسب الفترة
- **يومي**: الإجابات الفعلية لذلك اليوم لكل لاعب.
- **أسبوعي / شهري**: متوسط إجابات كل لاعب لكل سؤال خلال الفترة + عدد مرات التسليم + متوسط الـ Score، مع جدول إضافي صغير "Daily team average" (التاريخ، متوسط الفريق، عدد التسليمات).

## تجربة الاستخدام
- زر جديد **"Report"** (أيقونة FileDown) بجانب زر "Questions" في صفحة `/wellness/dashboard` — يظهر لمن لديه `wellness.view` أو `wellness.manage`.
- الزر يفتح Dialog فيه:
  - اختيار الفترة: Daily / Weekly / Monthly.
  - منتقي تاريخ: اليوم نفسه لليومي، الأسبوع (Mon–Sun) المحتوي للتاريخ للأسبوعي، الشهر الكامل للشهري.
  - زر **Download PDF** مع حالة تحميل؛ إذا لم توجد أي تسليمات في الفترة تظهر رسالة توضيحية بدل التصدير.

## التنفيذ التقني

### 1) Backend — دالة جديدة
`src/lib/wellness-report.functions.ts`:
- `getWellnessReport({ mode: "daily" | "weekly" | "monthly", date })` عبر `createServerFn` + `requireSupabaseAuth` + `requireAnyPermission(["wellness.view","wellness.manage"])`.
- تحسب نطاق التواريخ (from/to)، وتجلب: اللاعبين النشطين، التسليمات + الإجابات في النطاق، الأسئلة النشطة مرتبة، وحدود التصنيف (thresholds) من `site_settings`.
- تستخدم `context.supabase` (RLS كالمستخدم الحالي) — لا جداول جديدة، لا migrations.

### 2) منطق التجميع — Pure & Testable
`src/lib/wellness-report.shared.ts`:
- دوال نقية تبني ViewModel: الملخص، متوسطات الأسئلة، صفوف اللاعبين (مرتبة: jersey_number ثم الاسم)، والسلسلة اليومية للفريق.
- نفس منطق الـ band الموجود في `wellness.shared.ts` (أخضر/كهرمان/أحمر حسب thresholds).

### 3) توليد الـ PDF — Client-side
`src/lib/wellness-report-pdf.ts`:
- إضافة مكتبة **pdfmake** (تُحمَّل ديناميكياً `await import("pdfmake/...")` عند الضغط على Download فقط — لا تؤثر على حجم التطبيق الأولي، وتعمل offline داخل الـ PWA).
- الشعار: جلب `logoUrl` من `getPublicBranding()` وتحويله إلى data URL؛ عند الفشل (offline/CORS) يُعرض Header نصي فقط بدون شعار.
- صفحة A4؛ تتحول تلقائياً إلى **landscape** إذا كان عدد الأسئلة أكبر من 6 حتى لا تضغط الأعمدة.
- Footer فيه اسم النادي + أرقام الصفحات.
- لماذا ليس محرك PDF الموجود (Phase 9)؟ لأنه ينتج نموذجاً تجريدياً فقط بلا جداول/صور/ملف فعلي — هذا أول Renderer حقيقي، ولا يمس ذلك المحرك.

### 4) الواجهة
- `src/components/wellness/wellness-report-dialog.tsx`: Dialog الاختيار والتصدير.
- تعديل `src/routes/_authenticated/wellness.dashboard.tsx`: إضافة زر Report في `PageHeader` actions.

### 5) اختبارات
- `src/tests/unit/wellness-report.test.ts`: اختبارات وحدة لدوال التجميع (متوسطات، ترتيب اللاعبين، bands، نطاقات التواريخ لكل mode).

## الملفات
| الملف | الحالة |
|---|---|
| `src/lib/wellness-report.functions.ts` | جديد |
| `src/lib/wellness-report.shared.ts` | جديد |
| `src/lib/wellness-report-pdf.ts` | جديد |
| `src/components/wellness/wellness-report-dialog.tsx` | جديد |
| `src/routes/_authenticated/wellness.dashboard.tsx` | تعديل (زر) |
| `package.json` | إضافة pdfmake |
| `src/tests/unit/wellness-report.test.ts` | جديد |

## التحقق
- تشغيل اختبارات الوحدة الجديدة + الموجودة.
- فتح `/wellness/dashboard` عبر المتصفح، توليد PDF يومي وأسبوعي فعليين، تحويلهما لصور وفحص التصميم بصرياً (الشعار، الجدول، الألوان، عدم قص النصوص).
