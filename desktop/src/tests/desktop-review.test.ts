import { describe, expect, it } from "vitest";
import { initialQuad, pitchView, metresBetween, toImage, DEFAULT_PITCH_SETUP } from "../editor/pitch-calibration";
import { loopPhase, loopPeriod, isLive, ringSpin, ripple, swell } from "../editor/materials";
import { createAnnotation, DEFAULT_STYLE } from "../editor/tools";
import { emptyScene } from "../editor/document";
import { runExport, type ExportDeps } from "../services/export/export-runner";
import { encoderCandidates, segmentArgs, type SegmentPlan } from "../services/export/native-export";

const ctx = { style: DEFAULT_STYLE, frame: 0, count: 0 };
const reading = (corners = initialQuad()) => ({ id:"read",frame:0,landmarks:DEFAULT_PITCH_SETUP.landmarks,corners,pitchLength:105,pitchWidth:68,wholeVideo:true });

describe("draggable pitch outline", () => {
  it("works for a goal on any edge of the screen without a click order", () => {
    for (const edge of ["left","right","top","bottom"] as const) {
      const c = reading(initialQuad(edge)); const view = pitchView(c)!;
      expect(view).not.toBeNull();
      expect(metresBetween(view,c.corners[0]!,c.corners[1]!)).toBeCloseTo(40.32,5);
      expect(metresBetween(view,c.corners[1]!,c.corners[2]!)).toBeCloseTo(16.5,5);
      expect(toImage(view,{x:0,y:0})!.x).toBeCloseTo((c.corners[0]!.x+c.corners[1]!.x)/2,1);
    }
  });
  it("allows each handle to move and rejects only a crossed or degenerate outline", () => {
    const c = reading(); const corners = c.corners.map((p,i) => i === 2 ? {x:p.x+0.08,y:p.y-0.04} : p);
    expect(pitchView({...c,corners})).not.toBeNull();
    expect(pitchView({...c,corners:[corners[0]!,corners[2]!,corners[1]!,corners[3]!]})).toBeNull();
    expect(pitchView({...c,corners:corners.map(()=>corners[0]!)})).toBeNull();
    // Previewing a handle never changes the saved reading.
    expect(c.corners).toEqual(initialQuad());
  });
});

describe("continuous graphics", () => {
  const ring = createAnnotation("neon_ring",[{x:.3,y:.4},{x:.5,y:.5}],ctx)!;
  it("new rings move by default; Pause fixes the phase and switching motion off removes it", () => {
    expect(isLive(ring)).toBe(true);
    expect(loopPhase(ring,.3)).not.toBe(loopPhase(ring,.8));
    expect(loopPhase(ring,.3)).toBe(loopPhase(ring,.3));
    expect(loopPhase({...ring,style:{...ring.style,live:false}},.3)).toBeNull();
  });
  it("every speed repeats seamlessly and the ring completes whole segment slots", () => {
    for (const speed of [.5,1,2]) {
      const a = {...ring,style:{...ring.style,liveSpeed:speed}};
      const period = loopPeriod([a]);
      expect(loopPhase(a,.21)).toBeCloseTo(loopPhase(a,period+.21)!,8);
    }
    expect(loopPeriod([ring,{...ring,style:{...ring.style,liveSpeed:.5}}])).toBe(4);
    const slot = Math.PI*2/8;
    expect(ringSpin(8,.2,1)/slot).toBeCloseTo(2,8);
    expect(ringSpin(1,0,.5)).toBe(0);
    expect(ripple(1).alpha).toBe(0);
    expect(swell(0)).toBeCloseTo(swell(1),8);
  });
  it("native export draws a short loop, never sixty seconds of frame captures", async () => {
    const writes: string[] = []; const calls: string[][] = []; const samples: number[] = [];
    const deps: ExportDeps = {
      runTool:async (tool,args)=>{ calls.push([...args]); return {code:0,stderr:"",stdout:tool === "ffprobe" ? JSON.stringify({streams:[{codec_type:"video",width:1920,height:1080,avg_frame_rate:"60/1"}]}) : ""}; },
      writeWorkFile:async n=>{writes.push(n);return "/cache/"+n;}, workPath:n=>"/cache/"+n,
      sceneFor:async()=>({scene:{...emptyScene("one"),annotations:[ring]},frameRate:60}),
      renderOverlay:async()=>{throw new Error("must use motion renderer");},
      renderMotion:async (_a,_p,clocks,receive)=>{ for (const [i,c] of clocks.entries()) { samples.push(c.time); await receive(new Uint8Array([i]),i); } },
      pitchTable:async()=>null,onProgress:()=>{},cancelled:()=>false,
    };
    await runExport([{fileName:"out.mp4",clips:[{id:"one",file:{path:"in.mp4",name:"in.mp4",sourceUrl:"",sizeBytes:1,modifiedAt:0},start:10,end:70,duration:70}]}],{frame:{width:1920,height:1080},frameRate:60,outputFor:()=>"/out.mp4",encoders:encoderCandidates("linux")},deps);
    expect(writes).toHaveLength(120);
    expect(samples[1]! - samples[0]!).toBeCloseTo(1 / 60);
    expect(samples[0]).toBe(10); expect(samples.at(-1)).toBeLessThan(12);
    const encode = calls.find(call => call.includes("-stream_loop") && call.includes("/cache/clip1-0-ground-%04d.png"));
    expect(encode).toBeDefined();
    expect(encode).toContain("/cache/clip1-0-ground-%04d.png");
  });
  it("FFmpeg starts motion at the overlay interval, then repeats it locally", () => {
    const plan:SegmentPlan={input:"in.mp4",start:10,duration:60,source:{width:1920,height:1080,frameRate:60,hasAudio:true},frame:{width:1920,height:1080},frameRate:60,overlays:[{path:"/cache/motion-%04d.png",from:3,to:20,layer:"ground",motionFps:15}],key:null,encoder:encoderCandidates("linux")[0]!,silenceIfMute:false,output:"/out.mp4"};
    const args=segmentArgs(plan);
    expect(args).toContain("-framerate");expect(args).toContain("15");expect(args).toContain("-stream_loop");
    expect(args[args.indexOf("-filter_complex")+1]).toContain("setpts=PTS+3.000/TB");
    expect(args[args.indexOf("-filter_complex")+1]).toContain("between(t,3.000,20.000)");
    expect(args).toContain("0:a:0");
    expect(args.lastIndexOf("-t")).toBeGreaterThan(args.indexOf("-filter_complex"));
    expect(args[args.lastIndexOf("-t")+1]).toBe("60.000");
  });
});
