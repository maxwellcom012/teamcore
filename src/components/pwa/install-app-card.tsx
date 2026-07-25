import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, Smartphone } from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { readPwaStatus, subscribeInstallPrompt, triggerInstallPrompt } from "@/lib/pwa";
import { qk } from "@/lib/query-keys";
import { useClubBranding } from "@/hooks/use-club-branding";

export function InstallAppCard() {
  const { name } = useClubBranding();
  const { data: status, refetch } = useQuery({
    queryKey: qk.pwa.status(),
    queryFn: () => readPwaStatus(),
    staleTime: 10_000,
  });

  const [, setTick] = useState(0);
  useEffect(() => {
    const unsub = subscribeInstallPrompt(() => {
      setTick((n) => n + 1);
      refetch();
    });
    return () => {
      unsub();
    };
  }, [refetch]);

  const installed = status?.installed;
  const canPrompt = status?.installPromptAvailable;

  async function onInstall() {
    const outcome = await triggerInstallPrompt();
    if (outcome === "accepted") toast.success(`Installing ${name}…`);
    else if (outcome === "dismissed") toast.info("Install dismissed");
    else
      toast.info(
        "Install isn't available in this browser. Use your browser menu → 'Add to Home Screen'.",
      );
    refetch();
  }

  return (
    <Card className="shadow-card">
      <CardHeader className="flex flex-row items-start gap-3">
        <div className="rounded-md bg-muted p-2">
          <Smartphone className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="flex-1">
          <CardTitle className="font-display">Install app</CardTitle>
          <CardDescription>
            Install {name} on your phone or desktop for a full-screen, app-like experience.
          </CardDescription>
        </div>
        {installed ? (
          <Badge className="ml-auto bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="mr-1 h-3 w-3" /> Installed
          </Badge>
        ) : (
          <Badge variant="outline" className="ml-auto">
            Not installed
          </Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {installed ? (
          <p className="text-sm text-muted-foreground">
            You&rsquo;re running the installed app. Launch it from your home screen or app drawer.
          </p>
        ) : (
          <>
            <Button onClick={onInstall} disabled={!canPrompt} className="w-fit">
              <Download className="mr-2 h-4 w-4" />
              Install {name}
            </Button>
            {!canPrompt && (
              <p className="text-xs text-muted-foreground">
                Your browser hasn&rsquo;t offered an install prompt yet. On iOS, tap the Share
                button and choose &ldquo;Add to Home Screen&rdquo;. On Android/desktop Chrome, open
                the browser menu and choose &ldquo;Install app&rdquo;.
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
