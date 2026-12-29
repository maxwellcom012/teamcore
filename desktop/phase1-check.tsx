import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Studio } from './src/ui/studio';
import { createBrowserShell } from './src/services/shell/tauri-shell';
import { createLogger } from './src/core/logger';
import { createMediaIndex, shellKeyValueStore } from './src/services/video/media-index';
import { buildConfig } from './src/core/config';
import { noPlayerForeground } from './src/editor/scene-persistence';
import { createJobQueue } from './src/services/export/still-export';
import { manualMaskEngine } from './src/services/segmentation/manual-mask';
import { createFfmpegMediaProcessor } from './src/services/video/media-processor';
import { useVideoSelection, useVideoState } from './src/ui/player';
import { createVideoStore } from './src/core/video/video-store';
import { studioVideo } from './src/core/video/selection';
import './src/styles.css';
const logger = createLogger({scope:'test',level:'error',sinks:[]}); const shell = createBrowserShell(logger);
const mediaIndex = createMediaIndex(shellKeyValueStore(shell),logger); await mediaIndex.load();
const runtime = {config:buildConfig({MODE:'test'}),logger,shell,mediaIndex,mediaProcessor:createFfmpegMediaProcessor(logger),foreground:noPlayerForeground,segmentation:{},manualMask:manualMaskEngine,auth:{},sync:{},jobs:createJobQueue(),native:false,recentLogs:()=>[]} as any;
const store=createVideoStore(); const counts={legacy:0,selective:0};
function Legacy(){useVideoState(store);counts.legacy++;return null;}
function Selective(){useVideoSelection(store,studioVideo);counts.selective++;return null;}
(window as any).measureClock=()=>{const before={...counts};for(let frame=1;frame<=600;frame++)flushSync(()=>store.set({currentTime:frame/25}));return {legacy:counts.legacy-before.legacy,selective:counts.selective-before.selective};};
createRoot(document.getElementById('root')!).render(<><Studio runtime={runtime} session={{userId:'phase1-local-test',email:'local-test@example.test',accessToken:''}} onSignOut={()=>{}}/><Legacy/><Selective/></>);
