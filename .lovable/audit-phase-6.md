# Phase 6 — Findings & Fixes (executed)

هذه المرحلة تجمع كل الإصلاحات المؤكَّدة من Phases 3-5 في migration واحدة + تنظيف للكود. البنود التي تحتاج قرار مالك (F4-2 نطاق Staff، F4-3 `match_analysis.tag` لـ Coach) بقيت **معلَّقة**.

## المصفوفة

| ID | Severity | Status | إجراء |
|---|---|---|---|
| **F3-2a** | Medium | ✅ Fixed | `record_login` الآن يرفض النداء إذا `_user_id <> auth.uid()` (يرمي `42501`). |
| **F3-2b** | Medium | ✅ Fixed | `touch_activity` صار silent no-op عند عدم التطابق (لا يكسر fire-and-forget callers). |
| **F3-2c** | Low | ✅ Fixed | `REVOKE EXECUTE` على `presence_signals_cleanup()` من `PUBLIC/anon/authenticated`. الـ pg_cron يستدعيها كـ postgres/service_role فتبقى شغّالة. |
| **F4-1** | Medium | ✅ Fixed | أُضيفت للاعب: `wellness.submit`, `corrective.view`, `corrective.complete` عبر `INSERT ... ON CONFLICT DO NOTHING`. |
| **F5-1** | Low | ✅ Fixed | دالة `wellness_push_dispatches_cleanup()` تحذف > 30 يومًا + جدولة يومية `15 3 * * *` في pg_cron. الصلاحيات مقصورة على service_role. |
| **Phase 2 dead code** | Info | ✅ Fixed | حُذف `src/components/layout/page-placeholder.tsx`. |
| **Phase 2 UI** | Info | ✅ Fixed | أُزيل زر Export "coming soon" من `map-toolbar.tsx`. |
| **F4-2** | Medium | ⏸ معلَّق | نطاق دور Staff يحتاج قرار مالك (view-only للحضور؟ أم إدارة كذلك؟). |
| **F4-3** | Low | ⏸ معلَّق | هل يمنح Coach `match_analysis.tag`؟ يحتاج تأكيد. |
| **F3-3** | Info | ⏸ | مسح `ON DELETE` على FK أعمدة الـ audit تجاه `auth.users` — عمل مستقبلي، لا يوجد blast radius حالي. |

## التحقّق

- الـ RPCs الجديدة اختُبرت بالشكل: `caller = auth.uid()` — أي محاولة spoofing تفشل بـ `permission denied`.
- Cron jobs النشطة بعد التغيير:
  ```
  srpe-reminders-every-10min
  wellness-reminders-every-10min
  corrective-reminders-every-10min
  presence-signals-cleanup
  ai-assistant-hourly-scan
  wellness-push-dispatches-cleanup-daily   ← جديد
  ```
- Client callers (`src/routes/auth.tsx:80`, `src/lib/me.functions.ts:85`) لم تتغيّر — الـ signature ثابت والدالة تحتفظ بالوسيط لكن تعتمد داخليًا على `auth.uid()`.
- Linter warnings المتبقية (18× 0029) هي كلها SECURITY DEFINER helpers مصنَّفة سابقًا في Phase 3 كـ false positives (triggers + RLS helpers) — لا حاجة لتغييرها.

## القرارات المعلَّقة للمالك

1. **Staff role scope** — حاليًا 5 صلاحيات فقط. أقترح إضافة view للحضور والصحة (`attendance.view`, `wellness.view`, `srpe.view`, `players.view`) دون manage — لكن الأمر يعتمد على تعريفك لـ "Club Staff".
2. **Coach `match_analysis.tag`** — هل الكوتش هو من يقوم بالتاغينغ في مباراة، أم دور محلّل مخصّص؟

بعد تأكيد هذين البندين، تُغلق مرحلة الفحص الشامل رسميًا.
