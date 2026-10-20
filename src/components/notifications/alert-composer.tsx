import { useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Send, FlaskConical, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';
import { NotificationPreview } from './notification-preview';
import { getCommunicationAudience,getCommunicationSquad,sendCommunication } from '@/lib/communications.functions';
import { listNotificationTemplates } from '@/lib/notifications.functions';
import { audienceRecipients,templateVariables,type AudienceMode } from '@/lib/communications.shared';
import { renderTemplate } from '@/lib/notifications.shared';
import { qk } from '@/lib/query-keys';
import { usePermissions } from '@/hooks/use-permissions';

const MODES: {value:AudienceMode;label:string}[]=[{value:'individual',label:'Individuals'},{value:'players',label:'All players'},{value:'staff',label:'All staff'},{value:'position',label:'Position group'},{value:'role',label:'Role group'},{value:'match',label:'Match squad'},{value:'all',label:'All active accounts'}];
export function AlertComposer() {
  const {hasPermission,isModuleActive}=usePermissions(); const allowed=hasPermission('notifications.manage');
  const directory=useQuery({queryKey:['notifications','audience'],queryFn:()=>getCommunicationAudience(),enabled:allowed});
  const templates=useQuery({queryKey:qk.notifications.templates({status:'active'}),queryFn:()=>listNotificationTemplates({data:{status:'active'}}),enabled:allowed});
  const [mode,setMode]=useState<AudienceMode>('individual'); const [value,setValue]=useState(''); const [selected,setSelected]=useState<string[]>([]); const [search,setSearch]=useState('');
  const [title,setTitle]=useState(''); const [message,setMessage]=useState(''); const [priority,setPriority]=useState<'standard'|'urgent'>('standard'); const [push,setPush]=useState(true); const [action,setAction]=useState('/notifications'); const [link,setLink]=useState('');
  const [vars,setVars]=useState<Record<string,string>>({}); const [sending,setSending]=useState(false); const [result,setResult]=useState<Awaited<ReturnType<typeof sendCommunication>>|null>(null);
  const request=useRef<string|null>(null); const callSend=useServerFn(sendCommunication); const qc=useQueryClient();
  const squad=useQuery({queryKey:['notifications','squad',value],queryFn:()=>getCommunicationSquad({data:{matchId:value}}),enabled:allowed&&mode==='match'&&!!value});
  const rows=directory.data?.recipients ?? [];
  const ids=audienceRecipients(rows,mode,value,selected,squad.data ?? []);
  const keys=templateVariables(title,message);
  const displayTitle=renderTemplate(title,vars),displayMessage=renderTemplate(message,vars);
  const roles=[...new Set(rows.flatMap(r=>r.roles))];
  const send=async(test:boolean)=>{
    if(keys.some(k=>!vars[k]?.trim())) {toast.error('Complete every template variable');return;}
    if(!test && !ids.length){toast.error('Select at least one recipient');return;}
    setSending(true); try {
      request.current ??=crypto.randomUUID();
      const r=await callSend({data:{requestKey:request.current,recipientIds:ids,title:displayTitle,message:displayMessage,priority,actionUrl:action==='custom'?link:action,push,audience:{mode,value},test}});
      setResult(r); request.current=null; await qc.invalidateQueries({queryKey:qk.notifications.all});
      toast.success(`${test?'Test saved':'Alert saved'} in ${r.targeted} inbox${r.targeted===1?'':'es'}`);
    }catch(e){toast.error(e instanceof Error?e.message:'Could not send alert');}finally{setSending(false);}
  };
  if(!allowed) return <p className="text-muted-foreground">You do not have permission to send alerts.</p>;
  if(directory.error) return <p role="alert" className="text-destructive">{directory.error.message}</p>;
  return <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_310px]">
    <form className="flex min-w-0 flex-col gap-6" onSubmit={e=>{e.preventDefault();void send(false);}} onChange={()=>{request.current=null;setResult(null);}}>
      <section className="space-y-4"><h2 className="flex items-center gap-2 text-lg font-semibold"><Users className="h-5 w-5 text-primary"/>Recipients</h2>
        <Select value={mode} onValueChange={v=>{setMode(v as AudienceMode);setValue('');request.current=null;}}><SelectTrigger aria-label="Audience"><SelectValue/></SelectTrigger><SelectContent>{MODES.map(m=><SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent></Select>
        {mode==='individual'&&<><Input aria-label="Search recipients" placeholder="Search players or staff" value={search} onChange={e=>setSearch(e.target.value)}/><div className="max-h-56 overflow-y-auto divide-y divide-border rounded-lg border border-border">{rows.filter(r=>r.name.toLowerCase().includes(search.toLowerCase())).map(r=><label key={r.id} className="flex cursor-pointer items-center gap-3 p-3 text-sm"><Checkbox checked={selected.includes(r.id)} onCheckedChange={checked=>{setSelected(prev=>checked?[...prev,r.id]:prev.filter(id=>id!==r.id));request.current=null;}}/><span className="min-w-0 flex-1 break-words">{r.name}</span><span className="text-xs text-muted-foreground">{r.playerId?r.positions.join(' / ') || 'Player':r.roles.join(', ') || 'Staff'}</span></label>)}</div></>}
        {['position','role','match'].includes(mode)&&<Select value={value} onValueChange={v=>{setValue(v);request.current=null;}}><SelectTrigger aria-label="Audience group"><SelectValue placeholder="Choose a group"/></SelectTrigger><SelectContent>{mode==='position'?['Goalkeepers','Defenders','Midfielders','Attackers'].map(p=><SelectItem key={p} value={p}>{p}</SelectItem>):mode==='role'?roles.map(r=><SelectItem key={r} value={r}>{r.replaceAll('_',' ')}</SelectItem>):(directory.data?.matches ?? []).map(m=><SelectItem key={m.id} value={m.id}>{m.opponent_name} · {new Date(m.kickoff_at).toLocaleDateString()}</SelectItem>)}</SelectContent></Select>}
        {squad.error&&<p className="text-sm text-destructive">Unable to load the match squad.</p>}
        <p className="text-sm font-medium text-primary">{directory.isPending?'Loading recipients…':`${ids.length} recipient${ids.length===1?'':'s'}`}</p>
      </section>
      <section className="space-y-4 border-t border-border pt-5"><h2 className="text-lg font-semibold">Message</h2>
        <Select onValueChange={id=>{const t=templates.data?.find(t=>t.id===id);if(t){setTitle(t.title_template);setMessage(t.message_template);setPush(t.default_channels.includes('push'));setVars({});request.current=null;}}}><SelectTrigger aria-label="Use template"><SelectValue placeholder="Use a template (optional)"/></SelectTrigger><SelectContent>{(templates.data ?? []).map(t=><SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select>
        <div className="space-y-2"><Label htmlFor="alert-title">Title</Label><Input id="alert-title" required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></div>
        <div className="space-y-2"><Label htmlFor="alert-message">Message</Label><Textarea id="alert-message" required maxLength={5000} rows={5} value={message} onChange={e=>setMessage(e.target.value)}/></div>
        {keys.map(k=><div key={k} className="space-y-2"><Label htmlFor={`var-${k}`}>{k.replaceAll('_',' ')}</Label><Input id={`var-${k}`} required value={vars[k] ?? ''} onChange={e=>setVars(v=>({...v,[k]:e.target.value}))}/></div>)}
        <div className="space-y-2"><Label>Priority</Label><Select value={priority} onValueChange={v=>{setPriority(v as typeof priority);request.current=null;}}><SelectTrigger aria-label="Priority"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="standard">Standard · inbox</SelectItem><SelectItem value="urgent">Urgent · acknowledgment popup</SelectItem></SelectContent></Select></div>
        <div className="space-y-2"><Label>Open destination</Label><Select value={action} onValueChange={v=>{setAction(v);request.current=null;}}><SelectTrigger aria-label="Open destination"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="/notifications">Inbox</SelectItem><SelectItem value="/video-library">Video Library</SelectItem>{(directory.data?.playlists ?? []).map(p=><SelectItem key={p.id} value={`/video-library?playlist=${p.id}`}>Playlist · {p.name}</SelectItem>)}{(directory.data?.matches ?? []).map(m=><SelectItem key={m.id} value={`/matches/${m.id}`}>Match · {m.opponent_name}</SelectItem>)}{isModuleActive('wellness')&&<SelectItem value="/wellness/today">Wellness check-in</SelectItem>}<SelectItem value="custom">Specific app link</SelectItem></SelectContent></Select>{action==='custom'&&<Input aria-label="App link" placeholder="/matches/… or /video-library" value={link} onChange={e=>setLink(e.target.value)}/>}</div>
        <div className="flex items-center gap-3"><Switch id="send-push" checked={push} onCheckedChange={v=>{setPush(v);request.current=null;}}/><Label htmlFor="send-push">Send mobile / PWA push</Label></div>
      </section>
      <div className="flex flex-wrap gap-3"><Button type="submit" disabled={sending||directory.isPending||ids.length===0||squad.isFetching}><Send className="mr-2 h-4 w-4"/>{sending?'Sending…':`Send to ${ids.length}`}</Button><Button type="button" variant="outline" disabled={sending||!title.trim()||!message.trim()} onClick={()=>{request.current=null;void send(true);}}><FlaskConical className="mr-2 h-4 w-4"/>Send test to me</Button></div>
      {result&&<div role="status" className="border-l-2 border-primary pl-4 text-sm"><p>{result.targeted} inboxes saved · {result.push_sent} push requests accepted / {result.push_devices} subscribed devices · {result.push_failed} failed</p><p className="mt-1 text-muted-foreground">Push: {result.push_state.replaceAll('_',' ')}</p></div>}
    </form>
    <NotificationPreview title={displayTitle} message={displayMessage} urgent={priority==='urgent'}/>
  </div>;
}