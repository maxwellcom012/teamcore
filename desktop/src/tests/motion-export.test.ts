import { expect,it } from 'vitest';
import {runExport,type ExportDeps} from '../services/export/export-runner';
import {encoderCandidates} from '../services/export/native-export';
import {createAnnotation,DEFAULT_STYLE} from '../editor/tools';
import {emptyScene} from '../editor/document';
import {addKey} from '../core/motion/model';
it('exports property keyframes across a frozen Pause Block as sequential motion, not a still or a repeated cycle',async()=>{
 const a=createAnnotation('ring',[{x:.3,y:.3},{x:.4,y:.4}],{style:{...DEFAULT_STYLE,live:false,motionSeconds:0},frame:25,count:0})!;
 let motion=addKey(undefined,'scaleX',{t:0,value:70,easing:{kind:'linear'}});motion=addKey(motion,'scaleX',{t:2,value:110});
 const scene={...emptyScene('s'),pauses:[{id:'p',frame:25,seconds:2}],annotations:[{...a,endFrame:25,motion}]};
 const clocks:number[][]=[];const commands:string[][]=[];
 const deps:ExportDeps={runTool:async(tool,args)=>{commands.push([...args]);return {code:0,stderr:'',stdout:tool==='ffprobe'?JSON.stringify({streams:[{codec_type:'video',width:640,height:360,avg_frame_rate:'25/1'}]}):''}},writeWorkFile:async n=>'/cache/'+n,workPath:n=>'/cache/'+n,sceneFor:async()=>({scene,frameRate:25}),renderOverlay:async()=>new Uint8Array(),renderMotion:async(_a,_p,c,receive)=>{clocks.push(c.map(k=>k.time));for(let i=0;i<c.length;i++)await receive(new Uint8Array(),i)},pitchTable:async()=>null,onProgress:()=>{},cancelled:()=>false};
 await runExport([{fileName:'o.mp4',clips:[{id:'c',file:{path:'in.mp4',name:'in.mp4',sourceUrl:'url'},start:0,end:3,duration:3}]}],{frame:{width:640,height:360},encoders:encoderCandidates('unknown'),outputFor:()=>'/out.mp4'},deps);
 expect(clocks.some(c=>c.length===60&&c[0]===1&&c[c.length-1]!>2.9)).toBe(true);
 const held=commands.find(c=>c.some(x=>x.includes('trim=end_frame=1')))!;expect(held).toContain('-framerate');expect(held).not.toContain('-stream_loop');
});
