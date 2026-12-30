import { describe, expect, it } from 'vitest';
import { defaultBoard, startTag, finishTag, patchButton, addButton, restoreBoard } from '../services/tagging/board';
import { EMPTY_LIBRARY, retimeClip, addClip, restoreLibrary } from '../services/export/clip-library';
import { encoderCandidates, fitPicture, overlayIntervals, segmentArgs, progressSeconds, concatList, type SegmentPlan } from '../services/export/native-export';
import { emptyScene } from '../editor/document';
import { createAnnotation, DEFAULT_STYLE } from '../editor/tools';
import { runExport, type ExportDeps } from '../services/export/export-runner';
const file = {path:'match.mp4',name:'match.mp4',sourceUrl:'url',sizeBytes:55,modifiedAt:30};
describe('tagging rules',()=>{
  const board=defaultBoard(EMPTY_LIBRARY.folders);
  const button=board.buttons[0]!;
  it('records a clip from the press to the release in the button folder',()=>{
    const tag=startTag(button,191);
    expect(tag.start).toBe(191);
    expect(finishTag(tag,button,201,300)).toEqual({start:191,end:201});
    const lib=addClip(EMPTY_LIBRARY,{id:'a',file,...finishTag(tag,button,201,300)!,duration:300,folderId:button.folderId});
    expect(lib.clips[0]?.folderId).toBe('build-up');
  });
  it('applies lead and lag and clamps to the video bounds',()=>{
    const b={...button,lead:5,lag:3};
    expect(finishTag(startTag(b,2),b,8,10)).toEqual({start:0,end:10});
    expect(finishTag(startTag(button,2),button,2,10)).toBeNull();
  });
  it('retains custom position, size and colours across save/load',()=>{
    const custom=patchButton(board,button.id,{x:60,y:100,w:200,h:80,color:'#ffffff'});
    expect(restoreBoard(JSON.stringify(custom),EMPTY_LIBRARY.folders)).toEqual(custom);
    expect(addButton(custom,{id:'new',label:'Event',folderId:'new'}).buttons).toHaveLength(board.buttons.length+1);
  });
  it('retimes valid saved clips and preserves source identity on restore',()=>{
    const lib=addClip(EMPTY_LIBRARY,{id:'a',file,start:1,end:9,duration:20,folderId:'build-up'});
    expect(retimeClip(lib,'a',{start:3}).clips[0]?.start).toBe(3);
    expect(()=>retimeClip(lib,'a',{start:15})).toThrow();
    expect(restoreLibrary(JSON.stringify(lib)).clips[0]?.file).toEqual(file);
  });
});
describe('native export',()=>{
  const enc=encoderCandidates('unknown')[0]!;
  const plan:SegmentPlan={input:'match.mp4',start:191,duration:10,source:{width:1920,height:1080,frameRate:50,hasAudio:true},frame:{width:1920,height:1080},frameRate:60,overlays:[],key:null,encoder:enc,silenceIfMute:false,output:'out.mp4'};
  it('seeks once before decoding, and encodes video with its audio in one pass',()=>{
    const args=segmentArgs(plan);
    expect(args.indexOf('-ss')).toBeLessThan(args.indexOf('-i'));
    expect(args[args.indexOf('-t')+1]).toBe('10.000');
    expect(args).toContain('0:a:0');expect(args.filter(a=>a==='libx264')).toHaveLength(1);
    expect(args[args.indexOf('-filter_complex')+1]).toContain('fps=60');
  });
  it('fits the whole video and matches overlay visibility exactly',()=>{
    expect(fitPicture({width:800,height:600},{width:1920,height:1080})).toEqual({width:1440,height:1080,x:240,y:0});
    const a=createAnnotation('text',[{x:.2,y:.2}],{style:{...DEFAULT_STYLE,motionSeconds:0},frame:250,count:0})!;
    const scene={...emptyScene('a'),annotations:[{...a,endFrame:299}]};
    expect(overlayIntervals(scene,8,14,25).map(i=>[i.from,i.to])).toEqual([[2,4]]);
  });
  it('uses the pitch mask only under ground drawings and leaves the original picture unchanged elsewhere',()=>{
    const args=segmentArgs({...plan,overlays:[{path:'ground.png',from:2,to:4,layer:'ground'}],key:{tablePath:'lut.rgb',tableSide:512,cleanup:1,tighten:0,despill:0.5,ramp:[.34,.62]}});
    const graph=args[args.indexOf('-filter_complex')+1]!;
    expect(graph).toContain('haldclut');expect(graph).toContain('alphamerge');
    expect(graph).toContain('maskedmerge[color]');expect(graph).toContain('4*val*(255-val)/255*0.5');
    expect(graph).toContain('despill=type=green');
    expect(graph).toContain("[fg]overlay=enable='between(t,2.000,4.000)'");
  });
  it('reads real progress and safely quotes join filenames',()=>{
    expect(progressSeconds('out_time_us=2500000')).toBe(2.5);
    expect(progressSeconds('frame=10')).toBeNull();
    expect(concatList(["C:\\Out\\one's.mp4"])).toBe("file 'C:/Out/one'\\''s.mp4'\n");
  });
  it('joins rendered clips without a second encode, honors selection and does not use the player',async()=>{
    const calls:string[][]=[];
    const deps:ExportDeps={runTool:async(tool,args)=>{
      calls.push([tool,...args]);
      return {code:0,stderr:'',stdout:tool==='ffprobe'?JSON.stringify({streams:[{codec_type:'video',width:1920,height:1080,avg_frame_rate:'50/1'},{codec_type:'audio'}]}):''};
    },writeWorkFile:async n=>'/cache/'+n,workPath:n=>'/cache/'+n,sceneFor:async()=>({scene:emptyScene('a'),frameRate:50}),renderOverlay:async()=>new Uint8Array(),pitchTable:async()=>null,onProgress:()=>{},cancelled:()=>false};
    const clips=[{id:'a',file,start:2,end:5,duration:30},{id:'b',file,start:10,end:15,duration:30}];
    const result=await runExport([{fileName:'out.mp4',clips}],{frame:{width:1920,height:1080},frameRate:60,outputFor:()=>'/out.mp4',encoders:[enc]},deps);
    expect(result.files).toEqual(['/out.mp4']);
    const encodes=calls.filter(c=>c.includes('libx264'));
    expect(encodes).toHaveLength(2);
    expect(calls.some(c => c.includes('concat') && c.includes('copy'))).toBe(true);
    expect(calls.at(-1)?.[0]).toBe('ffprobe');
  });
});

describe('broadcast drawing rules',()=>{
  const ctx={style:DEFAULT_STYLE,frame:0,count:0};
  it('keeps lofted endpoints and exposes the editable apex without inventing distances',()=>{
    const a=createAnnotation('lofted_arrow',[{x:.1,y:.7},{x:.8,y:.6}],ctx)!;
    expect(a.kind).toBe('lofted_arrow');
    if (!('points' in a)) throw new Error('expected points');
    expect(a.points[0]).toEqual({x:.1,y:.7}); expect(a.points[2]).toEqual({x:.8,y:.6});
    expect(a.points[1]!.y).toBeLessThan(.6);
    const distance=createAnnotation('measurement',[{x:.1,y:.7},{x:.8,y:.6}],ctx)!;
    expect('text' in distance && distance.text).toBe('');
  });
});

describe('pitch reading in multi-source native export', () => {
  it('passes each source scene reading to its own offscreen overlay renderer', async () => {
    const cal = (id: string) => ({ id, frame: 0, landmarks: ['pa_goal_l', 'pa_goal_r', 'pa_corner_r', 'pa_corner_l'], corners: [{x:.2,y:.2},{x:.8,y:.2},{x:.7,y:.7},{x:.1,y:.7}], pitchLength:105, pitchWidth:68, wholeVideo:true });
    const seen: string[] = [];
    const deps: ExportDeps = {
      runTool: async (tool) => ({ code:0, stderr:'', stdout:tool === 'ffprobe' ? JSON.stringify({streams:[{codec_type:'video',width:1920,height:1080,avg_frame_rate:'30/1'}]}) : '' }),
      writeWorkFile: async n => '/cache/'+n, workPath: n => '/cache/'+n,
      sceneFor: async source => {
        const id = source.path;
        const a = createAnnotation('measurement',[{x:.2,y:.2},{x:.8,y:.2}],{style:DEFAULT_STYLE,frame:0,count:0,calibrationId:id})!;
        return { scene:{...emptyScene(id),calibrations:[cal(id)],annotations:[a]}, frameRate:30 };
      },
      renderOverlay: async (annotations, _picture, _clock, readings) => {
        expect(annotations[0]!.calibrationId).toBe(readings?.[0]?.id);
        seen.push(readings![0]!.id); return new Uint8Array();
      }, pitchTable: async()=>null, onProgress:()=>{},cancelled:()=>false,
    };
    await runExport([{fileName:'out.mp4',clips:[{id:'a',file,start:0,end:1,duration:30},{id:'b',file:{...file,path:'other.mp4'},start:0,end:1,duration:30}]}],
      {frame:{width:1920,height:1080},frameRate:60,outputFor:()=>'/out.mp4',encoders:[encoderCandidates('linux')[0]!] },deps);
    expect(seen).toEqual(['match.mp4','other.mp4']);
  });
});

describe('graphics painted under and over the players in native export', () => {
  const run = async (tools: Array<'player_marker' | 'spotlight' | 'neon_ring'>) => {
    const passes: Array<string | undefined> = [];
    const written: string[] = [];
    const deps: ExportDeps = {
      runTool: async (tool) => ({ code:0, stderr:'', stdout:tool === 'ffprobe' ? JSON.stringify({streams:[{codec_type:'video',width:1920,height:1080,avg_frame_rate:'30/1'}]}) : '' }),
      writeWorkFile: async n => { written.push(n); return '/cache/'+n; }, workPath: n => '/cache/'+n,
      sceneFor: async () => ({ scene:{...emptyScene('s'),annotations:tools.map(t=>{ const a=createAnnotation(t,[{x:.3,y:.3},{x:.5,y:.6}],{style:DEFAULT_STYLE,frame:0,count:0})!; return {...a,style:{...a.style,motionSeconds:0,live:false}}; })}, frameRate:30 }),
      renderOverlay: async (annotations, _picture, _clock, _readings, pass) => { expect(annotations).toHaveLength(tools.length); passes.push(pass); return new Uint8Array(); },
      pitchTable: async()=>null, onProgress:()=>{},cancelled:()=>false,
    };
    await runExport([{fileName:'out.mp4',clips:[{id:'a',file,start:0,end:1,duration:30}]}],{frame:{width:1920,height:1080},frameRate:60,outputFor:()=>'/out.mp4',encoders:[encoderCandidates('linux')[0]!] },deps);
    return { passes, written };
  };
  it('a plain ground ring needs only the under-players picture', async () => {
    expect((await run(['neon_ring'])).passes).toEqual(['ground']);
  });
  it('a player spotlight card and a darkening spotlight add the over-players picture', async () => {
    expect((await run(['player_marker'])).passes).toEqual(['ground','top']);
    const { passes, written } = await run(['spotlight','neon_ring']);
    expect(passes).toEqual(['ground','top']);
    expect(written.filter(n=>n.endsWith('.png'))).toEqual(['clip1-0-ground.png','clip1-0-top.png']);
  });
});


describe('completed output validation', () => {
  it('refuses to report success when ffprobe cannot read the destination', async () => {
    const deps: ExportDeps = {
      runTool: async (tool, args) => ({ code: tool === 'ffprobe' && args.includes('/out.mp4') ? 1 : 0, stderr: 'missing output', stdout: tool === 'ffprobe' ? JSON.stringify({ streams: [{ codec_type: 'video', width: 1920, height: 1080, avg_frame_rate: '30/1' }] }) : '' }),
      writeWorkFile: async n => '/cache/' + n, workPath: n => '/cache/' + n,
      sceneFor: async () => ({ scene: emptyScene('a'), frameRate: 30 }), renderOverlay: async () => new Uint8Array(), pitchTable: async () => null, onProgress: () => {}, cancelled: () => false,
    };
    await expect(runExport([{ fileName: 'out.mp4', clips: [{ id: 'a', file, start: 0, end: 1, duration: 30 }] }], { frame: { width: 1920, height: 1080 }, outputFor: () => '/out.mp4', encoders: [encoderCandidates('linux')[0]!] }, deps)).rejects.toThrow('could not be checked');
  });
});
