import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { requirePermission, requireAnyPermission } from '@/lib/require-permission';
import { audienceRecipients,validateAlert,type AlertInput } from '@/lib/communications.shared';

export const getCommunicationAudience = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context}) => {
  await requirePermission(context.supabase,context.userId,'notifications.manage');
  const {communicationDirectory} = await import('@/lib/communications.server');
  const recipients = await communicationDirectory();
  const {data: playlists,error: playlistError}=await context.supabase.from('clip_playlists').select('id,name').order('name');
  if(playlistError) throw new Error(playlistError.message);
  // Match information is projected through caller RLS, never privileged.
  const {data: matches,error} = await context.supabase.from('matches').select('id,opponent_name,kickoff_at').is('deleted_at',null).order('kickoff_at',{ascending:false}).limit(100);
  if(error) throw new Error(error.message);
  return {recipients,matches:matches ?? [],playlists:playlists ?? []};
});
export const getCommunicationSquad = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).inputValidator((data:{matchId:string})=>data).handler(async ({data,context}) => {
  await requirePermission(context.supabase,context.userId,'notifications.manage');
  const {data: rows,error} = await context.supabase.from('match_squads').select('player_id').eq('match_id',data.matchId).is('deleted_at',null);
  if(error) throw new Error(error.message); return (rows ?? []).map(r=>r.player_id);
});
export const sendCommunication = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(validateAlert).handler(async ({data,context}) => {
  await requirePermission(context.supabase,context.userId,'notifications.manage');
  const {communicationDirectory,pushCommunication} = await import('@/lib/communications.server');
  const directory=await communicationDirectory();
  let squad: string[]=[];
  if(data.audience.mode==='match' && !data.test) {
    const result=await context.supabase.from('match_squads').select('player_id').eq('match_id',data.audience.value ?? '').is('deleted_at',null);
    if(result.error) throw new Error(result.error.message); squad=(result.data ?? []).map(r=>r.player_id);
  }
  const ids = data.test ? [context.userId] : audienceRecipients(directory,data.audience.mode,data.audience.value ?? '',data.recipientIds,squad);
  if(!ids.length) throw new Error('No active recipients match this audience');
  const {data: dispatchId,error} = await context.supabase.rpc('create_communication_dispatch',{_request_key:data.requestKey,_recipients:ids,_title:data.title,_message:data.message,_priority:data.priority,_action_url:data.actionUrl ?? '/notifications',_audience:data.test?{mode:'individual'}:data.audience,_push:data.push});
  if(error) throw new Error(error.message);
  if(data.push) await pushCommunication(dispatchId);
  const {data: dispatch,error: readError}=await context.supabase.from('communication_dispatches').select('*').eq('id',dispatchId).single();
  if(readError) throw new Error(readError.message);
  const count = await context.supabase.from('notifications').select('id',{count:'exact',head:true}).eq('dispatch_id',dispatchId);
  if(count.error) throw new Error(count.error.message);
  return {...dispatch,targeted:count.count ?? 0};
});
export const updateMyNotification = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data:{id:string;action:'read'|'acknowledge'|'star'|'archive'|'restore'})=>data).handler(async ({data,context})=>{
  const result=await context.supabase.rpc('update_my_notification',{_id:data.id,_action:data.action});
  if(result.error) throw new Error(result.error.message); return {ok:true};
});
export const listCommunicationReceipts = createServerFn({method:'GET'}).middleware([requireSupabaseAuth]).handler(async ({context})=>{
  await requireAnyPermission(context.supabase,context.userId,['notifications.view','notifications.manage']);
  const {data: dispatches,error}=await context.supabase.from('communication_dispatches').select('*').order('created_at',{ascending:false}).limit(50);
  if(error) throw new Error(error.message);
  const ids=(dispatches ?? []).map(d=>d.id);
  if(!ids.length) return [];
  const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
  const receipts: {id:string;dispatch_id:string|null;recipient_user_id:string;opened_at:string|null;acknowledged_at:string|null}[]=[];
  for(let offset=0;;offset+=500) {
    const r=await supabaseAdmin.from('notifications').select('id,dispatch_id,recipient_user_id,opened_at,acknowledged_at').in('dispatch_id',ids).order('id').range(offset,offset+499);
    if(r.error) throw new Error(r.error.message); receipts.push(...(r.data ?? [])); if((r.data?.length ?? 0)<500) break;
  }
  const profiles=await supabaseAdmin.from('profiles').select('id,full_name,display_name').in('id',[...new Set(receipts.map(r=>r.recipient_user_id))]);
  if(profiles.error) throw new Error(profiles.error.message);
  const names=new Map((profiles.data ?? []).map(p=>[p.id,p.display_name || p.full_name || 'Club member']));
  return (dispatches ?? []).map(d=>({...d,receipts:receipts.filter(r=>r.dispatch_id===d.id).map(r=>({...r,name:names.get(r.recipient_user_id) ?? 'Club member'}))}));
});
export const duplicateCommunicationTemplate = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data:{id:string})=>data).handler(async ({data,context})=>{
  await requirePermission(context.supabase,context.userId,'notifications.manage');
  const {data: source,error}=await context.supabase.from('notification_templates').select('*').eq('id',data.id).single();
  if(error) throw new Error(error.message);
  const {data: copy,error: copyError}=await context.supabase.from('notification_templates').insert({key:`${source.key}_copy_${crypto.randomUUID()}`,name:`${source.name} (copy)`,description:source.description,type:source.type,module_key:source.module_key,title_template:source.title_template,message_template:source.message_template,default_channels:source.default_channels,supported_variables:source.supported_variables,is_active:false,created_by:context.userId,updated_by:context.userId}).select('id').single();
  if(copyError) throw new Error(copyError.message); return copy;
});
export const toggleCommunicationTemplate = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((data:{id:string;active:boolean})=>data).handler(async ({data,context})=>{
  await requirePermission(context.supabase,context.userId,'notifications.manage');
  const r=await context.supabase.from('notification_templates').update({is_active:data.active,updated_by:context.userId}).eq('id',data.id).select('id').single();
  if(r.error) throw new Error(r.error.message); return r.data;
});