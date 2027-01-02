# Reference upgrade — step 2: interface and visualization workflow

## Delivered
- Organizer on the left, video/compact drawing actions/timeline in the centre, searchable Visualizations Library on the right. New factory Analysis and Annotation layouts show all three columns; existing saved layouts, sizes and hidden-panel choices are preserved.
- The right library projects the existing 48 entries in six categories. Search, category buttons, static/motion labels, selected tool indicator and a collapsible list of all 25 basic tools. No second library, synthetic tracking control or new drawing/export engine.
- Drawing or selecting a graphic opens Edit. Appearance, Motion, Objects and Freeze frames are separate task pages using the existing editors. Selection subscription is isolated from the Studio shell and subscribes to selection identity only.
- Short toolbar below the viewer: Select, Visualizations, Undo, Redo, Duplicate, Delete and contextual colour/width controls. The library remains reopenable after hiding the right panel.
- Corrected explicit CSS grid rows when moving the toolbar. First-open tagging board now positions against the monitor rather than over the new right library; existing user positions remain unchanged.

## Verification
- 281 desktop tests across 31 files passed; desktop tsgo typecheck passed; Vite production bundle passed. Factory-layout expectations updated for the newly visible library/organizer. Build reports non-blocking bundle-size and mixed static/dynamic import warnings.
- Eight Chromium checks using the uploaded Byron clip locally: empty-state drawing disabled; import and three-column arrangement; search/categories/basic tools; ring drawing automatically opens Edit; Motion/Objects pages; ring plus freeze saved and restored after reload; library hiding/reopening and keyboard panel resizing; 1366×768 laptop no document overflow; 1024×768 focus/restore. 390×844 screenshot inspected only, not a mobile usability certification.
- Browser harness uses the real ProjectStudio/Studio, editor, player and local persistence; substitutes only the desktop file chooser/path reopening to supply local media. No footage uploaded to an external processing service. Native metadata probing is unavailable in this browser harness, so its 25fps default readout is not the clip's verified native frame rate (previously measured at 50fps).
- Screenshots reviewed: library, selected-ring appearance, laptop and focus mode. Browser run reported no page errors or same-origin failed HTTP responses.

## Not claimed / next step held
- No changes to source-video decoding, proxy policy, graphic materials, chroma key, motion evaluation or FFmpeg output. This step does not resolve or certify general frame ghosting or Metrica-level visualization quality.
- Installed Windows/WebView2 interaction and device performance need a rebuilt installer and a Windows device; no installer or GitHub sync was started. macOS remains deferred.
- Very narrow phone-size screens are not a supported Desktop Studio workspace. Existing movable tagging-board positions can still cover the picture by user choice; only initial placement changed.
- Step 3 (visualization/compositing quality) has not started.
