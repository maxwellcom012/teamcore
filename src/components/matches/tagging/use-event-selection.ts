// Selection state of the tagging workspace, extracted unchanged from the
// workspace component: the hovered / selected event shared by the pitch
// overlay and the timeline, plus the id of the event whose data is currently
// loaded into the pending form (edit mode instead of create mode).
//
// Pure state container — no behaviour of its own, so the workspace keeps
// exactly the same flow.

import { useRef, useState } from "react";

export interface EventSelectionState {
  hoveredEventId: string | null;
  setHoveredEventId: (id: string | null) => void;
  selectedEventId: string | null;
  setSelectedEventId: (id: string | null) => void;
  editingEventId: string | null;
  setEditingEventId: (id: string | null) => void;
  /** Always mirrors `editingEventId` for callbacks that must not re-subscribe. */
  editingEventIdRef: React.MutableRefObject<string | null>;
}

export function useEventSelection(): EventSelectionState {
  const [hoveredEventId, setHoveredEventId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const editingEventIdRef = useRef<string | null>(null);
  editingEventIdRef.current = editingEventId;

  return {
    hoveredEventId,
    setHoveredEventId,
    selectedEventId,
    setSelectedEventId,
    editingEventId,
    setEditingEventId,
    editingEventIdRef,
  };
}
