# Plan — Populate Exercise Library from PDF (4 sections only)

## Sections used
Only the four PDF sections — no others:
- **Mobility**
- **Strength**
- **Stability**
- **Technique** (used as its own category in the app)

I'll add `"Technique"` to `CATEGORIES` in `src/lib/corrective.taxonomy.ts` so the picker matches the PDF exactly. No `Plyometric` / no extra sections.

## Deduplication
The PDF repeats codes across Levels 1–3. Each unique `EXxxx` code is inserted **once** and placed in the section where it first appears in the PDF. `EX001` already exists in the DB → skipped.

### Unique exercises per section (~46 new)

- **Mobility**: EX003, EX006, EX008, EX090, EX096, EX224, EX259, EX225, EX048, EX061, EX216, EX049, EX063, EX070, EX050, EX253, EX071
- **Strength**: EX013, EX016, EX020, EX036, EX039, EX043, EX094, EX100, EX264, EX230, EX017, EX021, EX241, EX040, EX045, EX265, EX232, EX233, EX022, EX243, EX041, EX245, EX266
- **Stability**: EX026, EX032, EX057, EX065, EX092, EX098, EX027, EX209, EX058, EX066, EX028, EX030, EX059, EX067
- **Technique**: EX074, EX075, EX076, EX078, EX083, EX085, EX087

(A code that appears in multiple sections is kept only in its first-seen section — no duplicate images or entries.)

## Image cropping
1. Render each PDF page at 300 DPI with `pdftoppm`.
2. Use the fixed 3-column tile grid of the PDF to compute each tile's bbox.
3. For every unique code, take **one canonical crop** the first time it appears — same style as the reference `27d91076-…jpg`: title bar + illustration, cropped above the sets/reps footer so the tile matches the sample.
4. Visual QA each crop with `code--view`; retighten any that clip the figure or bleed into a neighbor.
5. Save each as `EXxxx.jpg` (JPEG q85).

## Upload + insert
- Upload every crop to the existing `corrective-media` storage bucket via `supabase--storage_upload`, use the public URL.
- One `supabase--insert` operation:
  ```sql
  INSERT INTO public.corrective_exercises (code, name, category, body_area, default_sets, default_reps, default_duration_seconds, image_url, tags, is_active)
  VALUES ...
  ON CONFLICT (code) DO NOTHING;
  ```
- Fields per row:
  - `name`: title-cased from PDF (e.g. "Frankenstein's With Snap Back").
  - `category`: one of Mobility / Strength / Stability / Technique.
  - `body_area`: inferred from the exercise name using the existing `BODY_AREAS` list (e.g. `CALF STRETCH` → Calf, `HIP FLEXOR` → Hip, `SHOULDER ROTATION` → Shoulder, otherwise Full Body).
  - `default_sets` / `default_reps` / `default_duration_seconds`: from the Level 1 prescription for that code.
  - `tags`: `["rehab"]`.
  - `is_active`: `true`.

## Small code change
Update `src/lib/corrective.taxonomy.ts` so `CATEGORIES` becomes exactly:
`["Mobility", "Strength", "Stability", "Technique"]`
(removes categories the club doesn't want; existing rows keep their free-text category values, so nothing breaks — the picker just narrows).

If you'd rather keep the other category options in the picker for future use and only *add* Technique (without removing anything), tell me and I'll do that instead.

## Out of scope
- Building programs or assignments from the new library.
- Level/week prescriptions inside program templates.
