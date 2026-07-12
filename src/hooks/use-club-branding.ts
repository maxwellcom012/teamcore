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

export function useClubBranding(): ClubBranding {
  const { data } = useQuery({
    queryKey: qk.settings.publicBranding,
    queryFn: () => getPublicBranding(),
    staleTime: 60_000,
  });
  return data ?? DEFAULTS;
}
