export const COMMUNICATION_CATEGORIES = ["All", "Training & Load", "Wellness & Recovery", "Tactical & Video", "Club & Administration"] as const;
export function communicationCategory(n: { type: string; module_key?: string | null; actionHref?: string | null }) {
  if (n.actionHref?.startsWith('/video-library') || n.actionHref?.startsWith('/matches')) return "Tactical & Video";
  if (n.type.startsWith('wellness') || n.type.startsWith('corrective') || n.module_key === 'wellness' || n.module_key === 'corrective') return "Wellness & Recovery";
  if (n.type.startsWith('srpe') || ['srpe','training_load','attendance','gps'].includes(n.module_key ?? '')) return "Training & Load";
  return "Club & Administration";
}
export const TEMPLATE_VARIABLES = [
  { key: 'first_name', label: 'First name', sample: 'Alex' },
  { key: 'date', label: 'Date', sample: '19 October' },
  { key: 'session_name', label: 'Session', sample: 'Team training' },
  { key: 'deadline', label: 'Deadline', sample: '18:00' },
  { key: 'match_name', label: 'Match', sample: 'Match review' },
] as const;
export function templateVariables(title: string, message: string) {
  return [...new Set([...`${title} ${message}`.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map(m => m[1]))];
}
export function safeCommunicationLink(link: string | null | undefined): string | null {
  if (!link) return null;
  if (!/^\/[A-Za-z0-9/_?=&.%-]*$/.test(link) || link.startsWith('//') || /%5c|%2f|%00|\.\./i.test(link)) throw new Error('Choose a valid app link');
  if (!/^\/(notifications|video-library|matches|wellness\/today|training-load|my-correctives)(\/|\?|$)/.test(link)) throw new Error('Choose a supported app destination');
  return link;
}
export type AudienceMode = 'individual' | 'players' | 'staff' | 'all' | 'position' | 'role' | 'match';
export type Recipient = { id: string; name: string; playerId: string | null; positions: string[]; roles: string[] };
export type AlertInput = { requestKey: string; recipientIds: string[]; title: string; message: string; priority: 'standard' | 'urgent'; actionUrl: string | null; push: boolean; audience: { mode: AudienceMode; value?: string }; test?: boolean };
export function audienceRecipients(rows: Recipient[], mode: AudienceMode, value: string, individuals: string[], squad: string[] = []) {
  return [...new Set(rows.filter(r => mode === 'individual' ? individuals.includes(r.id) : mode === 'players' ? !!r.playerId : mode === 'staff' ? !r.playerId : mode === 'position' ? r.positions.some(p => positionGroup(p) === value) : mode === 'role' ? r.roles.includes(value) : mode === 'match' ? !!r.playerId && squad.includes(r.playerId) : mode === 'all').map(r => r.id))];
}
export function positionGroup(position: string) {
  if (position === 'GK') return 'Goalkeepers';
  if (['CB','LB','RB','LWB','RWB'].includes(position)) return 'Defenders';
  if (['DM','CDM','CM','AM','CAM','LM','RM'].includes(position)) return 'Midfielders';
  return ['LW','RW','CF','ST','SS'].includes(position) ? 'Attackers' : '';
}
export function validateAlert(input: AlertInput): AlertInput {
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(input.requestKey)) throw new Error('Invalid send request');
  if (!input.title?.trim() || input.title.length > 160 || !input.message?.trim() || input.message.length > 5000) throw new Error('Title (160 characters) and message (5000 characters) are required');
  if (!['standard','urgent'].includes(input.priority)) throw new Error('Invalid priority');
  const uuid = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
  if (!Array.isArray(input.recipientIds) || input.recipientIds.some(id=>typeof id!=='string'||!uuid.test(id))) throw new Error('Invalid recipients');
  const recipientIds=[...new Set(input.recipientIds)];
  if(recipientIds.length>1000) throw new Error('Invalid recipients');
  if (!input.audience || !['individual','players','staff','all','position','role','match'].includes(input.audience.mode)) throw new Error('Invalid audience');
  if (['position','role','match'].includes(input.audience.mode) && (typeof input.audience.value!=='string'||!input.audience.value.trim())) throw new Error('Choose an audience group');
  if (input.audience.mode==='position' && !['Goalkeepers','Defenders','Midfielders','Attackers'].includes(input.audience.value ?? '')) throw new Error('Invalid position group');
  if (input.audience.mode==='match' && !uuid.test(input.audience.value ?? '')) throw new Error('Invalid match');
  if(typeof input.push!=='boolean' || (input.test!==undefined && typeof input.test!=='boolean')) throw new Error('Invalid delivery options');
  return { ...input, recipientIds, title: input.title.trim(), message: input.message.trim(), actionUrl: safeCommunicationLink(input.actionUrl) };
}
export function communicationsHead(title: string, description: string) {
  return { meta: [{title: `${title} — SHABANA FC`}, {name: 'description', content: description}, {property:'og:title',content:`${title} — SHABANA FC`}, {property:'og:description',content:description}, {property:'og:type',content:'website'}, {name:'twitter:card',content:'summary'}] };
}