import type { QueryClient } from "@tanstack/react-query";
import {
  PersistQueryClientProvider,
  removeOldestQuery,
} from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { registerAppServiceWorker } from "@/lib/pwa";
import { startSessionKeepalive } from "@/lib/session-keepalive";
import { SplashScreen } from "@/components/layout/splash-screen";
import { RouteLoadingOverlay } from "@/components/layout/route-loading-overlay";
import { ThemeApplier } from "@/components/layout/theme-applier";
import { DynamicManifest } from "@/components/layout/dynamic-manifest";
import { InstallPrompt } from "@/components/layout/install-prompt";
import { startSyncEngine } from "@/lib/offline/sync-engine";
import { usePresenceHeartbeat } from "@/hooks/use-presence-heartbeat";

const queryPersister = createSyncStoragePersister({
  storage: typeof window === "undefined" ? undefined : window.localStorage,
  key: "SHABANA_FC_OFFLINE_QUERY_CACHE",
  throttleTime: 2_000,
  retry: removeOldestQuery,
});

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-pitch shadow-glow">
          <span className="font-display text-2xl font-bold text-primary-foreground">TC</span>
        </div>
        <h1 className="font-display text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Off the pitch</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error: rawError, reset }: { error: unknown; reset: () => void }) {
  const error = rawError instanceof Error ? rawError : new Error(String(rawError));
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#0f1720" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "format-detection", content: "telephone=no" },
      { name: "application-name", content: "SHABANA FC" },
      { name: "apple-mobile-web-app-title", content: "SHABANA FC" },
      { title: "SHABANA FC — Football Club Operations" },
      {
        name: "description",
        content:
          "SHABANA FC uses a professional football team management platform for players, attendance, wellness, corrective programs, and club operations.",
      },
      { name: "author", content: "SHABANA FC" },
      { property: "og:title", content: "SHABANA FC — Football Club Operations" },
      {
        property: "og:description",
        content:
          "SHABANA FC uses a professional football team management platform for players, attendance, wellness, corrective programs, and club operations.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "SHABANA FC — Football Club Operations" },
      {
        name: "twitter:description",
        content:
          "SHABANA FC uses a professional football team management platform for players, attendance, wellness, corrective programs, and club operations.",
      },
      {
        property: "og:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/77b87823-080b-4170-bf66-c5184dc5e6ea/id-preview-aff647df--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app-1783811040586.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/77b87823-080b-4170-bf66-c5184dc5e6ea/id-preview-aff647df--9ee47ffa-b83b-4a7c-a976-7623b44c102a.lovable.app-1783811040586.png",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/icons/apple-touch-icon-180.png" },
      { rel: "apple-touch-icon", sizes: "192x192", href: "/icons/icon-192.png" },
      { rel: "apple-touch-startup-image", href: "/icons/icon-512.png" },
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    let identity: string | null | undefined;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const nextIdentity = session?.user.id ?? null;
      if (
        event === "INITIAL_SESSION" ||
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && identity !== nextIdentity)
      ) {
        void queryClient.cancelQueries();
        queryClient.clear();
        void queryPersister.removeClient();
      }
      identity = nextIdentity;
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  useEffect(() => {
    void registerAppServiceWorker();
  }, []);

  useEffect(() => {
    return startSessionKeepalive();
  }, []);

  useEffect(() => {
    startSyncEngine(queryClient);
  }, [queryClient]);

  usePresenceHeartbeat();

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: queryPersister,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        buster: "shabana-fc-private-cache-v2",
        dehydrateOptions: { shouldDehydrateQuery: () => false },
      }}
    >
      <ThemeApplier />
      <DynamicManifest />
      <SplashScreen />
      <RouteLoadingOverlay />
      <Outlet />
      <InstallPrompt />
      <Toaster />
    </PersistQueryClientProvider>
  );
}
