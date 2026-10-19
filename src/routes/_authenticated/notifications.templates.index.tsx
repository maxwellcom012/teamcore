import { useState } from 'react';
import { createFileRoute,Link,useNavigate } from '@tanstack/react-router';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { toast } from 'sonner';
import { FileText,Plus,Copy,Search } from 'lucide-react';
import { PageHeader } from '@/components/common/page-header';
import { LoadingRows } from '@/components/common/loading-state';
import { ErrorState } from '@/components/common/error-state';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';
import { qk } from '@/lib/query-keys';
import { listNotificationTemplates } from '@/lib/notifications.functions';
import { duplicateCommunicationTemplate,toggleCommunicationTemplate } from '@/lib/communications.functions';
import { COMMUNICATION_CATEGORIES,communicationCategory,communicationsHead } from '@/lib/communications.shared';
import { usePermissions } from '@/hooks/use-permissions';
export const Route=createFileRoute('/_authenticated/notifications/templates/')({head:()=>communicationsHead('Template Studio','Reusable club message templates and live notification previews.'),component:TemplatesPage});
function TemplatesPage(){
 const {hasPermission}=usePermissions();const canManage=hasPermission('notifications.manage');const navigate=useNavigate();const qc=useQueryClient();
 const [search,setSearch]=useState('');const [category,setCategory]=useState('All');const [status,setStatus]=useState<'all'|'active'|'inactive'>('all');const [busy,setBusy]=useState<string|null>(null);
 const q=useQuery({queryKey:qk.notifications.templates(),queryFn:()=>listNotificationTemplates({data:{}})});
 const duplicate=useServerFn(duplicateCommunicationTemplate),toggle=useServerFn(toggleCommunicationTemplate);
 const rows=(q.data??[]).filter(t=>(category==='All'||communicationCategory(t)===category)&&(status==='all'||t.is_active===(status==='active'))&&`${t.name} ${t.description??''} ${t.message_template}`.toLowerCase().includes(search.toLowerCase()));
 return <div className="space-y-6"><PageHeader eyebrow="Communications" title="Template Studio" actions={canManage?<Button asChild><Link to="/notifications/templates/new"><Plus className="mr-2 h-4 w-4"/>New template</Link></Button>:null}/>
 <div className="flex flex-wrap gap-3"><div className="relative min-w-0 flex-1 basis-56"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input aria-label="Search templates" className="pl-9" placeholder="Search templates" value={search} onChange={e=>setSearch(e.target.value)}/></div><Select value={category} onValueChange={setCategory}><SelectTrigger className="w-full sm:w-56" aria-label="Template category"><SelectValue/></SelectTrigger><SelectContent>{COMMUNICATION_CATEGORIES.map(c=><SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select><Select value={status} onValueChange={v=>setStatus(v as typeof status)}><SelectTrigger className="w-full sm:w-36" aria-label="Template status"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent></Select></div>
 {q.isPending?<LoadingRows rows={4}/>:q.error?<ErrorState message={q.error.message} reset={()=>q.refetch()}/>:!rows.length?<div className="py-12 text-center text-muted-foreground"><FileText className="mx-auto mb-3 h-8 w-8"/>No matching templates</div>:<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.map(t=><article key={t.id} className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5"><div className="mb-3 flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{communicationCategory(t)}</span><Badge variant={t.is_active?'default':'secondary'}>{t.is_active?'Active':'Inactive'}</Badge></div><Link to="/notifications/templates/$id" params={{id:t.id}} className="break-words text-lg font-semibold hover:text-primary">{t.name}</Link><h3 className="mt-4 break-words text-sm font-medium">{t.title_template}</h3><p className="mt-2 line-clamp-3 break-words text-sm text-muted-foreground">{t.message_template}</p><div className="mt-4 flex flex-wrap gap-1">{t.default_channels.map(c=><Badge key={c} variant="outline">{c==='inapp'?'Inbox':c==='push'?'Mobile push':c}</Badge>)}</div><div className="mt-auto flex items-center gap-2 border-t border-border pt-4 mt-5"><Button asChild variant="outline" size="sm"><Link to="/notifications/templates/$id" params={{id:t.id}}>Open studio</Link></Button>{canManage&&<><Button variant="ghost" size="icon" aria-label={`Duplicate ${t.name}`} title="Duplicate template" disabled={busy!==null} onClick={async()=>{setBusy(t.id);try{const r=await duplicate({data:{id:t.id}});await qc.invalidateQueries({queryKey:qk.notifications.all});navigate({to:'/notifications/templates/$id',params:{id:r.id}});}catch(e){toast.error(e instanceof Error?e.message:'Could not duplicate');}finally{setBusy(null);}}}><Copy className="h-4 w-4"/></Button><Switch className="ml-auto" aria-label={`Activate ${t.name}`} checked={t.is_active} disabled={busy!==null} onCheckedChange={async active=>{setBusy(t.id);try{await toggle({data:{id:t.id,active}});await qc.invalidateQueries({queryKey:qk.notifications.all});}catch(e){toast.error(e instanceof Error?e.message:'Could not update');}finally{setBusy(null);}}}/></>}</div></article>)}</div>}</div>;
}
