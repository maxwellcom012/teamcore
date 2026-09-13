# مقاييس التهديف لمجموعة الأجنحة وصنّاع اللعب (AM & Wings)

## المشكلة

مجموعة "Attacking Midfielders & Wingers" تُقاس حالياً بمقاييس صناعة اللعب فقط:
Key Passes, Chances Created, Through Balls, Crosses, Cross Accuracy, Successful Dribbles,
Dribble Success, Final Third Passes, Assists.

لا يوجد أي مقياس تهديف في هذه المجموعة، لذلك لاعب مثل Derrick Oloo — الذي يُسجّل أهدافاً —
لا تظهر أهم ميزة عنده في الـBenchmark إطلاقاً، وهذا يجعل المقارنة غير عادلة له.

## الحل المقترح (المتّبع في الشركات الكبرى)

لا نستخدم مقياساً مركّباً مثل "Goals + xG": جمع الحقيقي مع المتوقّع يحسب الفرصة مرتين
وليس مقياساً معتمداً في أي منصّة احترافية. الأسلوب المعتمد هو عرضها **منفصلة** بالإضافة
إلى مقياسين قياسيين:

1. **Goals** (per 90) — الإنتاج الفعلي.
2. **xG** (per 90) — جودة وحجم الفرص التي وصل إليها.
3. **Goals − xG** — الفارق: هل يُنهي أفضل من جودة فرصه (إيجابي) أم أقل (سلبي)؟ هذا هو
   المقياس المعتمد لقياس كفاءة التهديف (finishing over/under-performance).
4. **G + A per 90** — مجموع الأهداف والصناعة لكل 90 دقيقة، وهو المقياس القياسي لتقييم
   المساهمة الهجومية الكاملة للأجنحة وصنّاع اللعب.
5. **Shots** و **Shots on Target** و **Box Touches** — لقياس التواجد داخل المنطقة وحجم
   محاولات التهديف، وهي أساسية لهذا المركز في Wyscout / The Analyst.

## تنظيم العرض حتى تبقى الصفحة مفهومة

المقاييس ستصبح ~15 لهذه المجموعة، لذلك تُقسّم داخل Group benchmark إلى عنوانين واضحين:

```text
Attacking output   Goals · xG · Goals − xG · G+A per 90 · Shots · Shots on Target · Box Touches
Creation           Key Passes · Chances Created · Through Balls · Assists · Final Third Passes
Carrying & crosses Successful Dribbles · Dribble Success · Crosses · Cross Accuracy
```

نفس التقسيم ينطبق على الرادار الفردي وجدول الترتيب، دون تغيير أي معادلة قائمة.

## المجموعات الأخرى

- **Central & Defensive Midfielders**: تُضاف Goals و G+A per 90 فقط (مساهمة هجومية بسيطة)،
  بدون xG لأن حجم تسديداتهم صغير جداً ويجعل النسبة غير موثوقة.
- **Full Backs / Centre Backs / Goalkeepers**: بلا تغيير.
- **Strikers**: تُضاف Goals − xG و G+A per 90 لتوحيد المنطق مع الأجنحة.

## العدالة والموثوقية

- مقاييس العدّ تبقى per 90 دقيقة، والنِسب كما هي، مع حدّ الدقائق الذي يختاره المستخدم.
- xG و Goals − xG يظهران مع علامة "Low sample" عندما تقل تسديدات اللاعب عن حدّ معقول،
  حتى لا يُقرأ فارق كبير ناتج عن تسديدتين فقط كأنه ميزة ثابتة.
- المقارنة تبقى داخل مجموعة المركز نفسها فقط.

## التفاصيل الفنية

- `src/lib/team-benchmarks/index.ts`: إضافة `goals_minus_xg` و `goal_contributions` كقيم
  مشتقّة وقت القراءة (Goals من المقاييس الحالية، xG من `summariseXG` الموجود)، وتحديث
  مصفوفات `metrics` للمجموعات المذكورة، وإضافة حقل `block` لكل مقياس للتقسيم.
- `src/components/team-benchmarks/benchmark-strip.tsx` و `benchmark-radar.tsx` و جدول
  الترتيب: عرض العناوين حسب `block` فقط (تغيير عرض).
- `src/lib/team-benchmarks/development.ts`: إتاحة المقاييس الجديدة في Form & development.
- اختبارات وحدة جديدة: صحّة `goals_minus_xg` و `goal_contributions`، وسلوك العينة الصغيرة.
- لا تغيير في قاعدة البيانات ولا في محرّك الحسابات ولا في بيانات الـtagging.

## التحقّق قبل الإغلاق

- فحص الأنواع + كل اختبارات الوحدة + بناء إنتاجي بعد التعديل.
- مطابقة الأرقام مع قاعدة البيانات الحقيقية لكل مقياس جديد (أهداف كل لاعب، xG، G+A)
  والتأكد أن Derrick Oloo تظهر أهدافه الخمسة بالقيمة الصحيحة.
- معاينة بصرية لكل مجموعة مراكز (GK, CB, FB, MID, AM & Wings, ST) والتأكد من:
  أسماء اللاعبين ظاهرة على كل نقطة، لا تداخل نصوص، عناوين الأقسام واضحة،
  والقيم غير المتوفّرة تظهر "Not tagged" بدل صفر مضلّل.
- مراجعة صفحات Team Profile المتأثّرة (Statistics, Attacking, Player Analysis) للتأكد
  من عدم تغيّر أي رقم قائم.
