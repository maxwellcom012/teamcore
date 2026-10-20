import { useMutation,useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ShieldAlert, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { AlertDialog,AlertDialogContent,AlertDialogTitle,AlertDialogDescription } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { usePermissions } from '@/hooks/use-permissions';
import { useMyNotifications } from '@/hooks/use-live-notifications';
import { updateMyNotification } from '@/lib/communications.functions';
import { qk } from '@/lib/query-keys';
import type { MyNotification } from '@/lib/notifications.functions';

export function UrgentAlert() {
  const {profile}=usePermissions();
  const {items}=useMyNotifications(!!profile);
  const pending=items.filter(n=>n.priority==='urgent' && !n.acknowledged_at).sort((a,b)=>a.created_at.localeCompare(b.created_at));
  const alert=pending[0];
  const qc=useQueryClient(); const update=useServerFn(updateMyNotification);
  const acknowledge=useMutation({mutationFn:(id:string)=>update({data:{id,action:'acknowledge'}}),onSuccess:(_result,id)=>{const now=new Date().toISOString();qc.setQueryData<MyNotification[]>(qk.notifications.mine,prev=>prev?.map(n=>n.id===id?{...n,acknowledged_at:now,opened_at:n.opened_at||now}:n));void qc.invalidateQueries({queryKey:qk.notifications.all});},onError:(e:Error)=>toast.error(e.message)});
  if(!profile || !alert) return null;
  return <AlertDialog open><AlertDialogContent className="w-[calc(100%-2rem)] max-h-[85dvh] overflow-y-auto rounded-lg border-primary">
    <div className="flex items-center gap-3"><ShieldAlert className="h-8 w-8 text-destructive"/><Badge variant="destructive">High priority</Badge><span className="ml-auto text-xs text-muted-foreground">{pending.length} pending</span></div>
    <AlertDialogTitle className="break-words text-xl">{alert.title}</AlertDialogTitle>
    <AlertDialogDescription className="whitespace-pre-wrap break-words text-base text-foreground">{alert.message}</AlertDialogDescription>
    <div className="text-xs text-muted-foreground">{alert.sender_name || 'Club staff'} · {new Date(alert.created_at).toLocaleString()}</div>
    <Button disabled={acknowledge.isPending} onClick={()=>acknowledge.mutate(alert.id)}><CheckCheck className="mr-2 h-4 w-4"/>{acknowledge.isPending?'Confirming…':'Acknowledge'}</Button>
    {alert.actionHref && alert.actionHref !== '/notifications' && <Button variant="outline" disabled={acknowledge.isPending} onClick={async()=>{try {await acknowledge.mutateAsync(alert.id); window.location.assign(alert.actionHref ?? '/notifications');}catch{/* error shown by mutation */}}}>Acknowledge & open</Button>}
  </AlertDialogContent></AlertDialog>;
}