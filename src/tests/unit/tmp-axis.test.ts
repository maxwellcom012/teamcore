import { describe, it } from "vitest";
import { reconstructSequences } from "@/lib/sequences";
const mk = (id:string,xs:number,ys:number,xe:number,ye:number,sec:number)=>({id,match_id:"m",period:"first_half",event_type:"pass",outcome:"successful",side:"own",player_id:"p"+id,x_start:xs,y_start:ys,x_end:xe,y_end:ye,minute:0,second:sec} as never);
const cfg={firstHalf:"btt",secondHalf:"btt",extraTimeFirst:"btt",extraTimeSecond:"btt"} as never;
describe("axis probe",()=>{it("logs",()=>{
const a=reconstructSequences({events:[mk("1",10,50,40,50,1),mk("2",40,50,75,50,3),mk("3",75,50,95,50,5)],orientation:cfg}).sequences[0]!;
const b=reconstructSequences({events:[mk("1",50,10,50,40,1),mk("2",50,40,50,75,3),mk("3",50,75,50,95,5)],orientation:cfg}).sequences[0]!;
for(const [k,s] of [["X",a],["Y",b]] as const) console.log(k, JSON.stringify({fin:s.metrics.finalThirdEntry,box:s.metrics.boxEntry,prog:s.metrics.progressiveActions,st:s.metrics.startThird,en:s.metrics.endThird}));
});});
