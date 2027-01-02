import type { AnnotationScene } from "../core/contracts/telestration-engine";
import { describe, expect, it } from "vitest";
import { ease, cubicBezier } from "../core/motion/easing";
import { addEffect, addKey, cloneMotion, createEffect, duplicateKey, EMPTY_MOTION, patchKey, removeKey, restoreMotion, trackOf } from "../core/motion/model";
import { evaluateMotion, motionBehaviour, trackValue } from "../core/motion/evaluate";
import { BUILT_IN_PRESETS, deletePreset, EMPTY_PRESETS, motionFromPreset, restorePresets, savePreset, serializePresets } from "../core/motion/presets";
import { createMotionPreview } from "../editor/motion-preview";
import { add, createEditorStore, duplicate, emptyScene, expandGroups, group, paste, ungroup } from "../editor/document";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";
import { presented } from "../editor/timing";
import { poseAt, poseTransform, restoreSceneMotion, stretchBehaviour } from "../editor/motion";
import { ANNOTATION_LIBRARY, applyLibraryItem } from "../editor/library";
const ring = () => createAnnotation("ring", [{x:0.4,y:0.4},{x:0.5,y:0.5}],{style:DEFAULT_STYLE,frame:50,count:0})!;
const linear = { kind:"linear" } as const;
const effect = (type: Parameters<typeof createEffect>[0], patch = {}) => addEffect(undefined, createEffect(type, patch, () => "effect"));

describe("deterministic motion rules", () => {
  it("shares the rotated pixel centre and movement with the spotlight cutout", () => {
    const a = { ...ring(), box: { x: .2, y: .3, width: .1, height: .2, rotation: 90 } };
    const pose = { ...evaluateMotion(EMPTY_MOTION, 0), dx: .1, dy: -.05, scaleX: 1.2, scaleY: .8, rotation: 30 };
    const t = poseTransform(a, pose, 1280, 720);
    expect(t.offsetX).toBeCloseTo(184);
    expect(t.offsetY).toBeCloseTo(280);
    expect(t.x).toBeCloseTo(312);
    expect(t.y).toBeCloseTo(244);
    expect(t).toMatchObject({ scaleX: 1.2, scaleY: .8, rotation: 30 });
  });

  it("keeps a legacy static object unchanged", () => { const a=ring(); expect(poseAt(a,3,25)).toBeNull(); expect(restoreSceneMotion({...emptyScene("a"),annotations:[a]}).annotations[0]).toEqual(a); });
  it("pulses smoothly and symmetrically around the resting size", () => { const m=effect("pulse",{duration:2,intensity:1}); expect(evaluateMotion(m,0).scaleX).toBe(1); expect(evaluateMotion(m,1).scaleX).toBeCloseTo(1.3); expect(evaluateMotion(m,2).scaleX).toBe(1); expect(evaluateMotion(m,0.5)).toEqual(evaluateMotion(m,1.5)); });
  it("scales in at the configured intensity and duration", () => {const m=effect("scale_in",{duration:1,intensity:0.3,easing:linear}); expect(evaluateMotion(m,0).scaleX).toBeCloseTo(.7);expect(evaluateMotion(m,.5).scaleY).toBeCloseTo(.85);expect(evaluateMotion(m,1).scaleX).toBe(1);});
  it("fades in and holds its final value", () => {const m=effect("fade_in",{duration:1,easing:linear});expect(evaluateMotion(m,0).opacity).toBe(0);expect(evaluateMotion(m,.5).opacity).toBe(.5);expect(evaluateMotion(m,3).opacity).toBe(1);});
  it("draws on from 0 to 100 percent", () => {const m=effect("draw_on",{duration:2,easing:linear}); expect(evaluateMotion(m,0).progress).toBe(0);expect(evaluateMotion(m,1).progress).toBe(.5);expect(evaluateMotion(m,2).progress).toBe(1);});
  it("anchors fade-out before the graphic leaves, not at source start", () => { const m=effect("fade_out",{duration:1,easing:linear});expect(evaluateMotion(m,2,4).opacity).toBe(1);expect(evaluateMotion(m,3.5,4).opacity).toBe(.5);expect(evaluateMotion(m,4,4).opacity).toBe(0);expect(evaluateMotion(m,100,Infinity).opacity).toBe(1);});
  it("supports delayed, reverse and ping-pong motion", () => {const m=effect("move",{duration:1,delay:1,dx:.1,dy:.2,repeat:0,direction:"pingpong",easing:linear});expect(evaluateMotion(m,.5).dx).toBe(0);expect(evaluateMotion(m,1.5).dx).toBeCloseTo(.05);expect(evaluateMotion(m,2.5).dx).toBeCloseTo(.05);expect(evaluateMotion(m,3).dx).toBe(0);const r=effect("draw_on",{duration:1,direction:"reverse",easing:linear});expect(evaluateMotion(r,.25).progress).toBe(.75);});
  it("stops finite repeats and keeps their final pose", () => { const m=effect("move",{duration:1,repeat:2,dx:.2,easing:linear});expect(evaluateMotion(m,3).dx).toBe(.2);});
  it("is reproducible when times are visited out of order", () => {const m=effect("double_pulse");const a=evaluateMotion(m,.2);evaluateMotion(m,1000);expect(evaluateMotion(m,.2)).toEqual(a);});
  it("supports all easing curves and custom Bézier", () => {for(const kind of ["linear","easeIn","easeOut","easeInOut","smooth","bezier"] as const){expect(ease({kind},0)).toBe(0);expect(ease({kind},1)).toBe(1);}expect(ease({kind:"easeIn"},.5)).toBe(.125);expect(ease({kind:"easeOut"},.5)).toBe(.875);expect(cubicBezier(0,0,1,1,.3)).toBeCloseTo(.3);});
  it("classifies static, repeating and changing stretches for native export", () => {const m=effect("pulse",{duration:1.2});expect(motionBehaviour(m,0,6)).toBe(1.2);const f=effect("fade_in",{duration:1});expect(motionBehaviour(f,0,1)).toBe("changing");expect(motionBehaviour(f,2,3)).toBe("still");});
});
describe("persistent property keyframes", () => {
  it("interpolates scale from 70 to 110 percent", () => {let m=addKey(undefined,"scaleX",{t:0,value:70,easing:linear});m=addKey(m,"scaleX",{t:2,value:110});expect(evaluateMotion(m,1).scaleX).toBe(.9);expect(evaluateMotion(m,3).scaleX).toBe(1.1);});
  it("interpolates position, rotation, opacity, fill, stroke and drawing progress", () => {for(const property of ["x","y","rotation","opacity","fillOpacity","progress"] as const){let m=addKey(undefined,property,{t:0,value:0,easing:linear});m=addKey(m,property,{t:1,value:100});expect(trackValue(trackOf(m,property)!, .5)).toBe(50);}});
  it("interpolates colour and steps visibility", () => {let m=addKey(undefined,"color",{t:0,value:"#000000",easing:linear});m=addKey(m,"color",{t:1,value:"#ffffff"});m=addKey(m,"visible",{t:0,value:0});m=addKey(m,"visible",{t:1,value:1});expect(evaluateMotion(m,.5).color).toBe("#808080");expect(evaluateMotion(m,.5).visible).toBe(false);expect(evaluateMotion(m,1).visible).toBe(true);});
  it("edits, moves, copies and deletes keys without time collisions", () => {let m=addKey(undefined,"opacity",{t:0,value:0},()=>"a");m=addKey(m,"opacity",{t:1,value:100},()=>"b");m=patchKey(m,"opacity","a",{t:.2,value:10,easing:{kind:"easeOut"}});expect(trackOf(m,"opacity")!.keys[0]!.t).toBe(.2);expect(patchKey(m,"opacity","a",{t:1})).toBe(m);m=duplicateKey(m,"opacity","a",.5,()=>"c");expect(trackOf(m,"opacity")!.keys.map(k=>k.t)).toEqual([.2,.7,1]);m=removeKey(m,"opacity","c");expect(trackOf(m,"opacity")!.keys).toHaveLength(2);});
  it("saves/reopens keyframes and ignores unknown motion versions without losing graphics", () => {const a={...ring(),motion:addKey(undefined,"opacity",{t:0,value:50})};const scene=restoreSceneMotion(JSON.parse(JSON.stringify({...emptyScene("a"),annotations:[a]})));expect(scene.annotations[0]!.motion).toEqual(a.motion);expect(restoreMotion({version:9})).toBeUndefined();const old=restoreSceneMotion({...scene,annotations:[{...a,motion:{version:9}} as never]});expect(old.annotations[0]!.id).toBe(a.id);expect(old.annotations[0]!.motion).toBeUndefined();});
});
describe("presets, library, history and groups", () => {
  it("all built-in presets use reusable definitions with fresh ids",()=>{expect(BUILT_IN_PRESETS.length).toBeGreaterThan(20);for(const p of BUILT_IN_PRESETS){const m=motionFromPreset(p,()=>"copy");if(m)expect(m.effects.every(e=>e.id==="copy")).toBe(true);}});
  it("saves and removes user presets, never deletes defaults",()=>{const m=effect("pulse");const d=savePreset(EMPTY_PRESETS,{id:"user",name:"My pulse",category:"ring",motion:m});expect(restorePresets(serializePresets(d))).toEqual(d);expect(deletePreset(d,"ring-pulse")).toBe(d);expect(deletePreset(d,"user").presets).toHaveLength(0);});
  it("every offered library entry makes a real existing graphic",()=>{for(const entry of ANNOTATION_LIBRARY){const a=createAnnotation(entry.tool,[{x:.1,y:.1},{x:.2,y:.3},{x:.4,y:.4}],{style:DEFAULT_STYLE,frame:0,count:0});expect(a,entry.id).not.toBeNull();const made=applyLibraryItem(a!,entry,0);expect(made.name).toBe(`${entry.label} 1`);if(entry.presetId)expect(made.motion).toBeDefined();}});
  it("history restores the actual preset and key data",()=>{const a=ring();const store=createEditorStore({...emptyScene("a"),annotations:[a]});store.apply(s=>({...s,annotations:[{...a,motion:effect("pulse")}]}));store.undo();expect(store.get().scene.annotations[0]!.motion).toBeUndefined();store.redo();expect(store.get().scene.annotations[0]!.motion!.effects[0]!.type).toBe("pulse");});
  it("groups and ungroups without flattening object motion",()=>{const a={...ring(),motion:effect("pulse")},b={...ring(),id:"b"};let s: AnnotationScene={...emptyScene("a"),annotations:[a,b]};s=group([a.id,b.id],"g")(s);expect(expandGroups(s,[a.id])).toEqual([a.id,b.id]);s=ungroup([a.id])(s);expect(s.annotations[0]!.motion).toEqual(a.motion);expect(s.annotations.every(a=>!a.groupId)).toBe(true);});
  it("duplicates and pastes fresh identities, groups and animations",()=>{const a={...ring(),motion:effect("pulse"),groupId:"g"};const b={...a,id:"b"};const s={...emptyScene("a"),annotations:[a,b]};const d=duplicate([a.id,b.id]).change(s);expect(d.annotations[1]!.groupId).toBe(d.annotations[3]!.groupId);expect(d.annotations[1]!.groupId).not.toBe("g");const copied=paste([a,b],{startFrame:100}).change(emptyScene("a"));expect(copied.annotations[0]!.startFrame).toBe(100);expect(copied.annotations[0]!.motion!.effects[0]!.id).not.toBe(a.motion.effects[0]!.id);});
});
describe("frozen-frame clock and Pause Blocks",()=>{
  it("advances graphics independently using one clock and stops cleanly",()=>{let now=0, cb:()=>void=()=>{}, cancelled=0;const p=createMotionPreview({now:()=>now,request:f=>{cb=f;return 1;},cancel:()=>{cancelled++;}});p.play(10,2);now=500;cb();expect(p.get()!.time).toBe(10.5);p.seek(11);expect(p.get()!.running).toBe(false);p.stop();expect(p.get()).toBeNull();expect(cancelled).toBeGreaterThan(0);});
  it("evaluates the same pulse inside a frozen pause as normal presentation/export",()=>{const a={...ring(),endFrame:50,motion:effect("pulse",{duration:2,intensity:1})};const shown=presented(a,[{id:"p",frame:50,seconds:3}],25);expect(poseAt(shown,3,25)!.scaleX).toBeCloseTo(1.3);expect(stretchBehaviour([shown],2,5,25)).toBe(2);});
});

describe("explicit path movement",()=>{
 it("follows the analyst's path by arc length and persists it",()=>{let m=addKey(undefined,"pathProgress",{t:0,value:0,easing:linear});m=addKey(m,"pathProgress",{t:2,value:100});m={...m,path:[{x:0,y:0},{x:.2,y:0},{x:.2,y:.2}]};expect(evaluateMotion(m,1).dx).toBeCloseTo(.2);expect(evaluateMotion(m,1).dy).toBeCloseTo(0);expect(evaluateMotion(m,2).dy).toBeCloseTo(.2);expect(restoreMotion(JSON.parse(JSON.stringify(m)))!.path).toEqual(m.path);});
 it("creates a genuine closed freehand region",()=>{const entry=ANNOTATION_LIBRARY.find(e=>e.id==="freeform-area")!;const a=createAnnotation("pen",[{x:.1,y:.1},{x:.2,y:.3},{x:.4,y:.1}],{style:DEFAULT_STYLE,frame:0,count:0})!;const region=applyLibraryItem(a,entry,0);expect("closed" in region && region.closed).toBe(true);expect(region.style.fillOpacity).toBe(.2);});
});
