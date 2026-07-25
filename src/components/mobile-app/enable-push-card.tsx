import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, BellOff, CheckCircle2, Send, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isPwaInstalled, supportsPushNotifications, supportsServiceWorker } from "@/lib/pwa";
import { getPushConfig, getPushStatus, sendTestPush } from "@/lib/push.functions";
import { registerPushSubscription } from "@/lib/push-subscriptions.functions";
import { qk } from "@/lib/query-keys";
import { usePermissions } from "@/hooks/use-permissions";

type Perm = NotificationPermission | "unsupported";

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIPhoneOrIPad = /iPhone|iPad|iPod/i.test(ua);
  // iPadOS 13+ reports as Mac; detect by touch support.
  const isIPadOs =
    /Macintosh/i.test(ua) && typeof document !== "undefined" && "ontouchend" in document;
  return isIPhoneOrIPad || isIPadOs;
}

function detectDevice(): { deviceType: string; deviceName: string; userAgent: string } {
  const ua = navigator.userAgent;
  let deviceType = "desktop";
  if (/Android/i.test(ua)) deviceType = "android";
  else if (/iPhone|iPad|iPod/i.test(ua)) deviceType = "ios";
  else if (/Mobile/i.test(ua)) deviceType = "mobile";
  const nameMatch =
    ua
      .match(/\((?:[^)]+;\s*)?([^)]+)\)/)?.[1]
      ?.split(";")[0]
      ?.trim() ?? "";
  return { deviceType, deviceName: nameMatch || deviceType, userAgent: ua };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; ++i) output[i] = raw.charCodeAt(i);
  return output;
}

export function EnablePushCard() {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const canManage = hasPermission("notifications.manage");

  const [supported] = useState(() => supportsPushNotifications());
  const [permission, setPermission] = useState<Perm>(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported",
  );
  const [subscribed, setSubscribed] = useState<boolean | null>(null);

  const configQuery = useQuery({
    queryKey: qk.push.config(),
    queryFn: () => getPushConfig(),
    staleTime: 60_000,
  });
  const statusQuery = useQuery({
    queryKey: qk.push.status(),
    queryFn: () => getPushStatus(),
    staleTime: 10_000,
  });

  const register = useServerFn(registerPushSubscription);
  const testPush = useServerFn(sendTestPush);

  const registerSubscriptionWithServer = useCallback(
    async (sub: PushSubscription) => {
      const json = sub.toJSON();
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!p256dh || !auth) throw new Error("Missing subscription keys.");

      const device = detectDevice();
      await register({
        data: {
          endpoint: sub.endpoint,
          p256dh,
          auth,
          deviceType: device.deviceType,
          deviceName: device.deviceName,
          userAgent: device.userAgent,
        },
      });
    },
    [register],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!supported || !supportsServiceWorker()) {
        if (!cancelled) setSubscribed(false);
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        if (!cancelled) setSubscribed(Boolean(sub));
        if (sub) {
          await registerSubscriptionWithServer(sub);
          if (!cancelled) {
            queryClient.invalidateQueries({ queryKey: qk.push.all });
            queryClient.invalidateQueries({ queryKey: qk.pushSubscriptions.all });
          }
        }
      } catch {
        if (!cancelled) setSubscribed(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queryClient, registerSubscriptionWithServer, supported]);

  const enableMutation = useMutation({
    // Receives a permission promise that MUST have been created synchronously
    // inside the user's click handler. iOS Safari (16.4+) only honors
    // Notification.requestPermission() when it is called during the user
    // gesture; awaiting anything else first breaks the gesture and the
    // permission prompt is silently denied.
    mutationFn: async (permissionPromise: Promise<NotificationPermission>) => {
      if (!supported) throw new Error("This browser doesn't support push notifications.");
      const vapid = configQuery.data?.vapidPublicKey;
      if (!vapid) throw new Error("Server VAPID key isn't configured yet.");

      // On iOS the subscription is scoped per SW instance. The installed PWA
      // and Safari have DIFFERENT service worker registrations, so a Safari
      // subscription never fires when the installed app is closed. Refuse
      // to subscribe outside the standalone context on iOS.
      if (isIosDevice() && !isPwaInstalled()) {
        throw new Error(
          "On iPhone, open this app from the Home Screen icon first, then enable notifications from inside the installed app.",
        );
      }

      const perm = await permissionPromise;
      setPermission(perm);
      if (perm !== "granted") throw new Error("Notification permission was not granted.");

      let reg = await navigator.serviceWorker.getRegistration("/");
      if (!reg) {
        try {
          reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        } catch (e) {
          throw new Error(
            "Service worker could not be registered. Push notifications only work on the published app, not the preview.",
          );
        }
      }
      await navigator.serviceWorker.ready;

      // Always force a fresh subscription bound to THIS SW instance.
      // Reusing an old sub across contexts (Safari -> installed PWA) is the
      // most common reason iOS pushes never arrive when the app is closed.
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        try {
          await existing.unsubscribe();
        } catch {
          /* ignore */
        }
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid),
      });

      await registerSubscriptionWithServer(sub);
    },
    onSuccess: () => {
      toast.success("Notifications enabled on this device");
      setSubscribed(true);
      queryClient.invalidateQueries({ queryKey: qk.push.all });
      queryClient.invalidateQueries({ queryKey: qk.pushSubscriptions.all });
      queryClient.invalidateQueries({ queryKey: qk.pwa.all });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to enable notifications");
    },
  });

  // MUST run synchronously in the click handler so iOS Safari treats the
  // permission request as part of the user gesture.
  const handleEnableClick = () => {
    if (!supported) {
      toast.error("This browser doesn't support push notifications.");
      return;
    }
    if (!("Notification" in window)) {
      toast.error("Notifications API unavailable.");
      return;
    }
    try {
      // Fire synchronously — no awaits before this line.
      const permissionPromise = Promise.resolve(Notification.requestPermission());
      enableMutation.mutate(permissionPromise);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to request permission");
    }
  };

  const testMutation = useMutation({
    mutationFn: () => testPush({ data: {} }),
    onSuccess: (res) => {
      if (res.failed > 0 && res.errors && res.errors.length > 0) {
        toast.error(`Test failed on ${res.failed} device(s): ${res.errors[0]}`);
      } else {
        toast.success(
          `Test sent: ${res.sent} delivered, ${res.removed} removed, ${res.failed} failed`,
        );
      }
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to send test");
    },
  });

  const state = getStateLabel({
    supported,
    permission,
    subscribed,
    configured: configQuery.data?.configured ?? false,
    isIos: isIosDevice(),
    installed: isPwaInstalled(),
  });

  return (
    <Card className="shadow-card">
      <CardHeader className="flex flex-row items-start gap-3">
        <div className="rounded-md bg-muted p-2">
          {state.tone === "ok" ? (
            <Bell className="h-5 w-5 text-emerald-600" />
          ) : (
            <BellOff className="h-5 w-5 text-muted-foreground" />
          )}
        </div>
        <div className="flex-1">
          <CardTitle className="font-display">Enable notifications</CardTitle>
          <CardDescription>
            Turn on push notifications for this browser or installed app. Each device you enable
            appears in the Devices tab.
          </CardDescription>
        </div>
        <Badge variant={state.tone === "ok" ? "default" : "outline"} className="ml-auto">
          {state.tone === "ok" ? (
            <CheckCircle2 className="mr-1 h-3 w-3" />
          ) : (
            <XCircle className="mr-1 h-3 w-3" />
          )}
          {state.label}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{state.description}</p>
        {isIosDevice() && (
          <div className="rounded-md border border-border/60 bg-muted/40 p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">iPhone / iPad checklist</p>
            <ol className="list-decimal space-y-0.5 pl-4">
              <li>Add this app to your Home Screen (Share ▸ Add to Home Screen).</li>
              <li>Open the app from the new Home Screen icon — not Safari.</li>
              <li>Tap Enable notifications below and allow the prompt.</li>
              <li>
                In iOS Settings ▸ Notifications ▸ SHABANA FC, allow Banners, Sounds &amp; Badges.
              </li>
              <li>Make sure Focus / Do Not Disturb is off.</li>
            </ol>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={handleEnableClick}
            disabled={
              !supported ||
              !configQuery.data?.configured ||
              permission === "denied" ||
              enableMutation.isPending ||
              subscribed === true
            }
          >
            <Bell className="mr-2 h-4 w-4" />
            {subscribed ? "Notifications enabled" : "Enable notifications"}
          </Button>
          {canManage && (
            <Button
              variant="outline"
              onClick={() => testMutation.mutate()}
              disabled={
                testMutation.isPending ||
                !supported ||
                subscribed !== true ||
                (statusQuery.data?.deviceCount ?? 0) === 0
              }
            >
              <Send className="mr-2 h-4 w-4" />
              Send test notification
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Devices registered on this account: {statusQuery.data?.deviceCount ?? 0}
        </p>
      </CardContent>
    </Card>
  );
}

function getStateLabel(args: {
  supported: boolean;
  permission: Perm;
  subscribed: boolean | null;
  configured: boolean;
  isIos: boolean;
  installed: boolean;
}): { label: string; description: string; tone: "ok" | "warn" } {
  // iOS Safari only exposes Web Push inside an installed PWA on iOS 16.4+.
  // Show a targeted message so users know to Add to Home Screen first.
  if (args.isIos && !args.installed) {
    return {
      label: "Install required",
      description:
        "On iPhone and iPad, push notifications only work after you add this app to your Home Screen. In Safari, tap the Share button, choose 'Add to Home Screen', then open the app from the new icon and come back here.",
      tone: "warn",
    };
  }
  if (args.isIos && args.installed && !args.supported) {
    return {
      label: "Update iOS",
      description:
        "This installed app can't access notifications on your iOS version. Update to iOS 16.4 or later, then reopen the app from the Home Screen.",
      tone: "warn",
    };
  }
  if (!args.supported) {
    return {
      label: "Not supported",
      description:
        "This browser doesn't support Web Push. Use a recent version of Chrome, Edge, Firefox, or Samsung Internet, or install the app on Android.",
      tone: "warn",
    };
  }
  if (!args.configured) {
    return {
      label: "Server not configured",
      description: "VAPID keys aren't set on the server. Ask an administrator to configure them.",
      tone: "warn",
    };
  }
  if (args.permission === "denied") {
    return {
      label: "Permission blocked",
      description:
        "You blocked notifications for this site. Update site permissions in your browser to re-enable.",
      tone: "warn",
    };
  }
  if (args.subscribed) {
    return {
      label: "Subscribed",
      description: "This device is subscribed and will receive push notifications.",
      tone: "ok",
    };
  }
  if (args.permission === "granted") {
    return {
      label: "Not subscribed",
      description:
        "Permission is granted but this device isn't subscribed yet. Click Enable to subscribe.",
      tone: "warn",
    };
  }
  return {
    label: "Not enabled",
    description:
      "Click Enable to allow this device to receive push notifications from the club app.",
    tone: "warn",
  };
}
