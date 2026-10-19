import { useRef,useState } from 'react';
import { toast } from 'sonner';
import { useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';
import { NOTIFICATION_MODULE_KEYS,NOTIFICATION_TYPES,renderTemplate,type NotificationModuleKey,type NotificationType,type TemplateInput } from '@/lib/notifications.shared';
import { TEMPLATE_VARIABLES,templateVariables } from '@/lib/communications.shared';
import { sendCommunication } from '@/lib/communications.functions';
import { qk } from '@/lib/query-keys';
import { NotificationPreview } from './notification-preview';

type Props={initial:TemplateInput;submitLabel:string;onSubmit:(v:TemplateInput)=>Promise<void>;canManage:boolean};
export function TemplateForm({initial,submitLabel,onSubmit,canManage}:Props){
 const navigate=useNavigate(); const qc=useQueryClient(); const [value,setValue]=useState(initial); const [saving,setSaving]=useState(false); const [testing,setTesting]=useState(false);
 const textRef=useRef<HTMLTextAreaElement>(null); const [target,setTarget]=useState<'title_template'|'message_template'>('message_template');
 const callSend=useServerFn(sendCommunication);
 const [samples,setSamples]=useState<Record<string,string>>(()=>Object.fromEntries(TEMPLATE_VARIABLES.map(v=>[v.key,v.sample])));
 const set=<K extends keyof TemplateInput>(key:K,v:TemplateInput[K])=>setValue(prev=>({...prev,[key]:v}));
 const keys=templateVariables(value.title_template,value.message_template);
 const previewTitle=renderTemplate(value.title_template,samples),previewMessage=renderTemplate(value.message_template,samples);
 async function submit(e:React.FormEvent){e.preventDefault();if(!canManage)return;setSaving(true);try{await onSubmit({...value,key:value.key||`template_${crypto.randomUUID()}`,supported_variables:keys});}catch(e){toast.error(e instanceof Error?e.message:'Could not save template');}finally{setSaving(false);}}
 async function test(){setTesting(true);try{if(keys.some(k=>!samples[k]?.trim()))throw new Error('Enter every preview variable before testing');const r=await callSend({data:{requestKey:crypto.randomUUID(),recipientIds:[],title:previewTitle,message:previewMessage,priority:'standard',actionUrl:'/notifications',push:value.default_channels.includes('push'),audience:{mode:'individual'},test:true}});await qc.invalidateQueries({queryKey:qk.notifications.all});toast.success(`Test saved to your inbox · ${r.push_sent} push accepted`);}catch(e){toast.error(e instanceof Error?e.message:'Test failed');}finally{setTesting(false);}}
 function insert(key:string){const token=`{{${key}}}`;if(target==='message_template'&&textRef.current){const el=textRef.current;set('message_template',value.message_template.slice(0,el.selectionStart)+token+value.message_template.slice(el.selectionEnd));el.focus();}else set(target,value[target]+token);}
 return <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_310px]"><form onSubmit={submit} className="min-w-0 space-y-5">
  <div className="space-y-2"><Label htmlFor="name">Template name</Label><Input id="name" value={value.name} onChange={e=>set('name',e.target.value)} required disabled={!canManage}/></div>
  <div className="space-y-2"><Label htmlFor="description">Description</Label><Textarea id="description" rows={2} value={value.description??''} onChange={e=>set('description',e.target.value||null)} disabled={!canManage}/></div>
  <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>Message type</Label><Select value={value.type} onValueChange={v=>set('type',v as NotificationType)} disabled={!canManage}><SelectTrigger aria-label="Message type"><SelectValue/></SelectTrigger><SelectContent>{NOTIFICATION_TYPES.map(t=><SelectItem key={t} value={t}>{t.replaceAll('_',' ')}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Category module</Label><Select value={value.module_key??'none'} onValueChange={v=>set('module_key',v==='none'?null:v as NotificationModuleKey)} disabled={!canManage}><SelectTrigger aria-label="Category module"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Club & Administration</SelectItem>{NOTIFICATION_MODULE_KEYS.map(m=><SelectItem key={m} value={m}>{m.replaceAll('_',' ')}</SelectItem>)}</SelectContent></Select></div></div>
  <div className="space-y-2"><Label htmlFor="title_template">Notification title</Label><Input id="title_template" maxLength={160} value={value.title_template} onFocus={()=>setTarget('title_template')} onChange={e=>set('title_template',e.target.value)} required disabled={!canManage}/></div>
  <div className="space-y-2"><Label htmlFor="message_template">Message</Label><Textarea ref={textRef} id="message_template" maxLength={5000} rows={5} value={value.message_template} onFocus={()=>setTarget('message_template')} onChange={e=>set('message_template',e.target.value)} required disabled={!canManage}/></div>
  <div className="flex flex-wrap gap-2">{TEMPLATE_VARIABLES.map(v=><Button type="button" size="sm" variant="outline" key={v.key} onClick={()=>insert(v.key)} disabled={!canManage}><Plus className="mr-1 h-3 w-3"/>{v.label}</Button>)}</div>
  {keys.length>0&&<fieldset className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2"><legend className="text-sm font-medium">Preview values</legend>{keys.map(k=><div key={k} className="space-y-2"><Label htmlFor={`sample-${k}`}>{k.replaceAll('_',' ')}</Label><Input id={`sample-${k}`} value={samples[k]??''} onChange={e=>setSamples(prev=>({...prev,[k]:e.target.value}))}/></div>)}</fieldset>}
  <div className="flex flex-wrap gap-6"><div className="flex items-center gap-3"><Switch id="template-push" checked={value.default_channels.includes('push')} disabled={!canManage} onCheckedChange={checked=>set('default_channels',checked?[...new Set([...value.default_channels,'push' as const])]:value.default_channels.filter(c=>c!=='push'))}/><Label htmlFor="template-push">Mobile push</Label></div><div className="flex items-center gap-3"><Switch id="active" checked={value.is_active} onCheckedChange={v=>set('is_active',v)} disabled={!canManage}/><Label htmlFor="active">Active</Label></div></div>
  <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!canManage||saving}>{saving?'Saving…':submitLabel}</Button><Button type="button" variant="outline" disabled={!canManage||testing||!previewTitle||!previewMessage} onClick={()=>void test()}><FlaskConical className="mr-2 h-4 w-4"/>{testing?'Sending…':'Send test to me'}</Button><Button type="button" variant="ghost" onClick={()=>navigate({to:'/notifications/templates'})}>Cancel</Button></div>
 </form><NotificationPreview title={previewTitle} message={previewMessage}/></div>;
}
