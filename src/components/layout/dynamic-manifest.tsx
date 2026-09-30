import { useEffect } from "react";
import { useClubBranding } from "@/hooks/use-club-branding";
import { usePermissions } from "@/hooks/use-permissions";

/**
 * Rewrites the PWA manifest and apple-touch-icon at runtime so the installed
 * app icon and name follow the current Club Settings (name + uploaded logo).
 */
export function DynamicManifest() {
  const { name, tagline, logoUrl } = useClubBranding();
  const { activeModules } = usePermissions();
  const modulesKey = activeModules.join(",");

  useEffect(() => {
    if (typeof document === "undefined") return;

    const shortName = (name || "Club").slice(0, 12);
    const iconUrl = logoUrl || "/icons/icon-512.png";
    const icon192 = logoUrl || "/icons/icon-192.png";
    const maskable192 = logoUrl || "/icons/icon-maskable-192.png";
    const maskable512 = logoUrl || "/icons/icon-maskable-512.png";

    const manifest = {
      id: "/",
      name: name || "Club",
      short_name: shortName,
      description: tagline || "Club Operations",
      start_url: "/?source=pwa",
      scope: "/",
      display: "standalone",
      display_override: ["standalone", "minimal-ui"],
      orientation: "portrait",
      background_color: "#0f1720",
      theme_color: "#0f1720",
      categories: ["sports", "productivity"],
      launch_handler: { client_mode: "focus-existing" },
      icons: [
        { src: icon192, sizes: "192x192", type: "image/png", purpose: "any" },
        { src: iconUrl, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: maskable192, sizes: "192x192", type: "image/png", purpose: "maskable" },
        { src: maskable512, sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      shortcuts: [
        {
          name: "Wellness",
          short_name: "Wellness",
          url: "/wellness/today",
          icons: [{ src: icon192, sizes: "192x192" }],
        },
        {
          name: "Training Load",
          short_name: "sRPE",
          url: "/training-load",
          icons: [{ src: icon192, sizes: "192x192" }],
        },
        {
          name: "My Correctives",
          short_name: "Correctives",
          url: "/my-correctives",
          icons: [{ src: icon192, sizes: "192x192" }],
        },
      ].filter((sc) => {
        const mod = sc.url.startsWith("/wellness")
          ? "wellness"
          : sc.url.startsWith("/training-load")
            ? "srpe"
            : "corrective";
        return modulesKey.split(",").includes(mod);
      }),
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
    apple.href = logoUrl || "/icons/apple-touch-icon-180.png";

    // Apple standalone title
    let title = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (!title) {
      title = document.createElement("meta");
      title.name = "apple-mobile-web-app-title";
      document.head.appendChild(title);
    }
    title.content = name || "Club";

    return () => {
      if (prev && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
    };
  }, [name, tagline, logoUrl, modulesKey]);

  return null;
}
