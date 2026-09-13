# Team Profile — دمج التبويبات إلى خمسة أقسام

12 تبويباً تُختصر إلى 5 أقسام بنفس المحتوى وبنفس الحسابات، بلا حذف أي تحليل.

## الترتيب الجديد

| القسم | يحتوي |
|---|---|
| Overview | هوية الفريق (Profile) + أهم 15 رقماً + بطاقات Intelligence و Squad Intelligence |
| In possession | Passing · Sequences · Attacking (تبويبات داخلية) |
| Out of possession | Defending · Transitions (تبويبات داخلية) |
| Set pieces & GK | كما هي |
| Players | Benchmarks · Player Analysis (تبويبات داخلية، كل صفحة كما هي بلا تغيير) |

## Statistics — القرار
جدول Statistics الضخم لا يُحذف ولا يبقى تبويباً مستقلاً:
- في Overview يظهر **صفّ قصير من أهم 15 رقماً للفريق** (نتائج، أهداف، تسديدات، xG، دقة التمرير، استخلاصات، اعتراضات، تحوّلات…) بأرقام واضحة.
- الجدول الكامل يبقى موجوداً خلف زر **Analyst details** داخل Overview، بنفس التصفية الحالية.
- المقاييس التقديرية (estimated) تبقى معلَّمة كما هي، وتظهر فقط في الجدول الكامل لا في صفّ الـ15.

## Intelligence و Squad Intelligence
- تُدمج في Overview كبطاقات مختصرة (النمط، أبرز الأنماط المدعومة إحصائياً، حجم العينة، حالة جودة البيانات).
- صفحة Squad Intelligence المستقلة تبقى متاحة من الشريط الجانبي فقط، لا من شريط الفريق.

## الروابط القديمة
كل مسار حالي يستمر في العمل ويوجّه إلى موضعه الجديد داخل القسم المناسب (`/team/passing` → In possession مع تبويب Passing مفتوح…)، حتى لا تُكسر أي إشارة مرجعية.

## ملاحظات تقنية
- `src/components/team-profile/team-nav.tsx`: الشريط يصبح 5 عناصر.
- مسارات جديدة: `src/routes/_authenticated/team.in-possession.tsx` و`team.out-of-possession.tsx` و`team.players.tsx` — كل منها يقرأ تبويباً داخلياً من `search param` (`?view=passing`) ويعرض العرض الموجود كما هو (`TeamPassingView`, `TeamSequenceAnalysisView`, `TeamAttackingView`, `TeamDefendingView`, `TeamTransitionsView`, `TeamBenchmarksView`).
- المسارات القديمة (`team.passing.tsx` وأخواتها) تبقى ملفات صغيرة تعمل `redirect` إلى المسار الجديد مع الـ`search param` الصحيح.
- `team-profile-view.tsx`: إضافة صفّ الـ15 رقماً + بطاقات Intelligence + قسم Analyst details يضمّ `TeamStatisticsDashboard` الحالي.
- `head()` جديد لكل مسار جديد بعنوان ووصف خاصين.
- شريط التصفية العام (`team-filters`) يظل واحداً ومشتركاً بين الأقسام كما هو الآن.
- لا تغيير في أي معادلة أو جدول قاعدة بيانات. الفحص: `bunx tsgo --noEmit` + `bunx vitest run` + `bun run build`، ثم معاينة بصرية على الأقسام الخمسة عبر Playwright.
