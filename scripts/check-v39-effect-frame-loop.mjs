import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PhaserEffectPlayer,resolveEffectSheetLayout,resolveEffectFrameRange} from '../配布用/アニメーション再生機能/phaser-effect-player.mjs';
const intervals=new Map();let serial=0;
const originalSet=globalThis.setInterval,originalClear=globalThis.clearInterval;
globalThis.setInterval=(fn,ms)=>{const id=++serial;intervals.set(id,{fn,ms});return id;};
globalThis.clearInterval=id=>intervals.delete(id);
const scene={textures:{get:()=>({getSourceImage:()=>({width:960,height:120})})},add:{image(){return {scene,frame:{data:{}},setOrigin(){},setScale(){},setDepth(){},setAngle(){},setAlpha(){},setBlendMode(){},setName(){},setCrop(){},setPosition(){},clearTint(){},clearMask(){},destroy(){this.scene=null;}};}}};
const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
try{
  const layout=resolveEffectSheetLayout(960,120);assert.equal(layout.frameCount,8);
  assert.deepEqual(resolveEffectFrameRange(8,{frameStart:3,frameEnd:5}),{start:3,end:5,count:3});
  assert.deepEqual(resolveEffectFrameRange(8),{start:0,end:7,count:8});
  assert.deepEqual(resolveEffectFrameRange(8,{frameStart:50,frameEnd:90}),{start:7,end:7,count:1});
  const player=new PhaserEffectPlayer(scene,{textureLoader:async()=> 'shared'}),frames=[];
  const request={x:0,y:0,src:'wind',frameStart:3,frameEnd:5,renderStyle:'none',showPreviousFrameGhost:false,totalDurationMs:360,onFrame:frame=>frames.push(frame.frameIndex)};
  const promise=player.play({...request,loop:true});await flush();assert.equal(intervals.size,1);assert.equal([...intervals.values()][0].ms,120);
  for(let i=0;i<7;i++)[...intervals.values()][0].fn();
  assert.deepEqual(frames,[3,4,5,3,4,5,3,4]);player.stop();await promise;assert.equal(intervals.size,0);
  frames.length=0;const finite=player.play(request);await flush();for(let i=0;i<3;i++)[...intervals.values()][0].fn();await finite;assert.deepEqual(frames,[3,4,5]);assert.equal(intervals.size,0);
  frames.length=0;const normal=player.play({...request,frameStart:0,frameEnd:7});await flush();for(let i=0;i<8;i++)[...intervals.values()][0].fn();await normal;assert.deepEqual(frames,[0,1,2,3,4,5,6,7]);
  const perf=globalThis.performance;
  try{
    let now=0;
    globalThis.performance={now:()=>now};
    frames.length=0;
    const timed=player.play({...request,createTimeline:()=>({
      step:120,length:600,sample:ms=>({elapsed:ms<=120?ms:ms<=240?120:ms<=480?120+(ms-240)/2:ms-240})
    })});
    await flush();
    for(now of [120,190,240,360,479,480,599,600])[...intervals.values()][0].fn();
    await timed;
    assert.deepEqual(frames,[3,4,4,4,4,4,5,5]);
    assert.equal(intervals.size,0);
  }finally{globalThis.performance=perf}
  const loop=player.play({...request,loop:true});await flush();player.destroy();await loop;assert.equal(intervals.size,0);
  let resolveLoad;const pending=new PhaserEffectPlayer(scene,{textureLoader:()=>new Promise(resolve=>{resolveLoad=resolve;})});const cancelled=pending.play(request);pending.destroy();resolveLoad('shared');assert.equal(await cancelled,false);assert.equal(intervals.size,0);
  // Load the game patch after testing the portable player on its own.
  const timingUrl=new URL('../frontend/src/v39/combat/v39-effect-frame-timing.js',import.meta.url);
  const timingSource=readFileSync(timingUrl,'utf8').replace(/from "([^"]+\.mjs)"/,(_,path)=>'from "'+new URL(path,timingUrl).href+'"');
  const {shortEffectDurationMs,enableV39LegacyFrameLimits}=await import('data:text/javascript;base64,'+Buffer.from(timingSource).toString('base64'));
  assert.deepEqual(Array.from({length:10},(_,i)=>shortEffectDurationMs(i+1,100,1500)),
    [null,120,195,280,375,480,595,720,855,null]);
  assert.equal(shortEffectDurationMs(4,50,1500),560);
  assert.equal(shortEffectDurationMs(6,100,260),260);
  const battle=new PhaserEffectPlayer(scene,{textureLoader:async()=> 'shared'});
  for(const legacy of [false,true]){
    if(legacy)enableV39LegacyFrameLimits();
    for(const [options,step,clip] of [
      [{},90,720],[{shortEffectSpeedPercent:200},45,360],
      [{frameStart:3,frameEnd:5},65,195],[{loop:true},legacy?100:187,undefined],
      [{shortEffectSpeedPercent:undefined},legacy?100:187,undefined]
    ]){
      let first;
      const playback=battle.play({x:0,y:0,src:'wind',renderStyle:'none',showPreviousFrameGhost:false,
        shortEffectSpeedPercent:100,...options,onFrame:frame=>{first??=frame;}});
      await flush();
      assert.equal(first.shortClipMs,clip);
      assert.equal([...intervals.values()][0].ms,step);
      battle.stop();await playback;
      assert.equal(intervals.size,0);
    }
  }
  battle.destroy();
  console.log('PASS: short clip intervals, custom speed, frame ranges, loops, timeline, stop and cancellation.');
}finally{globalThis.setInterval=originalSet;globalThis.clearInterval=originalClear;}
