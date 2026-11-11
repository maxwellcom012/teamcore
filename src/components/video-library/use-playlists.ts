// Shared data access for the Video Library. One query key family so the
// "Add to playlist" control and the library page can never disagree.

import { useEffect, useState } from "react";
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
  updateClipExport,
  updatePlaylist,
} from "@/lib/clip-playlists.functions";
import { deleteClipExports } from "@/lib/clip-playlists.functions";
import {
  exportJobSnapshots,
  resumeExportJobs,
  setExportReporter,
  subscribeExportJobs,
  type JobSnapshot,
} from "@/lib/video-library/export-queue";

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
  return useQuery({
    queryKey: playlistKeys.exports,
    queryFn: () => listClipExports(),
    refetchInterval: 15_000,
  });
}

/**
 * Live state of the on-device export queue. Mounting this also resumes any job
 * left unfinished when the app was last closed and keeps the server-side
 * Downloads row in step with what has actually been cut.
 */
export function useExportQueue() {
  const qc = useQueryClient();
  const [jobs, setJobs] = useState<Record<string, JobSnapshot>>(() => exportJobSnapshots());

  useEffect(() => {
    const unsubscribe = subscribeExportJobs(setJobs);
    let last = 0;
    setExportReporter((update) => {
      const finished = update.status !== "preparing";
      const now = Date.now();
      if (!finished && now - last < 5_000) return;
      last = now;
      void updateClipExport({
        data: {
          id: update.id,
          status:
            update.status === "ready"
              ? update.failed_count > 0
                ? "partial"
                : "completed"
              : update.status === "preparing"
                ? "preparing"
                : update.status,
          ready_count: update.ready_count,
          ok_count: update.ready_count,
          failed_count: update.failed_count,
          size_bytes: update.size_bytes,
        },
      })
        .then(() => {
          if (finished) void qc.invalidateQueries({ queryKey: playlistKeys.exports });
        })
        .catch(() => {
          /* progress reporting is best-effort */
        });
    });
    void resumeExportJobs();
    return () => {
      unsubscribe();
      setExportReporter(null);
    };
  }, [qc]);

  return jobs;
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
          in_offset_ms?: number | null;
          out_offset_ms?: number | null;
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
        ready_count?: number;
        size_bytes?: number | null;
        status: "preparing" | "completed" | "partial" | "failed" | "cancelled";
      }) => recordClipExport({ data: vars }),
      onSuccess: () => void qc.invalidateQueries({ queryKey: playlistKeys.exports }),
    }),
    deleteExport: useMutation({
      mutationFn: (vars: { id: string }) => deleteClipExport({ data: vars }),
      onSuccess: () => void qc.invalidateQueries({ queryKey: playlistKeys.exports }),
    }),
    deleteExports: useMutation({
      mutationFn: (vars: { ids: string[] }) => deleteClipExports({ data: vars }),
      onSuccess: () => void qc.invalidateQueries({ queryKey: playlistKeys.exports }),
    }),
  };
}
