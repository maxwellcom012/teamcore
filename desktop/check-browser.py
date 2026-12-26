import asyncio,json,time
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).parent
expect.set_options(timeout=15000)
VIDEO='/mnt/user-uploads/projects/9ee47ffa-b83b-4a7c-a976-7623b44c102a/13_47_nd_High-Pressing_13_58_Defending_2.mp4'
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800})
  errors=[]
  page.on('pageerror',lambda e:(errors.append(str(e)),print('PAGEERROR:',e)))
  page.on('console',lambda m:m.type=='error' and print('CONSOLE ERROR:',m.text))
  async def save_frame(name,data):
   import base64
   Path('/tmp/desktop-motion',name).write_bytes(base64.b64decode(data))
  await page.expose_function('save_check_frame',save_frame)
  try:
   await page.goto('http://localhost:5180/check.html',wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Import videos',exact=True)).to_be_enabled()
   async with page.expect_file_chooser() as fc: await page.get_by_role('button',name='Import videos',exact=True).click()
   await (await fc.value).set_files(VIDEO)
   await expect(page.get_by_role('button',name='PITCH NOT READ',exact=True)).to_be_visible()
   await page.get_by_role('tab',name='Settings',exact=True).click()
   await page.get_by_role('button',name='Align pitch outline',exact=True).click()
   await expect(page.get_by_role('button',name='Apply reading',exact=True)).to_be_visible()
   stage=page.get_by_role('region',name='Video monitor',exact=True).locator('.editor-stage')
   targets=[(.20,.72),(.25,.35),(.72,.35),(.78,.72)]
   for i,(x,y) in enumerate(targets):
    b=await stage.bounding_box()
    pos=await page.evaluate('(i)=>{const s=window.__review.Konva.stages.filter(s=>s.container().classList.contains("editor-stage"))[0];const n=s.find(".pitch-corner")[i];return {x:n.x()/s.width(),y:n.y()/s.height()};}',i)
    await page.mouse.move(b['x']+pos['x']*b['width'],b['y']+pos['y']*b['height']);await page.mouse.down()
    await page.mouse.move(b['x']+x*b['width'],b['y']+y*b['height'],steps=12);await page.mouse.up()
   print('pins',await page.evaluate('window.__review.Konva.stages.filter(s=>s.container().classList.contains("editor-stage"))[0].find(".pitch-corner").map(n=>n.position())'))
   await stage.screenshot(path=str(ROOT/'pitch-alignment.png'))
   await page.get_by_role('button',name='Apply reading',exact=True).click()
   await expect(page.get_by_role('button',name='PITCH READ',exact=True)).to_be_visible()
   c=await page.evaluate('window.__studioCheck.editor.get().scene.calibrations[0]')
   for a,t in zip(c['corners'],targets): assert abs(a['x']-t[0])<.02 and abs(a['y']-t[1])<.02,(a,t)
   await page.get_by_role('button',name='Adjust reading',exact=True).click();await expect(page.get_by_role('button',name='Cancel',exact=True)).to_be_visible();await page.get_by_role('button',name='Cancel',exact=True).click()
   await expect(page.get_by_role('button',name='PITCH READ',exact=True)).to_be_visible()
   print('check 1: drag, apply, adjust, cancel passed')
   await page.get_by_role('tab',name='Effects',exact=True).click()
   await expect(page.get_by_text('Advanced player isolation',exact=True)).to_have_count(0)
   await page.get_by_role('button',name='Pitch isolation',exact=True).click()
   await expect(page.get_by_role('radio',name='Strong',exact=True)).to_be_visible();await page.get_by_role('radio',name='Strong',exact=True).click()
   print('check 2: cleaned Effects passed')
   tools=[('Arrows','Arrow','segment'),('Arrows','Curved arrow','segment'),('Arrows','Dashed arrow','segment'),('Arrows','Long ball (arc + shadow)','segment'),('Arrows','Broadcast arrow','segment'),('Arrows','Run arrow','segment'),('Arrows','3D ground arrow','segment'),('Arrows','Line','segment'),('Arrows','Pen','segment'),('Areas','Rectangle','box'),('Areas','Ellipse','box'),('Areas','Zone','polygon'),('Areas','3D zone (walls)','polygon'),(None,'Formation line','polygon'),('Rings','Player ring','box'),('Rings','Neon ring','box'),('Rings','3D base ring','box'),(None,'3D Spotlight','box'),(None,'Distance link','segment'),(None,'Player spotlight (ID + ring)','place'),('Text','Player tag','place'),('Text','Pitch text (3D)','place'),('Text','Text','place'),('Text','Label','place')]
   await page.get_by_role('tab',name='Graphics',exact=True).click()
   for group,name,mode in tools:
    if group:
     await page.get_by_role('toolbar',name='Drawing tools',exact=True).get_by_role('button',name=group,exact=True).click()
     await expect(page.get_by_role('menu',name=group+' tools',exact=True)).to_be_visible()
     key=await page.evaluate('(name)=>window.__review.TOOLS.find(t=>t.label===name).key.toUpperCase()',name)
     await page.get_by_role('menu',name=group+' tools',exact=True).get_by_role('menuitem',name=name+' '+key,exact=True).click()
    else: await page.get_by_role('button',name=name,exact=True).click()
    before=await page.evaluate('window.__studioCheck.editor.get().scene.annotations.length');b=await stage.bounding_box()
    if mode=='polygon':
     for x,y in [(.30,.57),(.52,.55),(.63,.65)]:await page.mouse.click(b['x']+x*b['width'],b['y']+y*b['height'])
     await page.keyboard.press('Enter')
    elif mode=='place':await page.mouse.click(b['x']+.5*b['width'],b['y']+.55*b['height'])
    else:
     await page.mouse.move(b['x']+.30*b['width'],b['y']+.55*b['height']);await page.mouse.down();await page.mouse.move(b['x']+.60*b['width'],b['y']+.68*b['height'],steps=12);await page.mouse.up()
    assert await page.evaluate('window.__studioCheck.editor.get().scene.annotations.length')==before+1,name
    print('tool placed:',name)
   names=await page.evaluate('window.__studioCheck.editor.get().scene.annotations.filter(a=>a.kind==="neon_ring").map(a=>a.name)')
   await page.get_by_role('tabpanel',name='inspector',exact=True).get_by_text(names[0],exact=True).click()
   await expect(page.get_by_label('Continuous motion',exact=True)).to_be_checked();await expect(page.get_by_label('Arrow head size',exact=True)).to_have_count(0)
   await page.get_by_role('button',name='Scanner',exact=True).click();await expect(page.get_by_label('Ring segments',exact=True)).to_have_value('12')
   await page.get_by_role('button',name='Fast',exact=True).click()
   await page.get_by_label('Continuous motion',exact=True).uncheck();await expect(page.get_by_role('group',name='Motion speed',exact=True)).to_have_count(0);await page.get_by_label('Continuous motion',exact=True).check()
   await page.get_by_role('tab',name='Export',exact=True).click();await expect(page.get_by_role('combobox',name='Quality',exact=True)).to_be_visible();await page.get_by_role('combobox',name='Quality',exact=True).select_option('720p');await page.get_by_role('combobox',name='Export frame rate',exact=True).select_option('source')
   print('check 3: 24 tools and contextual Graphics/Export passed')
   started=time.perf_counter()
   args=await page.evaluate('''async () => {
    const r=window.__review, ed=window.__studioCheck.editor;
    const style={...r.DEFAULT_STYLE,stroke:'#38bdf8',motionSeconds:0,live:true};const ctx={style,frame:0,count:0};
    const annotations=[r.createAnnotation('neon_ring',[{x:.4,y:.63},{x:.47,y:.71}],ctx),r.createAnnotation('player_marker',[{x:.6,y:.70}],{...ctx,style:{...style,stroke:'#ffd400'}}),r.createAnnotation('spotlight',[{x:.3,y:.24},{x:.46,y:.72}],{...ctx,style:{...style,stroke:'#fff1c2',dim:.35}})];
    ed.load({...ed.get().scene,annotations,calibrations:[]});ed.select([]);
    const reference={width:960,height:540},picture={width:1920,height:1080};const started=performance.now();const clocks=Array.from({length:30},(_,i)=>({time:i/15,fps:60}));
    for(const pass of ['ground','top'])await r.renderAnnotationsFrames(annotations,reference,picture,clocks,async(bytes,i)=>{let bin='';for(let j=0;j<bytes.length;j+=8192)bin+=String.fromCharCode(...bytes.subarray(j,j+8192));await window.save_check_frame(pass+'-'+String(i).padStart(4,'0')+'.png',btoa(bin));},[],pass);
    console.log('Motion render duration: '+((performance.now()-started)/1000).toFixed(2));return r.segmentArgs({input:'PLACEHOLDER',start:0,duration:8,source:{width:1920,height:1080,frameRate:25,hasAudio:false},frame:picture,frameRate:60,overlays:[{path:'/tmp/desktop-motion/ground-%04d.png',from:0,to:8,layer:'ground',motionFps:15},{path:'/tmp/desktop-motion/top-%04d.png',from:0,to:8,layer:'top',motionFps:15}],key:null,encoder:r.encoderCandidates('linux').at(-1),silenceIfMute:false,output:'/tmp/desktop-motion/TeamCore-review.mp4'});
   }''')
   Path('/tmp/desktop-motion/args.json').write_text(json.dumps([VIDEO if x=='PLACEHOLDER' else x for x in args]))
   print('check 4: 60 Full HD motion frames prepared in',round(time.perf_counter()-started,2),'seconds')
   await page.get_by_role('tab',name='Graphics',exact=True).click();await stage.screenshot(path=str(ROOT/'broadcast-graphics.png'))
   assert not errors,errors
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(ROOT/'failure.png'));raise
  await browser.close()
asyncio.run(main())
