# المرحلة الثانية — تقرير التنفيذ والتحقق

## النتيجة وحدود القبول

تم تنفيذ مسار النسخ الخفيفة المحلي، وليس مجرد تصميم. تم اختبار الخدمة المستقلة والواجهة في Linux/Chromium. **لا يوجد تحقق فعلي من النسخة المثبتة على Windows أو تسجيل مباراة خاص بالمستخدم، ولا ادعاء بتحسن سرعة تشغيل جهازه.** تحقق macOS مؤجل. لم تبدأ المرحلة الثالثة ولم يُشغّل GitHub Actions أو يُنشأ مثبت.

الرسالة التي أشارت إلى `src/hooks/use-mobile.tsx` لا تطابق خطأ قائمًا في الملف: استيراد React موجود بالفعل، وجميع نتائج الفحص التلقائي لهذا العمل `build OK`. لم نغيّر هذا الملف دون حاجة.

## الوظائف المنفذة

- توليد H.264 محلي عبر FFmpeg المرفق: 360/540/720/1080، دون تكبير المصدر، CRF وحد أقصى للـbitrate، صوت AAC اختياري، FPS passthrough ومدة محققة مقابل الأصل.
- طابور محفوظ بحالات Queued/Processing/Completed/Failed/Cancelled، تقدم مستقل عبر Tauri Channel، إعادة محاولة بمعرف جديد، إلغاء موجه للمهمة لا لتصدير الفيديو، حد مستخدم 1–2 تخفضه الموارد الفعلية؛ خيطان لكل encoder.
- ملفات `part` وسجلات pending وإيصالات توليد؛ حذف الملفات الجزئية عند الفشل والإلغاء، واستعادة الحالة بعد الإغلاق. المكتمل قبل حفظ الكتالوج يستعاد من الإيصال بدل فقد علاقته.
- بيانات أصل/نسخة: المسار والمعرف والبصمة المعتمدة على عينات محتوى وحجم/mtime، الأبعاد/FPS/المدة/codec/الصوت/إعدادات التوليد والحجم وتواريخ الإنشاء/الإكمال والحالة. ليست الهوية اسم الملف فقط.
- تحقق fresh قبل التشغيل: missing/outdated/incompatible، بصمة المصدر وتوقيت النسخة وأبعادها وترميزها. إعادة ربط نفس المحتوى تحفظ العلاقة؛ المحتوى المختلف يجعل النسخة outdated.
- تبديل المعاينة على نفس عنصر الفيديو مع بقاء `store.file` أصليًا، الوقت وFPS والنطاق وعلامات الفترات والـzoom والسرعة وحالة اللعب؛ لا تحميل مشروع جديد ولا تغيير الكليبات/الرسومات/التتبع. فشل المصدر أو عدم دقة seek يعيد الأصل عندما يكون متاحًا.
- Original / Proxy / Automatic في الشريط مع بيان المصدر الفعلي. Automatic اختيار صريح للفيديو المفتوح، يفضل النسخة الصالحة ويعود إلى الأصل؛ ليس مدير أداء تكيفيًا.
- إدارة فردية وجماعية في المكتبة: توليد المفقود/المتغير، إلغاء، retry، تحقق، اختيار وحذف بعد تأكيد. حذف النسخة المستخدمة ينتقل للأصل أولًا. النسخ المرتبطة بفيديو أُزيل من قائمة المصادر تبقى ظاهرة للإدارة.
- Proxy & Cache في مركز الإعدادات: إعدادات مستقلة محفوظة وApply/Cancel/Restore، توليد تلقائي عند الاستيراد، إيقاف الطابور دون قطع الجاري، اختيار مكان التخزين، حد cache، الاستخدام والمساحة الحرة الفعليان وتقدير الحجم قبل التوليد.
- فحص native للمساحة والحدود قبل المعالجة وأثناءها، حجز مساحة للمهام، عدم حذف originals/projects. لا حذف تلقائي للنسخ المكتملة. الحذف native يتطلب إيصالًا مطابقًا للمسار والحجم وبصمة المحتوى؛ الأسماء وحدها ليست إذن حذف.
- API القديم `make_proxy` و`MediaProcessor.makeProxy` يستخدمان الخدمة الآمنة نفسها؛ لا مسار FFmpeg قديم يتجاوز حدود التخزين.
- تصدير الفيديو يستمر باستخدام الملفات الأصلية؛ تصدير الصورة يعود إلى الأصل قبل التقاطها.

## القرارات والمخاطر

- خدمة Rust مستقلة `teamcore-proxy` بجانب hardware، لا إعادة بناء Tauri/React/Konva/FFmpeg ولا معالجة سحابية. مدير كتالوج local عبر shell، وليس App Workflows.
- H.264/libx264 هو الافتراضي المتحفظ للتوافق والحجم. لا اختيار NVENC مفترض، ولا تغيير محرك التصدير أو ادعاء اختيار QSV. الصيغ الأخرى لم تُعرض كخيارات تشغيل مكتملة دون WebView2 measurement.
- بصمة sampled-v1 تقرأ أول/وسط/آخر 64KiB؛ ليست checksum تشفيرية كاملة لكل البايتات، وتحتاج نسخة إصدار عند تغيير الخوارزمية.
- تبديل المصدر يتضمن زمن تحميل metadata وseek؛ لا ادعاء انتقال بصري بلا فجوة زمنية على كل أجهزة Windows.
- VFR يبقى passthrough وتتحقق المدة وavg FPS؛ لم يُثبت تطابق presentation timestamps لكل إطار في تسجيل VFR طويل.
- حد الموارد هو حد محافظ للعملية، لا Performance Manager. تغيير مكان التخزين لا ينقل النسخ السابقة؛ لكل مهمة مكانها محفوظ، والحد يقاس لكل موقع مدار.
- cache غير معروف أو metadata أحدث/تالفة تفشل بأمان مع رسائل؛ لا حذوفات لمشروع أو فيديو أصلي. recovery ينظف الملفات المؤقتة التي لها pending receipt فقط.
- تحذير Vite عن حجم الحزمة (>500kB) باقٍ وليس فشل تجميع.

## الاختبارات ونتائج التجميع

| الفحص | النتيجة |
|---|---|
| جميع desktop tests | 175 اختبارًا، 24 ملفًا، ناجحة |
| تطبيق الويب | 1,249 اختبارًا، 139 ملفًا، ناجحة |
| desktop `tsgo --noEmit` | ناجح |
| Vite production bundle | ناجح |
| فحوص المشروع التلقائية | build OK |
| Rust proxy crate | 4 unit + 1 real FFmpeg integration ناجحة |
| فحص Tauri الكامل `cargo check` | تعذر قبل الوصول للتطبيق بسبب غياب `gdk-3.0`/GTK في بيئة Linux؛ لا يُعتبر نجاح CI أو Windows build |
| Chromium UI | 12 فحصًا ناجحًا؛ تشغيل وسائط حقيقي، وخدمة الطابور native مستبدلة بموصل اختبار معزول |
| Windows WebView2 / التسجيل الحقيقي | لم يُنفذ |
| macOS | مؤجل |

اختبارات Rust تشمل الصوت/المدة/FPS، تقدم FFmpeg، إلغاء قبل البدء وأثناء التشغيل، crash/ retry، limit refusal، إيصالات الإكمال، الحساب الفعلي للحجم، relink بصمة نفس المحتوى، عدم حذف الأصل أو ملفات غير مولدة، وتنظيف pending فقط. فحوص الواجهة تشمل الرسم والكليب قبل التبديل وبقاءهما بعد العودة، موضع الإطار والخطوة التالية، invalid/missing fallback، deletion أثناء الاستخدام، الإعدادات/reload، failure/retry/cancel. لم يُستخدم حساب مستخدم حقيقي في صفحة التحقق المعزولة ولم تُرفع أية لقطات خاصة.

## المقارنة المقاسة للصيغ

فيديو اصطناعي محلي 6s، 1280×720/25fps، FFmpeg على Linux؛ قياسات seek تشمل إنشاء عملية FFmpeg، وليست تأخير واجهة WebView2.

| الصيغة | زمن الإنشاء | الحجم | seek في 3 نقاط |
|---|---:|---:|---:|
| H.264 | 0.602s | 1,947,641 bytes | 50.95–53.62ms |
| MJPEG | 0.243s | 7,118,995 bytes | 27.58–29.35ms |
| ProRes Proxy | 5.311s | 8,927,234 bytes | 42.65–51.14ms |
| DNxHR LB | 0.467s | 12,344,999 bytes | 36.94–39.14ms |

الخدمة native اختُبرت أيضًا على 640×480 → 360p، 6s بصوت: آخر تشغيل 0.388s وحجم 452,223 bytes. ليست المقارنة نفسها ولا وعد أداء على Windows. لا CPU/GPU/peak RAM telemetry مقاسة. أداة محلية قابلة لإعادة التشغيل: `node desktop/scripts/proxy-codec-benchmark.mjs <original video> <separate output folder> [ffmpeg] [ffprobe]`. لا ترفع الفيديو؛ تولد أربعة samples قصيرة في المجلد المختار، لا تستبدل الأصل ولا أي ملف موجود.

## العمل المتبقي للتحقق

1. بناء native Windows للمراجعة الحالية وفحص أوامر Tauri/sidecars/cancellation/shutdown داخل النسخة المثبتة؛ لا نتيجة EXE/MSI مفترضة.
2. تسجيل مباراة حقيقي على جهاز المستخدم: ملفات كبيرة، عدة مصادر، half marks/clip ranges/graphics/tracking، audio، missing/relink، storage full، إغلاق أثناء المعالجة/reopen، original-source export.
3. قياس Windows WebView2 للصيغ الأربع: التوافق، seek/frame accuracy، drop frames، CPU/GPU/RAM، الحجم وزمن التوليد. الصيغ غير H.264 لا تدخل قائمة التشغيل قبل هذا الدليل.
4. اختبار VFR والتوقيت غير الصفري والـaudio offset على التسجيل الحقيقي. لا قبول أداء احترافي أو المرحلة الثالثة ضمن هذا العمل.

## الملفات

- `desktop/AGENTS.md`
- `desktop/docs/phase-2-audit.md`
- `desktop/docs/phase-2-verification.md`
- `desktop/docs/phase-2/browser-checks.txt`
- `desktop/docs/phase-2/codec-benchmark-linux.json`
- `desktop/scripts/proxy-codec-benchmark.mjs`
- `desktop/src-tauri/Cargo.lock`
- `desktop/src-tauri/Cargo.toml`
- `desktop/src-tauri/proxy/Cargo.lock`
- `desktop/src-tauri/proxy/Cargo.toml`
- `desktop/src-tauri/proxy/src/lib.rs`
- `desktop/src-tauri/proxy/tests/ffmpeg.rs`
- `desktop/src-tauri/src/main.rs`
- `desktop/src-tauri/src/proxy_commands.rs`
- `desktop/src/core/contracts/video-engine.ts`
- `desktop/src/core/proxy/model.ts`
- `desktop/src/core/video/selection.ts`
- `desktop/src/core/video/video-store.ts`
- `desktop/src/runtime.ts`
- `desktop/src/services/video/element-video-engine.ts`
- `desktop/src/services/video/media-processor.ts`
- `desktop/src/services/video/proxy-native.ts`
- `desktop/src/styles.css`
- `desktop/src/tests/proxy-workflow.test.ts`
- `desktop/src/tests/video-engine.test.ts`
- `desktop/src/ui/player.tsx`
- `desktop/src/ui/proxy-controls.tsx`
- `desktop/src/ui/settings-center.tsx`
- `desktop/src/ui/studio.tsx`
- `roadmap.md`

ملفات الاختبار المؤقتة حُذفت بعد التحقق، والخوادم المعزولة أوقفت. SHA الكامل لتنفيذ المرحلة الثانية الذي تصفه النتائج السابقة هو `b748edeebb2e28fe59b68cf563feddf63378732d`. أي commit لاحق لتحديث وثائق التحقق ليس بديلاً عن هوية التطبيق المبني. متابعة بناء Windows واختبار النسخة المثبتة موثقة في `phase-2-windows-testing.md`؛ نجاح CI وحده لا يعني قبول المرحلة.
