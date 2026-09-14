// Shared data access for the Video Library. One query key family so the
// "Add to playlist" control and the library page can never disagree.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addPlaylistItems,
  createPlaylist,
  deleteClipExport,
  deletePlaylist,
  getPlaylistClips,
  listClipExports,
  listPlaylists,
  recordClipExport,
  removePlaylistItems,
  reorderPlaylistItems,
  updatePlaylist,
} from "@/lib/clip-playlists.functions";

export const playlistKeys = {
  all: ["clip-playlists"] as const,
  detail: (id: string) => ["clip-playlists", "detail", id] as const,
  exports: ["clip-exports"] as const,
};

export function usePlaylists() {
  return useQuery({
    queryKey: playlistKeys.all,
    queryFn: () => listPlaylists(),
    staleTime: 15_000,
  });
}

export function usePlaylistClips(id: string | null) {
  return useQuery({
    queryKey: playlistKeys.detail(id ?? "none"),
    queryFn: () => getPlaylistClips({ data: { id: id as string } }),
    enabled: !!id,
  });
}

export function useClipExports() {
  return useQuery({ queryKey: playlistKeys.exports, queryFn: () => listClipExports() });
}

export function usePlaylistMutations(playlistId?: string) {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: playlistKeys.all });
    if (playlistId) void qc.invalidateQueries({ queryKey: playlistKeys.detail(playlistId) });
  };

  return {
    create: useMutation({
      mutationFn: (vars: { name: string; description?: string | null }) =>
        createPlaylist({ data: vars }),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: (vars: {
        id: string;
        name?: string;
        description?: string | null;
        is_shared?: boolean;
      }) => updatePlaylist({ data: vars }),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (vars: { id: string }) => deletePlaylist({ data: vars }),
      onSuccess: invalidate,
    }),
    addItems: useMutation({
      mutationFn: (vars: {
        playlist_id: string;
        items: {
          kind?: "event" | "sequence";
          match_id: string;
          event_id?: string | null;
          sequence_id?: string | null;
          label?: string | null;
        }[];
      }) => addPlaylistItems({ data: vars }),
      onSuccess: invalidate,
    }),
    removeItems: useMutation({
      mutationFn: (vars: { ids: string[] }) => removePlaylistItems({ data: vars }),
      onSuccess: invalidate,
    }),
    reorder: useMutation({
      mutationFn: (vars: { playlist_id: string; ids: string[] }) =>
        reorderPlaylistItems({ data: vars }),
      onSuccess: invalidate,
    }),
    recordExport: useMutation({
      mutationFn: (vars: {
        playlist_id?: string | null;
        name: string;
        clip_count: number;
        ok_count: number;
        failed_count: number;
        size_bytes?: number | null;
        status: "completed" | "partial" | "failed";
      }) => recordClipExport({ data: vars }),
      onSuccess: () => void qc.invalidateQueries({ queryKey: playlistKeys.exports }),
    }),
    deleteExport: useMutation({
      mutationFn: (vars: { id: string }) => deleteClipExport({ data: vars }),
      onSuccess: () => void qc.invalidateQueries({ queryKey: playlistKeys.exports }),
    }),
  };
}
