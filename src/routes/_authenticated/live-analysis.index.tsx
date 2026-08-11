import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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
    onError: (e: Error) => toast.error(e.message),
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
                onClick={() => createM.mutate()}
              >
                Create session
              </Button>
            </div>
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
