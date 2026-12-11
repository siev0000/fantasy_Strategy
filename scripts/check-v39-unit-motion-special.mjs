// Run: node scripts/check-v39-unit-motion-special.mjs
import * as api from "../frontend/src/lib/v39-unit-motion.js";
function run(api){
const ids=["somersault","multiSpin","invertedHold","pendulum","pulse","hoverHold","verticalDrop","burrow","emerge","flicker","tremor","knockdownRecover"];
let assertions=0;
function check(ok,msg){assertions++;if(!ok)throw Error(msg);}
const {V39_UNIT_MOTION_PRESETS:presets,V39_UNIT_MOTION_ACTIONS:actions,getV39UnitMotion:get,buildV39UnitMotionFrames:build,validateUnitMotions:validate,usesChargeTravel,playV39DomUnitMotion:playDom,playV39PhaserUnitMotion:playPhaser}=api;
const baseMotion={...get("melee"),distance:35,height:25};
check(new Set(presets.map(p=>p.id)).size===presets.length,"duplicate preset IDs");
for(const preset of ids){
  check(presets.some(p=>p.id===preset),preset+" missing");
  const motion={...baseMotion,preset};
  validate({"skill:test":motion});
  check(!usesChargeTravel(motion),preset+" unexpected travel");
  for(const direction of [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:0}]){
    const f=build(motion,direction,100);
    check(f[0].offset===0&&f.at(-1).offset===1,preset+" endpoints");
    check(f.every((k,i)=>Object.values(k).every(Number.isFinite)&&k.x===0&&k.alpha>=0&&k.alpha<=1&&k.scale>0&&(!i||k.offset>=f[i-1].offset)),preset+" finite, monotonic, presentation-only axis");
    const last=f.at(-1);
    check(last.x===0&&last.y===0&&last.angle%360===0&&last.alpha===1&&last.scale===1,preset+" neutral endpoint");
    const chain=build({...motion,sequence:["step",preset,"recoil"],repeat:true,count:3},direction,100);
    check(chain[0].offset===0&&chain.at(-1).offset===1&&chain.every((k,i)=>Object.values(k).every(Number.isFinite)&&(!i||k.offset>=chain[i-1].offset)),preset+" chain");
    for(let i=1;i<chain.length;i++)if(chain[i].offset===chain[i-1].offset)check(chain[i].angle===0&&chain[i-1].angle%360===0,preset+" rotation reset");
  }
}
for(const preset of ["somersault","multiSpin","invertedHold"]){
  const m={...baseMotion,preset,sequence:["step"],repeat:true,count:2};
  const f=build(m,{x:1,y:0},100);
  check(f.some((k,i)=>i&&k.offset===f[i-1].offset&&k.angle===0&&f[i-1].angle>=360),preset+" complete-turn reset");
}
for(const preset of ["burrow","emerge"])check(build({...baseMotion,preset},{x:1,y:0},100).some(k=>k.alpha===0),preset+" concealment");
for(const preset of ["hoverHold","invertedHold"])check(build({...baseMotion,preset},{x:1,y:0},100).some((k,i,f)=>i&&k.y!==0&&k.y===f[i-1].y&&k.angle===f[i-1].angle),preset+" hold");
return assertions;
}
console.log("Special unit motion checks passed:",run(api));


function runStage2(api){
 const {getV39UnitMotion:get,buildV39UnitMotionFrames:build,buildV39UnitOverlayTracks:overlay,sampleV39UnitMotionFrame:sample,validateUnitMotions:validate}=api;
 let n=0;const check=(ok,m)=>{n++;if(!ok)throw Error(m);};
 const m=get("melee"),v={x:1,y:0},f=build(m,v,100);
 check(!m.trail&&m.trailCount===4&&m.trailOpacity===45&&m.trailInterval===40,"default trail off");
 check(overlay(f,300,m).length===0,"off no overlay");
 for(const preset of ["stretch","squash","splitMerge"]){
  const p={...m,preset},frames=build(p,v,100);
  validate({"skill:test":p});
  check(frames.at(-1).scale===1&&frames.at(-1).alpha===1&&frames.at(-1).x===0&&frames.at(-1).y===0,"neutral "+preset);
  check(frames.every(k=>Object.values(k).every(Number.isFinite)),"finite "+preset);
  if(preset!=="splitMerge")check(frames.some(k=>k.scaleX!==undefined&&k.scaleX!==k.scaleY),"independent scale");
  else{
   const t=overlay(frames,300,p);
   check(t.length===2&&t[0].frames.some(k=>k.x<0)&&t[1].frames.some(k=>k.x>0),"two split images");
   check(t.every(k=>k.frames[0].alpha===0&&k.frames.at(-1).alpha===0),"split hidden endpoints");
  }
 }
 const deformed=build({...m,stretchX:140,stretchY:65},v,100);
 check(deformed.some(k=>k.scaleX>1&&k.scaleY<1),"overlay deformation");
 check(deformed[0].scale===1&&deformed.at(-1).scale===1,"deformation resets");
 const chain=build({...m,preset:"multiSpin",sequence:["squash","splitMerge"],repeat:true,count:3},v,100);
 for(const count of [1,4,8,99]){
  const t=overlay(chain,400,{trail:true,trailCount:count,trailOpacity:45,trailInterval:40});
  check(t.length===Math.min(8,count)+2,"bounded trail + split");
  check(t.every(k=>k.frames[0].alpha===0&&k.frames.at(-1).alpha===0),"transparent endpoints");
  check(t.every(k=>k.frames.every((p,i,a)=>!i||p.offset>=a[i-1].offset)),"monotonic tracks");
  check(t.every(k=>[0,.1,.25,.5,.8,1].every(p=>Object.values(sample(k.frames,p)).every(Number.isFinite))),"finite interpolation");
  check(t[0].duration>400,"fade after main");
 }
 const ghost=overlay(f,300,{trail:true,trailCount:4,trailOpacity:45,trailInterval:40});
 check(Math.max(...ghost[0].frames.map(k=>k.alpha))<Math.max(...ghost[3].frames.map(k=>k.alpha)),"old ghost more transparent");
 check(overlay([],300,{trail:true}).length===0,"none no overlay");
 return n;
}

console.log("Stage 2 unit motion checks passed:",runStage2(api));

// Charge paths use tile-relative offsets for the whole zoom, not a snapshot of pixel size.
{
 const motion=api.getV39UnitMotion("charge");
 for(const offsets of [[-3,-2,-1,0],[3,2,1,0]]){
  const frames=api.buildV39ChargeTravelFrames(offsets,motion,1);
  if(frames[0].x!==offsets[0]||frames.at(-1).x!==0||frames.at(-1).offset!==1)throw Error("charge path endpoints");
  let captured;
  const node={animate(keys){captured=keys;return {finished:Promise.resolve(),cancel(){}};}};
  api.playV39DomUnitMotion(node,frames,motion.windup+motion.rush,{preview:true,motion,tileSizeCssVar:"--v39-gacha-tile-width"});
  if(captured[0].translate!==`calc(var(--v39-gacha-tile-width) * ${offsets[0]}) calc(var(--v39-gacha-tile-width) * 0)`||!captured.at(-1).translate.includes(" * 0)"))throw Error("charge offsets must track live tile width");
 }
 console.log("Charge travel tile-relative checks passed");
}
