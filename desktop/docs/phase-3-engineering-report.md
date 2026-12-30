# التقرير الهندسي — المرحلة الثالثة: Adaptive Performance Manager

تاريخ التحقق: 30 ديسمبر 2026.

**SHA النهائي للكود التنفيذي:** `0881f2d11bf2c6cbd1e65c2693559e6718383324`.
يشمل التنفيذ التراكمي في `09b7d73a` و`637c9aaf` وإصلاحات واختبارات هذا الإصدار.
الوثائق اللاحقة لا تغيّر إصدار التنفيذ. النتيجة: تنفيذ متكامل واختبارات محلية ناجحة؛
**القبول النهائي على ويندوز لم يُنجز**. لا ادعاء تفوق على Metrica/Once Sport أو وصول لجودتهما.

## 1. تغييرات المعمارية

احتُفظ بـTauri 2 + Rust + React + Konva + FFmpeg. لم تُستبدل تقنية أو تُحذف ميزة.

```text
Settings Store (local, versioned, user-scoped)
          ↓
Performance Manager ─── Hardware diagnostics (on demand)
   ↑           ↑             ↓
Native Monitor  Playback counters  FFmpeg decoder diagnostic (explicit local file)
   ↓           ↓
Hysteresis Decision Engine
          ↓
Shared resource admission ── Existing durable ProxyManager queue
          ├─ thumbnail tasks
          ├─ metadata tasks
          └─ diagnostic processing
          ↓
Preview-only notification limit + validated Original/Proxy source controller
          ↓
Performance & Hardware preferences + compact dashboard
```

لا تدخل قرارات الأداء في التاجينج أو توقيت الرسوم الأساسي أو الكليبات أو محرك التصدير.
العينة الأصلية للنظام منفصلة عن بيانات التطبيق وعن عدادات تشغيل الفيديو.

## 2. الملفات والخدمات المنشأة أو المعدّلة

### ملفات جديدة
- `desktop/docs/phase-3-audit.md`: التدقيق قبل التنفيذ وحدود التقنية.
- `desktop/src/core/performance/settings.ts`: أربعة ملفات أداء وتحقق وحفظ محلي.
- `desktop/src/core/performance/decision.ts`: قرار الضغط والاستعادة بعتبات متباعدة.
- `desktop/src/core/performance/resources.ts`: تصاريح الموارد المركزية.
- `desktop/src/core/performance/preview.ts`: تحديد إشعارات معاينة الرسوم فقط.
- `desktop/src/services/performance/native.ts`: عقد عينات Rust والفحوص.
- `desktop/src/services/performance/manager.ts`: المراقبة والتكامل واختيار المصدر.
- `desktop/src-tauri/hardware/src/monitor.rs`: عينات CPU/RAM وشجرة عمليات التطبيق.
- `desktop/src-tauri/src/performance_commands.rs`: أوامر `performance_sample` و`test_decoder`.
- `desktop/src-tauri/hardware/examples/monitor.rs`: أداة قياس محلية قابلة لإعادة التشغيل.
- `desktop/src/ui/performance-panel.tsx`: الإعدادات ولوحة المراقبة.
- `desktop/src/tests/performance.test.ts`: 25 اختبارًا للسياسات والتكامل والمحاكاة.
- `desktop/docs/phase-3-windows-testing.md`: قائمة قبول ويندوز.
- هذا التقرير ومجلد أدلة `desktop/docs/phase-3/evidence`.

### ملفات معدّلة
- `desktop/src-tauri/hardware/src/codecs.rs`, `lib.rs`, `tests/ffmpeg.rs`: فحص فك الفيديو وتصدير خدمة المراقبة واختبارات FFmpeg.
- `desktop/src-tauri/proxy/src/lib.rs`: حساب سقف العمال من موارد مقاسة بدل قاعدة الجهاز القديمة.
- `desktop/src-tauri/src/main.rs`, `proxy_commands.rs`: تسجيل الأوامر وإعادة استخدام اكتشاف أدوات FFmpeg المضمّنة.
- `desktop/src/core/contracts/video-engine.ts`: عدادات تشغيل اختيارية دون كسر العقد القديم.
- `desktop/src/services/video/element-video-engine.ts`: عدادات compositor/drop/decode ومحوها عند تبديل المصدر.
- `desktop/src/core/proxy/model.ts`: طلب تصريح قبل عمل FFmpeg وتحريره بعد الانتهاء؛ الطابور والهوية والحفظ والإلغاء والاستعادة كما كانت.
- `desktop/src/runtime.ts`: إنشاء مدير مركزي واحد.
- `desktop/src/editor/editor-stage.tsx`: إشعارات المعاينة المحدودة دون تغيير الفيديو أو الملف أو التصدير.
- `desktop/src/ui/clip-thumb.tsx`, `edit-timeline.tsx`: صور مصغرة بموارد مشتركة وكاش محدود.
- `desktop/src/ui/proxy-controls.tsx`: جهة واحدة لاختيار المصدر، مع override يدوي.
- `desktop/src/ui/settings-center.tsx`, `studio.tsx`, `styles.css`: الربط والإعدادات والمراقبة المدمجة.
- `desktop/AGENTS.md`, `roadmap.md`: قواعد الحدود وحالة العمل.

## 3. كشف العتاد والقدرات

خدمة الكشف القائمة تعدّد المعالج وكل المحولات وتفصل dedicated/shared/unified memory
وتعرض حجم ذاكرة/ميزانية المحول دون تحويلها إلى استخدام GPU مقاس. فحوص المشفّرات حقيقية
لكنها ليست benchmark ولا ربطًا مضمونًا بمحولة بعينها. لا تُفترض NVENC أو QSV.

أضيف فحص FFmpeg لفك ما يصل إلى 30 إطارًا من ملف محلي يختاره المستخدم إلى null output.
يدعم software none وD3D11VA/DXVA2/QSV/CUDA وغيرها في طبقة Rust مع allowlist.
يعرض نجاح الفحص أو الفشل، **ولا يختار decoder الخاص بـWebView**. أدوات الكشف القديمة باقية.

## 4. السلوك التكيفي المنفذ فعليًا

- ضغط CPU أو RAM أو إسقاط الإطارات المستمر يفعّل حالة pressured؛ الذاكرة الحرجة تفعّل critical فورًا.
- يُؤجَّل العمل الخلفي الجديد تحت الضغط ومع أولوية التشغيل. الأعمال الجارية تُكمل؛ لا ادعاء إيقاف عملية FFmpeg مؤقتًا.
- سقف إشعارات رسم المعاينة يُخفض إلى 15fps كحد أقصى تحت الضغط، دون تغيير store الأساسي أو FPS الملف.
- Automatic source mode يتبنّى نسخة خفيفة فقط بعد التحقق من تطابق المصدر والتوقيت.
- Performance، وCustom عند تفعيل تفضيل proxy، يمكنهما تفضيل نسخة صحيحة لمصدر مرتفع الدقة/معدل الإطارات.
- Quality يعود للأصل بعد استقرار مستمر عندما كانت النسخة اختيرت تلقائيًا.
- Manual Original/Proxy يوقف الاختيار التلقائي لهذا المصدر.
- يمنع التبديل أثناء seek/scrub/freeze/tagging/export/import، ويحافظ المحرك على الموضع والسرعة والمصدر الأصلي.
- فشل تبديل النسخة يستدعي استعادة الأصل الموجودة بالمحرك ويمنع تكرار المحاولة التلقائية لنفس المسار.
- مراقبة غائبة أو فاشلة لا تساوي صفرًا ولا تمنع التحرير؛ يُستخدم سلوك محافظ.
- cooldown يمنع تكرار فحوص/تبديلات النسخة، مع hysteresis قابل للضبط.

لا يُخفض مصدر الفيديو نفسه أو يعاد ترميزه بصمت. أي انتقال proxy ظاهر في الحالة واللوحة،
ويُوضَّح أنه قد يسبب توقفًا قصيرًا، لا تشغيلًا بلا فجوة مضمونًا.

## 5. ملفات الأداء وتأثيراتها

| الملف | سقف العمال | إشعارات معاينة الرسوم | كاش الصور المصغرة | سياسة المصدر |
|---|---:|---:|---:|---|
| Performance | 1 | 20fps | 64 مدخلاً | تفضيل proxy صالح للمصدر المكلف |
| Balanced، الافتراضي | 2 | 30fps | 128 | proxy عند الضغط |
| Quality | 1 | 60fps | 192 | الأصل عند الاستقرار |
| Custom | 1–2 | 10–60fps | 16–512 | تفضيل يدوي قابل للضبط |

هذه **حدود سياسة قابلة للتنفيذ وليست أرقام سرعة الجهاز**. CPU/RAM المقاسان قد يخفضانها.
الإعدادات محلية versioned ومنفصلة عن المشاريع. Apply/Cancel/Restore وحفظ إعادة التشغيل مجرَّبة.
تحقق العتبات يرفض recovery >= entry، ولا يكتب قيمًا غير صالحة أو إصدارًا مستقبليًا.

## 6. الجدولة والموارد

طابور ProxyManager هو الوحيد الدائم للنسخ الخفيفة؛ لم يُنشأ طابور نسخ منافس.
طلبات الصور المصغرة وmetadata والتشخيص تنتظر تصريحًا مركزيًا. عمال proxy يطلبون تصريحًا
قبل تشغيل FFmpeg ويحررونه في success/failure/cancel. عند تغيّر السياسة يستأنف الطابور.

حد العمال يستفيد من logical CPU count والذاكرة المتاحة مع سقف المستخدم. معلومات غائبة
تنتج عاملًا محافظًا واحدًا، لا tier للجهاز. التصدير يحتفظ بمحركه ويمنع العمل الخلفي الجديد؛
ليس هناك إنهاء مفاجئ للأعمال القائمة. الكاش محدود بعدد الصور المصغرة؛ كاش proxy يحتفظ
بحماية المسارات والإيصالات والحجز والمساحة والحذف الانتقائي السابقة. لا حذف تلقائي للوسائط.

## 7. المقاييس ومصادرها

| النطاق | المقياس | المصدر/الحد |
|---|---|---|
| النظام | CPU% | sysinfo delta؛ أول عينة null |
| النظام | RAM total/available/pressure | sysinfo native |
| التطبيق | CPU normalized / memory / process count | العملية الأصلية وdescendants الممكن اكتشافهم، يشمل workers/WebView حيث يظهرون |
| GPU | الاستخدام وVRAM الحي | غير متاح، لا تخمين من سعة المحول |
| التشغيل | FPS المعروض | فرق presentedFrames في requestVideoFrameCallback / الزمن |
| التشغيل | dropped frames وdrop% | getVideoPlaybackQuality حيث يتوفر؛ counters مستقلة لكل مصدر |
| التشغيل | زمن معالجة decoder | processingDuration في compositor metadata حيث يتوفر |
| التشغيل | المصدر/الدقة/السرعة | عنصر الفيديو وstore، لا الدقة النظرية للأصل فقط |
| الموارد | العمال المنتظرون/النشطون | shared scheduler + proxy catalog |
| الكاش | proxy bytes / disk free | native proxy storage |
| تكلفة المراقبة | sampleCostMs | زمن تحديث العينة الأصلية |

اختيار decoder وهويته/تسريع GPU المستخدم فعليًا داخل WebView **غير متاحين**.
عداد processingDuration ليس قياس زمن كل رسمة Konva ولا زمن end-to-end للـUI.
شجرة عمليات التطبيق لا تشمل تخصيصات driver/GPU المشتركة. sampling كل 2 ثانية افتراضيًا،
قابل للضبط من 1–10 ثوانٍ، مع منع التداخل ودورة restart محمية من الازدواج.

## 8. نتائج الاختبارات والمنصات

| التحقق | النتيجة | التصنيف |
|---|---|---|
| desktop vitest | **200/200**، 25 ملفًا | automated، يتضمن simulated native pressure |
| hardware Rust | **13/13**، يشمل ثلاثة فحوص FFmpeg فعلية | Linux native/FFmpeg |
| proxy Rust | **5/5**، يشمل توليد/إلغاء/إعادة/استعادة وحماية الأصل | Linux native/FFmpeg |
| web vitest | **1249/1249**، 139 ملفًا | regression automated |
| web `oj typecheck -b --noEmit` | نجح، ملف use-mobile سليم | TypeScript |
| desktop tsgo | نجح | TypeScript |
| desktop Vite production bundle | نجح؛ تحذير chunk كبير قائم | production frontend، ليس Tauri installer |
| Chromium integration | **11 فحصًا** ناجحًا بلا page/HTTP errors | real browser/video، نقل proxy mock |
| Windows hardware / installed WebView2 | **لم يُختبر** | ينتظر جهاز ويندوز |
| Phase 3 Windows installer/CI | **لم يُنتج أو يُشغّل في هذه الجولة** | لا ادعاء بناء native |
| full native Tauri Linux | غير متحقق؛ GDK3 غير متاح | لا تعويض عن اختبار Windows |

فحوص المتصفح: عدم إظهار أدوات native كفعالة، Custom=12 وQuality=60 للميزانية الفعلية،
Apply/Cancel/Restore/reload، فتح 720p30 والتوقيت، توليد عبر transport mock، تشغيل الفيديو الحقيقي
وتبديله مع proxy عبر Range requests مع الحفاظ على 1 ثانية و1.5×، FPS/drop counters، لوحة خفيفة
وإخفاؤها، فتح 1080p60 والـseek، ومراجعة لقطات desktop/laptop. **ليست محاكاة لتوليد native**؛
توليد FFmpeg الحقيقي اختُبر منفصلًا في Rust. الوسائط كلها صناعية، لا تصوير مباراة للمستخدم.

## 9. القياسات المتاحة

أداة `monitor` على Linux أخذت ست عينات بفاصل ثانية: تكاليف العينات ms:
`13.50, 3.05, 3.14, 3.21, 3.35, 3.23`؛ median **3.22ms**. أول CPU null كما يجب.
هذه عينة read-only للـnative host، لا overhead كامل لتطبيق ويندوز ولا اختبار مقارنة on/off.
RAM النظام في آخر عينة: total `33682038784` bytes، available `32613539840` bytes؛
ذاكرة أداة native وشجرتها `48660480` bytes. ليست مواصفات جهاز المستخدم.

لقطة Chromium للمصدر الصناعي 720p30 أظهرت **29.0fps، dropped=0** في نافذة قصيرة.
لا تُعمّم على تسجيل مباراة أو WebView2، ولا تعني benchmark ثابتًا.
لا توجد قياسات GPU أو تحسين نسبة أداء أو أرقام ويندوز مخترعة.

## 10. الحدود المعروفة

- تغيير decoder أو ضمان software fallback لعنصر WebView يحتاج دعم pipeline غير موجود؛ لم يُضف selector وهمي.
- فحوص FFmpeg diagnostics مستقلة عن decoder المستخدم للمعاينة؛ export يحافظ على probes/fallback القائمة.
- GPU utilization وlive VRAM غير متاحين؛ ميزانيات الكشف ليست استخدامها الفعلي.
- ليس هناك waveform producer أو AI integration؛ واجهات admission جاهزة فقط، لا ادعاء ميزة منفذة.
- العمل الجاري لا يتوقف/يُخفض ديناميكيًا؛ الإدارة تؤجّل الأعمال الجديدة وتحدد السقف.
- thumbnails محدودة بعدد entries لا بميزانية bytes دقيقة. الاسترداد لا يحذف proxy تلقائيًا.
- FPS pressure مبني على drop counters؛ الهوية الدقيقة للـdecoder وزمن كل render غير متاحين.
- دورة sampling تتأخر أثناء عملية تبديل؛ UI يظل يعمل، لا وعد gapless.
- حزمة الواجهة الكبيرة لها تحذير Vite؛ لم يُجرَ refactoring غير متعلق لتقسيمها.
- اختبار العتاد المرجعي i7/16GB/GTX1650 وQSV/NVENC الفاشل لم يُعاد هنا؛ لم تُثبت مواصفاته بالكود.

## 11. المتبقي قبل القبول النهائي

تشغيل مثبّت ويندوز مبني من SHA أعلاه، ثم قائمة `phase-3-windows-testing.md`:
المراقبة الأصلية، كل المحولات، فشل/نجاح accelerators، الضغط الحقيقي، تشغيل مباراة كاملة مع
عمال الخلفية، الحفظ وإعادة التشغيل، الإغلاق/استعادة proxy، hash الأصل، وتوقيت/صوت/رسوم/تتبع
قبل وبعد switching. قياس on/off للمراقبة على نفس الجهاز مطلوب لتقدير overhead الحقيقي.
لا تزال مطابقة كل معايير القبول على ويندوز **معلّقة**. لا بدء للمرحلة الرابعة أو تحقق macOS.

## 12. إعادة إنتاج الأدلة وهوية الإصدار

الكود التنفيذي النهائي: `0881f2d11bf2c6cbd1e65c2693559e6718383324`.
سجلات النتائج تحت `desktop/docs/phase-3/evidence/`؛ تقرير Windows مستقل في المسار المذكور.

```text
cd desktop
bun install --frozen-lockfile
bun run test --maxWorkers=2
bunx --package @typescript/native-preview tsgo -p tsconfig.json --noEmit
bunx vite build

CARGO_TARGET_DIR=/tmp/phase3-rust TEAMCORE_TEST_FFMPEG=/usr/bin/ffmpeg
TEAMCORE_TEST_VIDEO=/tmp/phase3-media/synthetic720p30.mp4
cargo test --manifest-path desktop/src-tauri/hardware/Cargo.toml -- --include-ignored --test-threads=2
cargo test --manifest-path desktop/src-tauri/proxy/Cargo.toml -- --test-threads=2
cargo run --manifest-path desktop/src-tauri/hardware/Cargo.toml --example monitor

bun run test --maxWorkers=2  (project root: web regression suite)
oj typecheck -b --noEmit    (project root)
```

الـenvironment variables في المثال تخص ملفًا صناعيًا محليًا، ويمكن اختيار نسخة محلية للقياس.
جميع المعالجة محلية؛ لا رفع لقطات مباراة لأي خدمة. أدوات جلسة اختبار الواجهة المؤقتة حُذفت
بعد التحقق، فلا تُشحن في التطبيق. لم تُشغَّل GitHub Actions في هذه الجولة ولم يُطلب تزامن متكرر.
