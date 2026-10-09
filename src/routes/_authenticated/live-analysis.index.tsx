import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { listPlayers } from "@/lib/players.functions";
import { qk } from "@/lib/query-keys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createLiveSession,
  deleteLiveSession,
  listLiveSessions,
} from "@/lib/live-analysis/live-analysis.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { useEffect, useState } from "react";
import {
  createLocalSession,
  deleteLocalSession,
  listLocalSessions,
  pendingCount,
  type LocalSession,
} from "@/lib/live-analysis/local-sessions";
import { syncDeviceSession } from "@/components/live-analysis/local-sync";

function online() {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

export const Route = createFileRoute("/_authenticated/live-analysis/")({
  head: () => ({
    meta: [
      { title: "Live Game Analysis | SHABANA FC" },
      {
        name: "description",
        content:
          "Standalone live tactical observation sessions: build-up sequences, pressing, channels and halftime summaries.",
      },
      { property: "og:title", content: "Live Game Analysis | SHABANA FC" },
      {
        property: "og:description",
        content: "Create and run live tactical observation sessions for SHABANA FC.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LiveAnalysisIndex,
});

const LIVE_KEY = ["live-analysis", "sessions"] as const;

function LiveAnalysisIndex() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const canTag = hasPermission("match_analysis.tag") || hasPermission("match_analysis.manage");

  const [opponent, setOpponent] = useState("");
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [competition, setCompetition] = useState("");

  const q = useQuery({ queryKey: LIVE_KEY, queryFn: () => listLiveSessions(), staleTime: 0 });
  const [localRows, setLocalRows] = useState<LocalSession[]>([]);
  const [syncing, setSyncing] = useState(false);
  const refreshLocal = () => setLocalRows(listLocalSessions());

  async function syncAll(silent = false) {
    if (!online() || syncing) return;
    const rows = listLocalSessions();
    if (rows.length === 0) return;
    setSyncing(true);
    let done = 0;
    for (const r of rows) {
      try {
        if (await syncDeviceSession(r.id)) done += 1;
      } catch (e) {
        if (!silent) toast.error(`Upload failed for vs ${r.session.opponent}: ${(e as Error).message}`);
      }
    }
    setSyncing(false);
    refreshLocal();
    if (done > 0) {
      toast.success(`${done} device session${done === 1 ? "" : "s"} uploaded to the cloud`);
      void qc.invalidateQueries({ queryKey: LIVE_KEY });
    }
  }

  const router = useRouter();
  // Warm the live workspace code + squad list so they open with no internet later.
  useEffect(() => {
    if (!online()) return;
    void router
      .preloadRoute({ to: "/live-analysis/$sessionId", params: { sessionId: "local-warmup" } })
      .catch(() => undefined);
    void qc
      .prefetchQuery({
        queryKey: qk.players.list({ status: "active" }),
        queryFn: () => listPlayers({ data: { status: "active", page: 1, pageSize: 200 } }),
      })
      .catch(() => undefined);
  }, [router, qc]);

  useEffect(() => {
    refreshLocal();
    void syncAll(true);
    const on = () => void syncAll(true);
    window.addEventListener("online", on);
    const t = setInterval(() => void syncAll(true), 30000);
    return () => {
      window.removeEventListener("online", on);
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function createOnDevice() {
    const s = createLocalSession({
      opponent,
      sessionDate,
      competition: competition.trim() || null,
    });
    setOpponent("");
    setCompetition("");
    toast.success("No internet — session created on this device");
    void navigate({ to: "/live-analysis/$sessionId", params: { sessionId: s.id } });
  }

  const createM = useMutation({
    mutationFn: () =>
      createLiveSession({
        data: {
          opponent,
          sessionDate,
          competition: competition.trim() || null,
        },
      }),
    onSuccess: (s) => {
      setOpponent("");
      setCompetition("");
      void qc.invalidateQueries({ queryKey: LIVE_KEY });
      void navigate({ to: "/live-analysis/$sessionId", params: { sessionId: s.id } });
    },
    onError: (e: Error) => {
      // Network failure while creating: fall back to a device session.
      if (!online() || /fetch|network|failed to fetch/i.test(e.message)) createOnDevice();
      else toast.error(e.message);
    },
  });

  const deleteM = useMutation({
    mutationFn: (id: string) => deleteLiveSession({ data: { id } }),
    onSuccess: () => {
      toast.success("Session deleted");
      void qc.invalidateQueries({ queryKey: LIVE_KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Live Tactical Observation"
        title="Live Game Analysis"
        description="An independent module with its own sessions — it never reads or writes match tagging data."
      />

      {canTag && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">New live session</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="opponent">Opponent</Label>
              <Input
                id="opponent"
                value={opponent}
                onChange={(e) => setOpponent(e.target.value)}
                placeholder="e.g. Kariobangi Sharks"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="competition">Competition (optional)</Label>
              <Input
                id="competition"
                value={competition}
                onChange={(e) => setCompetition(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button
                disabled={!opponent.trim() || createM.isPending}
                onClick={() => (online() ? createM.mutate() : createOnDevice())}
              >
                {online() ? "Create session" : "Create on this device"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {localRows.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm">Saved on this device (waiting to upload)</CardTitle>
            <Button size="sm" disabled={syncing || !online()} onClick={() => void syncAll()}>
              {syncing ? "Uploading…" : online() ? "Upload now" : "Offline"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {localRows.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">vs {s.session.opponent}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.session.session_date} · {s.events.length} events · {s.sequences.length}{" "}
                    build-ups · {pendingCount(s)} to upload
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">On device</Badge>
                  <Button asChild size="sm">
                    <Link to="/live-analysis/$sessionId" params={{ sessionId: s.id }}>
                      Open
                    </Link>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (confirm("Delete this device session? Tagged data not yet uploaded will be lost.")) {
                        deleteLocalSession(s.id);
                        refreshLocal();
                      }
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Sessions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {q.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">No live sessions yet.</p>
          )}
          {(q.data ?? []).map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  vs {s.opponent}
                  {s.competition ? ` · ${s.competition}` : ""}
                </p>
                <p className="text-xs text-muted-foreground">{s.session_date}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{s.status}</Badge>
                <Button asChild size="sm">
                  <Link to="/live-analysis/$sessionId" params={{ sessionId: s.id }}>
                    Open
                  </Link>
                </Button>
                {canTag && (
                  <Button size="sm" variant="ghost" onClick={() => deleteM.mutate(s.id)}>
                    Delete
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
