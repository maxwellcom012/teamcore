// Club-wide Video Library settings, shared by the library UI and its settings
// page so both always offer exactly what the club allows.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getVideoLibrarySettings,
  updateVideoLibrarySettings,
  VIDEO_LIBRARY_SETTINGS_FALLBACK,
  type VideoLibrarySettings,
} from "@/lib/video-library-settings.functions";

export const videoLibrarySettingsKey = ["video-library-settings"] as const;

export function useVideoLibrarySettings() {
  const query = useQuery({
    queryKey: videoLibrarySettingsKey,
    queryFn: () => getVideoLibrarySettings(),
    staleTime: 60_000,
  });
  const settings: VideoLibrarySettings | null = query.data ?? null;
  return {
    ...query,
    settings,
    /** Effective values, falling back to the documented defaults. */
    effective: { ...VIDEO_LIBRARY_SETTINGS_FALLBACK, ...(settings ?? {}) },
  };
}

export function useVideoLibrarySettingsMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Omit<VideoLibrarySettings, "id" | "updated_at">>) =>
      updateVideoLibrarySettings({ data: patch }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: videoLibrarySettingsKey }),
  });
}
