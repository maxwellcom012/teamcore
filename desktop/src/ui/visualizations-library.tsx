import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ANNOTATION_LIBRARY, LIBRARY_CATEGORIES, type LibraryCategory, type LibraryItem } from "../editor/library";
import type { EditorStore } from "../editor/document";
import { TOOLS, type ToolId } from "../editor/tools";
import { StudioIcon } from "./studio-icon";

/** Presentation only: the same library entries and drawing tools used by the editor. */
export function VisualizationsLibrary({ template, tool, onLibrary, onTool, disabled }: {
  template: LibraryItem | null; tool: ToolId; onLibrary: (entry: LibraryItem) => void;
  onTool: (tool: ToolId) => void; disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<LibraryCategory | "All">("All");
  const search = query.trim().toLowerCase();
  const entries = ANNOTATION_LIBRARY.filter(entry => (!search || `${entry.label} ${entry.category} ${entry.hint}`.toLowerCase().includes(search)) && (category === "All" || category === entry.category));
  const active = template?.label ?? TOOLS.find(entry => entry.id === tool)?.label ?? "Select";
  return <section className="visual-library" aria-label="Visualizations library">
    <div className="library-intro"><strong>Visualizations</strong><span>Choose a graphic, then draw on the video.</span></div>
    <input type="search" aria-label="Search visualizations" placeholder="Search rings, arrows, text…" value={query} onChange={e => setQuery(e.target.value)} />
    <div className="library-categories" role="group" aria-label="Visualization categories">
      {(["All", ...LIBRARY_CATEGORIES] as const).map(value => <button type="button" key={value} aria-pressed={category === value} className={category === value ? "active" : ""} onClick={() => setCategory(value)}>{value}</button>)}
    </div>
    <div className="library-active" role="status"><StudioIcon name={tool} size={16} /><span>{active}</span><small>{disabled ? "Open a video to draw" : "Ready to draw"}</small></div>
    <details className="basic-drawing-tools"><summary>Basic drawing tools · {TOOLS.length}</summary><div className="basic-tool-grid">
      {TOOLS.map(entry => <button type="button" key={entry.id} disabled={disabled} aria-label={`Draw with ${entry.label}`} aria-pressed={!template && tool === entry.id} title={`${entry.label} (${entry.key.toUpperCase()})`} onClick={() => onTool(entry.id)}><StudioIcon name={entry.id} size={18} /><span>{entry.label}</span><kbd>{entry.key.toUpperCase()}</kbd></button>)}
    </div></details>
    <div className="library-results"><span>{entries.length} graphics</span>{search && <button type="button" className="ghost" onClick={() => setQuery("")}>Clear search</button>}</div>
    {!entries.length && <p className="hint">No matching graphics. Try another category or clear your search.</p>}
    {LIBRARY_CATEGORIES.map(group => {
      const items = entries.filter(entry => entry.category === group);
      return items.length ? <section key={group} className="library-family" aria-label={group}><h3>{group}</h3><div className="visualization-grid">
        {items.map(entry => <button type="button" key={entry.id} className={`visualization-tile ${template?.id === entry.id ? "active" : ""}`} disabled={disabled} aria-label={entry.label} aria-pressed={template?.id === entry.id} title={entry.hint} onClick={() => onLibrary(entry)}>
          <span className="visualization-glyph"><StudioIcon name={entry.tool} size={30} /></span><span>{entry.label}</span><small>{entry.presetId ? "Motion preset" : "Static graphic"}</small>
        </button>)}
      </div></section> : null;
    })}
  </section>;
}

/** Only selection changes reach this observer; playback never rerenders the Studio shell. */
export function GraphicSelectionObserver({ store, onSelect }: { store: EditorStore; onSelect: () => void }) {
  const selection = useSyncExternalStore(store.subscribe, () => store.get().selection.join("\u0000"), () => "");
  useEffect(() => { if (selection) onSelect(); }, [selection, onSelect]);
  return null;
}

/** Existing editors are separated into short task-oriented pages, not duplicated. */
export function GraphicInspectorSections({ appearance, motion, objects, freezes }: Record<"appearance" | "motion" | "objects" | "freezes", ReactNode>) {
  const [active, setActive] = useState<"appearance" | "motion" | "objects" | "freezes">("appearance");
  const names = { appearance: "Appearance", motion: "Motion", objects: "Objects", freezes: "Freeze frames" };
  const content = { appearance, motion, objects, freezes };
  return <><div className="inspector-pages" role="tablist" aria-label="Graphic properties sections">
    {(Object.keys(names) as Array<keyof typeof names>).map(key => <button type="button" key={key} role="tab" aria-selected={active === key} className={active === key ? "active" : ""} onClick={() => setActive(key)}>{names[key]}</button>)}
  </div><div role="tabpanel" aria-label={names[active]}>{content[active]}</div></>;
}
