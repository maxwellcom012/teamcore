import { reconstructSequences } from "/dev-server/src/lib/sequences/index.ts";
const mk = (id:string,xs:number,ys:number,xe:number,ye:number,sec:number)=>({id,match_id:"m",period:"first_half",event_type:"pass",outcome:"successful",side:"own",player_id:"p"+id,x_start:xs,y_start:ys,x_end:xe,y_end:ye,minute:0,second:sec} as never);
const cfg={firstHalf:"btt",secondHalf:"btt",extraTimeFirst:"btt",extraTimeSecond:"btt"} as never;
// progression along x (attack toward x=100), width constant
const a = reconstructSequences({events:[mk("1",10,50,40,50,1),mk("2",40,50,75,50,3),mk("3",75,50,95,50,5)],orientation:cfg}).sequences[0];
console.log("x-axis attack:", JSON.stringify({fin:a.metrics.finalThirdEntry,box:a.metrics.boxEntry,prog:a.metrics.progressiveActions,startThird:a.metrics.startThird,endThird:a.metrics.endThird}));
// progression along y
const b = reconstructSequences({events:[mk("1",50,10,50,40,1),mk("2",50,40,50,75,3),mk("3",50,75,50,95,5)],orientation:cfg}).sequences[0];
console.log("y-axis attack:", JSON.stringify({fin:b.metrics.finalThirdEntry,box:b.metrics.boxEntry,prog:b.metrics.progressiveActions,startThird:b.metrics.startThird,endThird:b.metrics.endThird}));
