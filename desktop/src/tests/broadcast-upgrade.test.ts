import { describe, expect, it } from 'vitest';
import { createAnnotation, DEFAULT_STYLE, largeEnough, minimumPoints } from '../editor/tools';
import { groundArrowOutline, perspectiveRow, ringSegments } from '../editor/geometry';
import { pitchBand, refineMatte } from '../services/video/pitch-model';
const ctx={style:DEFAULT_STYLE,frame:20,count:0};
const p=[{x:.2,y:.3},{x:.5,y:.4},{x:.6,y:.7}];
describe('broadcast drawing contracts',()=>{
 it('creates ground graphics with editable geometry and keeps their frame scope',()=>{
  for(const kind of ['neon_ring','disc_ring','arrow_3d','zone_3d'] as const){
   const a=createAnnotation(kind,p,ctx)!;
   expect(a.kind).toBe(kind);expect(a.layer).toBe('ground');expect(a.startFrame).toBe(20);
   expect(JSON.parse(JSON.stringify(a))).toEqual(a);
  }
 });
 it('requires three clicked corners for a raised zone',()=>{
  expect(createAnnotation('zone_3d',p.slice(0,2),ctx)).toBeNull();
  expect(largeEnough('zone_3d',p.slice(0,2))).toBe(false);expect(minimumPoints('zone_3d')).toBe(3);
 });
 it('preserves ground-arrow endpoints under projection and separates ring segments',()=>{
  const end={x:200,y:120};const outline=groundArrowOutline({x:10,y:20},end,12,30,25,.5);
  expect(outline.some((v,i)=>i%2===0&&v===end.x&&outline[i+1]===end.y)).toBe(true);
  const segments=ringSegments(8,.24);expect(segments).toHaveLength(8);
  expect(segments[0]![1]).toBeLessThan(segments[1]![0]);
  expect(perspectiveRow(0,200,80,.6).width).toBeLessThan(perspectiveRow(1,200,80,.6).width);
 });
});
describe('player matte refinement',()=>{
 it('samples the large pitch band instead of partial green stands above it',()=>{
  const width=100,height=80,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const green=y>=30||x<50;data.set(green?[80,130,30,255]:[200,40,30,255],(y*width+x)*4);
  }
  expect(pitchBand({width,height,data})).toEqual([30,80]);
 });
 it('preserves touching uncertain player colours, but never a disconnected uncertain grass patch',()=>{
  const width=25,height=25,strong=new Float32Array(width*height),weak=new Float32Array(width*height);
  for(let y=8;y<=16;y++)for(let x=8;x<=16;x++)strong[y*width+x]=weak[y*width+x]=1;
  weak[12*width+17]=1;weak[12*width+18]=1;weak[2*width+2]=1;
  const a=refineMatte(strong,weak,width,height,{cleanup:1,tighten:0});
  expect(a[12*width+18]).toBe(1);expect(a[2*width+2]).toBe(0);expect(a[12*width+12]).toBe(1);
 });
 it('removes isolated strong specks, and edge tightening only shrinks the silhouette',()=>{
  const width=25,height=25,strong=new Float32Array(width*height),weak=new Float32Array(width*height);
  for(let y=8;y<=16;y++)for(let x=8;x<=16;x++)strong[y*width+x]=weak[y*width+x]=1;
  strong[2*width+2]=weak[2*width+2]=1;
  const base=refineMatte(strong,weak,width,height,{cleanup:1,tighten:0});
  const tight=refineMatte(strong,weak,width,height,{cleanup:1,tighten:1});
  expect(base[2*width+2]).toBe(0);expect(tight.reduce((a,b)=>a+b,0)).toBeLessThan(base.reduce((a,b)=>a+b,0));
  expect(tight.every((v,i)=>v<=base[i]!)).toBe(true);
 });
});
