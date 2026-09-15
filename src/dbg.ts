import { reconstructSequences } from "@/lib/sequences";
const ev=(i:number,p:any)=>({id:`e${i}`,match_id:"m1",period:"first_half",minute:i,second:0,clock_ms:null,video_start_ms:null,event_type:"pass",outcome:"successful",side:"own",player_id:"p1",related_player_id:"p2",parent_event_id:null,tagged_at:`2026-04-01T15:0${i}:00Z`,created_at:`2026-04-01T15:0${i}:00Z`,deleted_at:null,...p});
const events=[ev(1,{x_start:50,y_start:10,x_end:50,y_end:40}),ev(2,{x_start:50,y_start:40,x_end:50,y_end:70,player_id:"p2"})];
const r=reconstructSequences({events:events as any,orientation:{firstHalf:"btt",secondHalf:"ttb"}});
console.log(JSON.stringify(r.sequences.map(s=>({n:s.event_count,m:s.metrics})),null,1));
console.log("ignored",r.ignoredEventIds);
