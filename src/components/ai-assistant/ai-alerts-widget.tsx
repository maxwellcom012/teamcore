import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Sparkles, ShieldAlert, AlertTriangle, ArrowRight } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listAiAlerts } from "@/lib/ai-assistant.functions";
import { CATEGORY_LABELS } from "@/lib/ai-assistant.shared";
import { usePermissions } from "@/hooks/use-permissions";

export function AiAlertsWidget() {
  const { hasPermission, isModuleActive } = usePermissions();
  const active = isModuleActive("ai_assistant");
  const canView = hasPermission("ai.view");

  const list = useServerFn(listAiAlerts);
  const { data } = useQuery({
    queryKey: ["ai-assistant", "widget"],
    queryFn: () => list({ data: { status: "open", limit: 5 } }),
    enabled: active && canView,
    staleTime: 30_000,
  });

  if (!active || !canView) return null;
  const alerts = data ?? [];
  const critical = alerts.filter((a) => a.severity === "critical").length;

  return (
    <Card className="border-primary/20">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-primary" />
          AI Assistant
          {critical > 0 && (
            <Badge variant="destructive" className="ml-1">
              {critical} critical
            </Badge>
          )}
        </CardTitle>
        <Button asChild size="sm" variant="ghost">
          <Link to="/ai-assistant">
            View all <ArrowRight className="ml-1 h-3 w-3" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent className="pt-0">
        {alerts.length === 0 ? (
          <p className="flex items-center justify-center gap-2 py-4 text-center text-sm text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            No open alerts. All systems nominal
          </p>

        ) : (
          <ul className="divide-y">
            {alerts.map((a) => {
              const Icon = a.severity === "critical" ? ShieldAlert : AlertTriangle;
              const color = a.severity === "critical" ? "text-red-600" : "text-amber-600";
              return (
                <li key={a.id} className="flex items-start gap-3 py-2.5">
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{a.title}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                        {CATEGORY_LABELS[a.category]}
                      </Badge>
                      <span>{new Date(a.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
