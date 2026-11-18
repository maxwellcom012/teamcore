# Tactical Callout Badges (text effects only)

Upgrade the existing Text tool so a text can be shown as a professional tactical badge, like the reference video ("HOLDS THE WIDTH", "MUST STEP IN", "2 v 2"). Nothing else on the board changes; existing texts keep looking exactly as they do now.

## What the user will see
When a text is selected, a new **Style** dropdown:
- **Plain** (current look, default for old boards)
- **Callout pill** – rounded coloured capsule, bold white/dark text (auto contrast), soft shadow
- **Callout + pointer** – pill with a small tail pointing down to the player/spot below it
- **Count badge** – compact square-ish chip for numbers like "2 v 2", "3 v 2"
- **Painted on pitch** – the current painted option moves here (replaces the separate switch)

Quick colour presets for badges (Yellow, Red, Cyan, Green, Grey) reuse the existing board colours.

New entrance effects (added to the existing Fade / Rise / Typewriter):
- **Pop** – badge scales up with a slight overshoot
- **Slide in** – badge slides from the side while fading in

Badges follow the existing rule: created in a stage, they appear in that stage and later ones; deleting removes them from the current stage only. They also appear in video export, since export uses the same drawing.

## Technical details
- `model.ts`: add optional `textStyle?: "plain" | "pill" | "pointer" | "count" | "painted"` to `BoardItem`; extend `TextFx` with `"pop" | "slide"`. Old `text3d: true` is read as `painted`, so saved boards render unchanged (no migration).
- `board-canvas.tsx` `TextItem`: render pill/pointer/count shapes in SVG (width measured from label length × size), luminance-based text colour (same helper as jersey numbers), pop = eased scale with overshoot, slide = x offset + opacity; all driven by the existing `reveal` value.
- `tactics-studio.tsx` text panel: Style select, colour presets row, new entrance options; remove the separate "Painted on the pitch" switch (folded into Style). Keep "Dark background" only for Plain.
- Tests: add unit tests for legacy `text3d` → painted mapping and pop/slide easing endpoints (reveal 0 hidden, 1 final).
- Browser check: create each style in Stage 2, play, confirm appearance and Stage 1 absence; desktop and mobile.
