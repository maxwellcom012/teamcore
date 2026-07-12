import { useQuery } from "@tanstack/react-query";
import { getSiteSettings, getClubLogoUrl } from "@/lib/settings.functions";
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

const VALID_THEMES: ClubTheme[] = ["pitch", "midnight", "sunset", "ocean"];

export function useClubBranding(): ClubBranding {
  const { data } = useQuery({
    queryKey: qk.settings.site,
    queryFn: () => getSiteSettings(),
    staleTime: 60_000,
  });

  const { data: logoData } = useQuery({
    queryKey: [...qk.settings.site, "logo-url"],
    queryFn: () => getClubLogoUrl(),
    staleTime: 5 * 60_000,
  });

  const read = (key: string): string | undefined => {
    const row = data?.find((s) => s.category === "club" && s.key === key);
    const v = row?.value;
    return typeof v === "string" && v.trim() ? v : undefined;
  };

  const themeRaw = read("theme") as ClubTheme | undefined;
  const theme: ClubTheme = themeRaw && VALID_THEMES.includes(themeRaw) ? themeRaw : "pitch";

  return {
    name: read("name") ?? DEFAULTS.name,
    tagline: read("tagline") ?? DEFAULTS.tagline,
    logoUrl: logoData?.url ?? null,
    theme,
  };
}
