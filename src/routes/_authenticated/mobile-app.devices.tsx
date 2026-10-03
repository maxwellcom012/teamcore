import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { formatDistanceToNow } from "date-fns";
import { Send, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { LoadingRows } from "@/components/common/loading-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { sendTestPushToSubscription } from "@/lib/push.functions";
import {
  listPushSubscriptionsForAdmin,
  removePushSubscription,
  type PushSubscriptionAdminRow,
} from "@/lib/push-subscriptions.functions";

import { qk } from "@/lib/query-keys";

export const Route = createFileRoute("/_authenticated/mobile-app/devices")({
  component: MobileAppDevicesPage,
  errorComponent: ({ error, reset }) => <ErrorState message={(error as Error).message} reset={reset} />,
});

function MobileAppDevicesPage() {
  const queryClient = useQueryClient();
  const list = useServerFn(listPushSubscriptionsForAdmin);
  const remove = useServerFn(removePushSubscription);
  const testOne = useServerFn(sendTestPushToSubscription);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: qk.pushSubscriptions.list(),
    queryFn: () => list(),
  });

  const removeMutation = useMutation({
    mutationFn: (subscriptionId: string) => remove({ data: { subscriptionId } }),
    onSuccess: () => {
      toast.success("Device removed");
      queryClient.invalidateQueries({ queryKey: qk.pushSubscriptions.all });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to remove device");
    },
  });

  const testMutation = useMutation({
    mutationFn: ({ id, variant }: { id: string; variant: "generic" | "wellness" }) =>
      testOne({
        data:
          variant === "wellness"
            ? {
                subscriptionId: id,
                title: "Daily wellness check-in",
                body: "Tap to complete today's wellness check-in.",
                url: "/wellness/today",
              }
            : { subscriptionId: id },
      }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("Test notification sent to device");
      } else if (res.gone) {
        toast.error(res.error ?? "Subscription no longer valid; removed.");
        queryClient.invalidateQueries({ queryKey: qk.pushSubscriptions.all });
      } else {
        toast.error(
          `[${res.statusCode ?? "?"}] ${res.error ?? "Push service rejected the notification."}`,
        );
      }
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to send test");
    },
  });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-display">Registered devices</CardTitle>
        <CardDescription>
          Devices that have registered for push notifications. Removing a device stops future
          notifications on that browser or installed app.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingRows rows={3} />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : "Failed to load devices"}
            reset={() => refetch()}
          />
        ) : !data || data.length === 0 ? (
          <EmptyState
            icon={Smartphone}
            title="No devices registered"
            description="Once push notifications are enabled and you allow them on a device, that device will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Last seen</TableHead>
                  <TableHead>Registered</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((row: PushSubscriptionAdminRow) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-xs">
                      <div className="font-medium">{row.device_name ?? "Unnamed device"}</div>
                      {row.user_agent && (
                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                          {row.user_agent}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      <div className="font-medium text-foreground">
                        {row.user_name ?? "Unknown user"}
                      </div>
                      {row.user_email && <div className="mt-0.5 text-xs">{row.user_email}</div>}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {row.device_type ?? "unknown"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatRelative(row.last_seen_at)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatRelative(row.created_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => testMutation.mutate({ id: row.id, variant: "generic" })}
                          disabled={testMutation.isPending}
                          title="Send a test push to this specific device"
                        >
                          <Send className="mr-1 h-4 w-4" />
                          Test
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => testMutation.mutate({ id: row.id, variant: "wellness" })}
                          disabled={testMutation.isPending}
                          title="Send a wellness reminder push to this device"
                        >
                          <Send className="mr-1 h-4 w-4" />
                          Wellness
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeMutation.mutate(row.id)}
                          disabled={removeMutation.isPending}
                        >
                          <Trash2 className="mr-1 h-4 w-4" />
                          Remove
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function formatRelative(iso: string): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return iso;
  }
}
