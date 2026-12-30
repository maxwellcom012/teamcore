import { EMPTY_LIBRARY, type ClipLibrary } from "../../services/export/clip-library";
import { createTimelineDocument, syncTracks, type TimelineDocument } from "./model";

interface HistorySnapshot { readonly library: ClipLibrary; readonly document: TimelineDocument }
export interface TimelineStoreState extends HistorySnapshot {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly dirty: boolean;
  readonly revision: number;
  readonly lastAction: string;
}
export type LibraryUpdate = ClipLibrary | ((library: ClipLibrary) => ClipLibrary);
export type DocumentUpdate = TimelineDocument | ((document: TimelineDocument) => TimelineDocument);

/** External, non-React timeline document with real data snapshots for undo/redo. */
export function createTimelineStore(initial: ClipLibrary = EMPTY_LIBRARY) {
  let library = initial;
  let document = createTimelineDocument(initial);
  let past: HistorySnapshot[] = [];
  let future: HistorySnapshot[] = [];
  let dirty = false;
  let revision = 0;
  let lastAction = "";
  const listeners = new Set<() => void>();
  let state: TimelineStoreState = snapshot();

  function snapshot(): TimelineStoreState {
    return { library, document, canUndo: past.length > 0, canRedo: future.length > 0, dirty, revision, lastAction };
  }
  function emit() { state = snapshot(); listeners.forEach((listener) => listener()); }
  function commit(label: string, nextLibrary: ClipLibrary, nextDocument: TimelineDocument) {
    const synced = syncTracks(nextDocument, nextLibrary);
    if (synced === document && nextLibrary === library) return;
    past.push({ library, document });
    if (past.length > 100) past = past.slice(-100);
    future = [];
    library = nextLibrary;
    document = synced;
    dirty = true;
    revision += 1;
    lastAction = label;
    emit();
  }

  return {
    get: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    commitLibrary(label: string, update: LibraryUpdate) {
      const next = typeof update === "function" ? update(library) : update;
      if (next !== library) commit(label, next, document);
    },
    commitDocument(label: string, update: DocumentUpdate) {
      const next = typeof update === "function" ? update(document) : update;
      if (next !== document) commit(label, library, next);
    },
    load(nextLibrary: ClipLibrary, nextDocument?: TimelineDocument) {
      library = nextLibrary;
      document = syncTracks(nextDocument ?? createTimelineDocument(nextLibrary), nextLibrary);
      past = []; future = []; dirty = false; lastAction = "Project restored";
      revision += 1;
      emit();
    },
    undo() {
      const previous = past.pop();
      if (!previous) return;
      future.push({ library, document });
      library = previous.library; document = previous.document;
      dirty = true; revision += 1; lastAction = "Undo";
      emit();
    },
    redo() {
      const next = future.pop();
      if (!next) return;
      past.push({ library, document });
      library = next.library; document = next.document;
      dirty = true; revision += 1; lastAction = "Redo";
      emit();
    },
    markSaved(atRevision: number) {
      if (atRevision !== revision || !dirty) return;
      dirty = false;
      emit();
    },
  };
}
export type TimelineStore = ReturnType<typeof createTimelineStore>;
