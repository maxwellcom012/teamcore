import { useState } from "react";
import { ClipThumb } from "./clip-thumb";
import { formatClock } from "../core/video/timecode";
import { sequenceDuration } from "../services/export/sequence";
import type { ClipLibrary, LibraryClip } from "../services/export/clip-library";
import type { PerformanceManager } from "../services/performance/manager";
import { createPlaylist, movePlaylistClip, patchPlaylist, playlistClips, playlistFileName, removePlaylist, removePlaylistClip, setActivePlaylist, setPlaylistClips, type Playlist, type TimelineDocument } from "../core/timeline/model";

export interface PlaylistPlayback { readonly playlistId: string; readonly index: number }

/** Named playlist lane: all entries are real clip references, never display-name lookalikes. */
export function PlaylistLane({ performance, library, timeline, ticked, playback, disabled, onTimeline, onOpen, onPlay, onExport }: {
  performance: PerformanceManager;
  library: ClipLibrary;
  timeline: TimelineDocument;
  ticked: readonly LibraryClip[];
  playback: PlaylistPlayback | null;
  disabled: boolean;
  onTimeline: (update: TimelineDocument | ((document: TimelineDocument) => TimelineDocument), label?: string) => void;
  onOpen: (clip: LibraryClip) => void;
  onPlay: (playlistId: string, index?: number) => void;
  onExport: (playlistId: string) => void;
}) {
  const [name, setName] = useState("");
  const active = timeline.playlists.find((playlist) => playlist.id === timeline.activePlaylistId) ?? null;
  const clips = playlistClips(library, active);
  const create = () => {
    const id = crypto.randomUUID();
    onTimeline((doc) => createPlaylist(doc, { id, name: name.trim() || `Playlist ${doc.playlists.length + 1}`, clipIds: ticked.map((clip) => clip.id) }), "Create playlist");
    setName("");
  };
  const choose = (id: string) => onTimeline((doc) => setActivePlaylist(doc, id || null), "Select playlist");
  return <section className="playlist-lane" aria-label="Playlists">
    <div className="playlist-heading">
      <span className="lane-name">PLAYLISTS</span>
      <select aria-label="Active playlist" value={active?.id ?? ""} disabled={disabled} onChange={(event) => choose(event.target.value)}>
        <option value="">No playlist selected</option>
        {timeline.playlists.map((playlist) => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}
      </select>
      <input aria-label="New playlist name" placeholder="New playlist…" value={name} disabled={disabled} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); create(); } }} />
      <button type="button" disabled={disabled} onClick={create}>+ New</button>
      {active && <><button type="button" disabled={disabled || !ticked.length} title="Add the currently ticked clips in their export order" onClick={() => onTimeline((doc) => setPlaylistClips(doc, active.id, [...active.clipIds, ...ticked.map((clip) => clip.id)]), "Add clips to playlist")}>+ Ticked</button>
        <button type="button" className="primary" disabled={disabled || !clips.some((clip) => !clip.slide)} onClick={() => onPlay(active.id)}>{playback?.playlistId === active.id ? "Restart" : "Play"}</button>
        <button type="button" disabled={disabled || !clips.length} onClick={() => onExport(active.id)}>Export playlist</button>
        <button type="button" className="ghost" aria-label={`Delete playlist ${active.name}`} disabled={disabled} onClick={() => onTimeline((doc) => removePlaylist(doc, active.id), "Delete playlist")}>×</button></>}
    </div>
    {active && <div className="playlist-editor">
      <input aria-label="Playlist name" value={active.name} disabled={disabled} onChange={(event) => onTimeline((doc) => patchPlaylist(doc, active.id, { name: event.target.value }), "Rename playlist")} />
      <input aria-label="Playlist description" placeholder="Description…" value={active.description} disabled={disabled} onChange={(event) => onTimeline((doc) => patchPlaylist(doc, active.id, { description: event.target.value }), "Describe playlist")} />
      <label className="playlist-gap">Gap <input aria-label="Playlist gap seconds" type="number" min={0} max={10} step={0.5} value={active.gapSeconds} disabled={disabled} onChange={(event) => onTimeline((doc) => patchPlaylist(doc, active.id, { gapSeconds: Number(event.target.value) }), "Change playlist gap")} />s</label>
      <span className="muted">{clips.length} clips · {formatClock(sequenceDuration(clips))} · {playlistFileName(active)}</span>
    </div>}
    {active && <div className="playlist-clips">
      {clips.map((clip, index) => <div className={`playlist-clip ${playback?.playlistId === active.id && playback.index === index ? "playing" : ""}`} key={clip.id} data-context="clip" data-clip={clip.id}>
        <span className="playlist-number">{String(index + 1).padStart(2, "0")}</span>
        <ClipThumb performance={performance} clip={clip} />
        <button type="button" className="clip-jump" disabled={disabled} onClick={() => onOpen(clip)}><strong>{clip.name}</strong><small>{clip.slide ? "Title slide · export only" : `${clip.file.name} · ${formatClock(clip.start)} → ${formatClock(clip.end)}`}</small></button>
        <div className="clip-actions">
          <button type="button" aria-label={`Play playlist item ${index + 1}`} disabled={disabled || !!clip.slide} onClick={() => onPlay(active.id, index)}>▶</button>
          <button type="button" aria-label={`Move playlist item ${index + 1} earlier`} disabled={disabled || index === 0} onClick={() => onTimeline((doc) => movePlaylistClip(doc, active.id, clip.id, -1), "Reorder playlist")}>←</button>
          <button type="button" aria-label={`Move playlist item ${index + 1} later`} disabled={disabled || index === clips.length - 1} onClick={() => onTimeline((doc) => movePlaylistClip(doc, active.id, clip.id, 1), "Reorder playlist")}>→</button>
          <button type="button" aria-label={`Remove playlist item ${index + 1}`} disabled={disabled} onClick={() => onTimeline((doc) => removePlaylistClip(doc, active.id, clip.id), "Remove playlist clip")}>×</button>
        </div>
      </div>)}
      {!clips.length && <p className="sequence-empty">Create a playlist, tick clips, then choose + Ticked. Reorder items here before playing or exporting.</p>}
    </div>}
  </section>;
}
