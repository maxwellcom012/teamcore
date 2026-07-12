import { useQuery } from "@tanstack/react-query";
import { getPublicBranding } from "@/lib/public-branding.functions";
import { qk } from "@/lib/query-keys";

export type ClubTheme = "pitch" | "midnight" | "sunset" | "ocean";

export type ClubBranding = {
  name: string;
  tagline: string;
  logoUrl: string | null;
  theme: ClubTheme;
};

const DEFAULTS: ClubBranding = {
  name: "TeamCore",
  tagline: "Club Operations",
  logoUrl: null,
  theme: "pitch",
};

const CACHE_KEY = "teamcore.branding.v1";

function readCache(): ClubBranding | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ClubBranding;
    if (parsed && typeof parsed.name === "string") return parsed;
  } catch {
    /* ignore */
  }
  return null;
}

function writeCache(b: ClubBranding) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(b));
  } catch {
    /* ignore */
  }
}

export function useClubBranding(): ClubBranding {
  const cached = readCache();
  const { data } = useQuery({
    queryKey: qk.settings.publicBranding,
    queryFn: async () => {
      const b = await getPublicBranding();
      writeCache(b);
      return b;
    },
    staleTime: 60_000,
    initialData: cached ?? undefined,
  });
  return data ?? cached ?? DEFAULTS;
}

/** True once branding has been loaded from server or localStorage cache. */
export function useClubBrandingReady(): boolean {
  const cached = readCache();
  const { data, isFetched } = useQuery({
    queryKey: qk.settings.publicBranding,
    queryFn: async () => {
      const b = await getPublicBranding();
      writeCache(b);
      return b;
    },
    staleTime: 60_000,
    initialData: cached ?? undefined,
  });
  return !!data || isFetched;
}
