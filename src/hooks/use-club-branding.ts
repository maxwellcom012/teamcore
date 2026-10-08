import { useQuery } from "@tanstack/react-query";
import { getPublicBranding } from "@/lib/public-branding.functions";
import { qk } from "@/lib/query-keys";

export type ClubTheme = "pitch" | "midnight" | "sunset" | "ocean";

export type ClubBranding = {
  name: string;
  tagline: string;
  slogan: string;
  logoUrl: string | null;
  theme: ClubTheme;
};

const DEFAULTS: ClubBranding = {
  name: "Club",
  tagline: "",
  slogan: "TORE BOBE",
  logoUrl: null,
  theme: "pitch",
};

const CACHE_KEY = "teamcore.branding.v1";
// Cache never expires for display: it is shown instantly and refreshed in the background.

type CachedBranding = ClubBranding & { cachedAt?: number };

function readCache(): ClubBranding | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedBranding;
    if (!parsed || typeof parsed.name !== "string") return null;
    return {
      name: parsed.name,
      tagline: parsed.tagline,
      slogan: typeof parsed.slogan === "string" ? parsed.slogan : DEFAULTS.slogan,
      logoUrl: parsed.logoUrl,
      theme: parsed.theme,
    };
  } catch {
    /* ignore */
  }
  return null;
}

function writeCache(b: ClubBranding) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...b, cachedAt: Date.now() }));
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
    initialDataUpdatedAt: 0,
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
    initialDataUpdatedAt: 0,
  });
  return !!data || isFetched;
}
