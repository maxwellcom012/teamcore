import { useQuery } from "@tanstack/react-query";
import { getSiteSettings } from "@/lib/settings.functions";
import { qk } from "@/lib/query-keys";

export type ClubBranding = {
  name: string;
  shortName: string;
  tagline: string;
  logoUrl: string;
};

const DEFAULTS: ClubBranding = {
  name: "TeamCore",
  shortName: "TC",
  tagline: "Club Operations",
  logoUrl: "",
};

export function useClubBranding(): ClubBranding {
  const { data } = useQuery({
    queryKey: qk.settings.site,
    queryFn: () => getSiteSettings(),
    staleTime: 60_000,
  });

  const read = (key: string): string | undefined => {
    const row = data?.find((s) => s.category === "club" && s.key === key);
    const v = row?.value;
    return typeof v === "string" && v.trim() ? v : undefined;
  };

  return {
    name: read("name") ?? DEFAULTS.name,
    shortName: read("short_name") ?? DEFAULTS.shortName,
    tagline: read("tagline") ?? DEFAULTS.tagline,
    logoUrl: read("logo_url") ?? DEFAULTS.logoUrl,
  };
}
