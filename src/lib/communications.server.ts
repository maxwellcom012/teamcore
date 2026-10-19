import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { isVapidConfigured, sendWebPushNotification } from '@/lib/webpush';
import type { Recipient } from '@/lib/communications.shared';

export async function communicationDirectory(): Promise<Recipient[]> {
  const profiles: {id:string;display_name:string|null;full_name:string|null;status:string}[] = [];
  const players: {id:string;profile_id:string;primary_position:string|null;secondary_position:string|null;deleted_at:string|null}[] = [];
  const memberships: {user_id:string;role:{key:string}|null}[] = [];
  for (let offset = 0; ; offset += 500) {
    const res = await supabaseAdmin.from('profiles').select('id,display_name,full_name,status').eq('status','active').order('id').range(offset,offset+499);
    if (res.error) throw new Error(res.error.message);
    profiles.push(...(res.data ?? [])); if ((res.data?.length ?? 0) < 500) break;
  }
  for (let offset = 0; ; offset += 500) {
    const res = await supabaseAdmin.from('players').select('id,profile_id,primary_position,secondary_position,deleted_at').order('id').range(offset,offset+499);
    if (res.error) throw new Error(res.error.message);
    players.push(...(res.data ?? [])); if ((res.data?.length ?? 0) < 500) break;
  }
  for (let offset = 0; ; offset += 500) {
    const res = await supabaseAdmin.from('user_roles').select('user_id,role:roles(key)').order('user_id').range(offset,offset+499);
    if (res.error) throw new Error(res.error.message);
    memberships.push(...(res.data ?? [])); if ((res.data?.length ?? 0) < 500) break;
  }
  return profiles.flatMap(p => {
    const linked = players.filter(pl => pl.profile_id === p.id);
    const active = linked.find(pl => !pl.deleted_at);
    if (linked.length && !active) return [];
    return [{ id: p.id, name: p.display_name || p.full_name || 'Club member', playerId: active?.id ?? null, positions: [active?.primary_position,active?.secondary_position].filter((v): v is NonNullable<typeof v> => !!v), roles: memberships.filter(m => m.user_id === p.id).flatMap(m => m.role?.key ? [m.role.key] : []) }];
  }).sort((a,b) => a.name.localeCompare(b.name));
}

export async function pushCommunication(dispatchId: string) {
  // Atomic claim: retries cannot send the same dispatch twice.
  const {data: claim,error} = await supabaseAdmin.from('communication_dispatches').update({push_state:'sending'}).eq('id',dispatchId).eq('push_state','pending').select('id').maybeSingle();
  if(error) throw new Error(error.message);
  if(!claim) return;
  let sent=0,failed=0,devices=0;
  let state = 'complete';
  try {
    if(!isVapidConfigured()) state='unconfigured';
    else {
      const {data: alerts,error: alertError} = await supabaseAdmin.from('notifications').select('id,recipient_user_id,title,message,priority').eq('dispatch_id',dispatchId);
      if(alertError) throw new Error(alertError.message);
      const byUser = new Map((alerts ?? []).map(n => [n.recipient_user_id,n]));
      const ids = [...byUser.keys()];
      for(let i=0; i<ids.length;i+=100) {
        const {data: subs,error: subError} = await supabaseAdmin.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth').in('user_id',ids.slice(i,i+100)).is('deleted_at',null);
        if(subError) throw new Error(subError.message);
        devices += subs?.length ?? 0;
        const list=subs ?? [];
        for(let j=0;j<list.length;j+=10) await Promise.all(list.slice(j,j+10).map(async sub => {
          const n=byUser.get(sub.user_id); if(!n) return;
          const result = await sendWebPushNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth}},{title:n.title,body:n.message.slice(0,180),url:'/notifications',tag:`alert-${n.id}`,icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',push_id:n.id},{urgency:n.priority==='urgent'?'high':'normal',ttl:86400});
          if(result.ok) sent++; else failed++;
          if(result.gone) await supabaseAdmin.from('push_subscriptions').update({deleted_at:new Date().toISOString()}).eq('id',sub.id);
        }));
      }
    }
  } catch (error) { state='failed'; console.warn('[communications] push dispatch failed',error instanceof Error ? error.message : 'Unknown failure'); }
  const saved = await supabaseAdmin.from('communication_dispatches').update({push_state:state,push_sent:sent,push_failed:failed,push_devices:devices}).eq('id',dispatchId);
  if(saved.error) throw new Error(saved.error.message);
}