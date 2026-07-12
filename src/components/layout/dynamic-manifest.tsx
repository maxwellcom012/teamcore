import { useEffect } from "react";
import { useClubBranding } from "@/hooks/use-club-branding";

/**
 * Rewrites the PWA manifest and apple-touch-icon at runtime so the installed
 * app icon and name follow the current Club Settings (name + uploaded logo).
 */
export function DynamicManifest() {
  const { name, tagline, logoUrl } = useClubBranding();

  useEffect(() => {
    if (typeof document === "undefined") return;

    const shortName = (name || "TeamCore").slice(0, 12);
    const iconUrl = logoUrl || "/icons/icon-512.png";
    const icon192 = logoUrl || "/icons/icon-192.png";

    const manifest = {
      id: "/",
      name: name || "TeamCore",
      short_name: shortName,
      description: tagline || "Club Operations",
      start_url: "/",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      background_color: "#0f1720",
      theme_color: "#0f1720",
      icons: [
        { src: icon192, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: iconUrl, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: icon192, sizes: "192x192", type: "image/png", purpose: "maskable" },
        { src: iconUrl, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    };

    const blob = new Blob([JSON.stringify(manifest)], { type: "application/manifest+json" });
    const url = URL.createObjectURL(blob);

    let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "manifest";
      document.head.appendChild(link);
    }
    const prev = link.href;
    link.href = url;

    // Apple touch icon
    let apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (!apple) {
      apple = document.createElement("link");
      apple.rel = "apple-touch-icon";
      document.head.appendChild(apple);
    }
    apple.href = icon192;

    // Apple standalone title
    let title = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (!title) {
      title = document.createElement("meta");
      title.name = "apple-mobile-web-app-title";
      document.head.appendChild(title);
    }
    title.content = name || "TeamCore";

    return () => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
    };
  }, [name, tagline, logoUrl]);

  return null;
}
