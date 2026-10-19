import { Bell, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useClubBranding } from '@/hooks/use-club-branding';

export function NotificationPreview({title,message,urgent=false}:{title:string;message:string;urgent?:boolean}) {
  const branding=useClubBranding();
  return <aside className="min-w-0 lg:sticky lg:top-5 lg:self-start">
    <div className="mx-auto w-full max-w-[310px] overflow-hidden rounded-[32px] border-4 border-sidebar bg-sidebar p-5 text-sidebar-foreground shadow-lg">
      <div className="mx-auto mb-8 h-1.5 w-16 rounded-full bg-sidebar-foreground/30" />
      <div className="text-center text-4xl font-medium tabular-nums">09:41</div>
      <div className="mb-8 mt-2 text-center text-xs text-sidebar-foreground/70">{branding.name}</div>
      <div className="rounded-lg bg-card p-4 text-card-foreground">
        <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground"><span className="flex items-center gap-2"><Bell className="h-4 w-4 text-primary" />{branding.name}</span><span>now</span></div>
        {urgent && <Badge variant="destructive" className="mb-2"><ShieldAlert className="mr-1 h-3 w-3" />High priority</Badge>}
        <h3 className="break-words text-sm font-semibold">{title || 'Notification title'}</h3>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{message || 'Your message'}</p>
      </div>
      <div className="mx-auto mt-16 h-1 w-20 rounded-full bg-sidebar-foreground/50" />
    </div>
  </aside>;
}