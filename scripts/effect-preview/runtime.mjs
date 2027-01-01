// Adapter for the external editor. Game code decides placement, action, phase and hit timing.
export {screenCues,screenPulses} from "../../frontend/src/lib/v39-screen-effects.js";
export {shakeCues} from "../../frontend/src/lib/v39-screen-shake.js";
import {readSheetPlayback} from "../../frontend/src/lib/v39-sheet-playback.js";
import {playV39MapEffect} from "../../frontend/src/v39/combat/v39-effect-player.js";
import {V39AreaEffectPlayer} from "../../frontend/src/lib/v39-area-effect-player.js";
import {gachaEffectCenter} from "../../frontend/src/lib/v39-effect-area-geometry.js";
import {buildV39UnitMotionFrames,buildV39UnitOverlayTracks,sampleV39UnitMotionFrame} from "../../frontend/src/lib/v39-unit-motion.js";
import {isV39SupportSkill} from "../../frontend/src/lib/v39-combat-engine.js";
import {isV39ExplicitSelfTarget} from "../../frontend/src/lib/v39-unit-guarding.js";
import * as clock from "./battle-clock.mjs";
import {clippedBeamTorso} from "./area.mjs";

export function createBattlePreview({scene,view,area=[],areaPreview,fighterGeometry,targetGeometry,attackerTile,target,
 skill,physical,name,url,playbackJSON,planeURLs,frames,fps,editorTiming,power,onFrame,onSource}){
 const data=playbackJSON?JSON.parse(playbackJSON):null;
 const sheet=readSheetPlayback(data,data?.file);
 if(data&&(!sheet||sheet.frames!==frames||sheet.fps!==fps))throw Error("再生設定とシートが一致しません");
 const attacker={id:"caster",SIZ:170};
 const baseName=name.replace(/（大）|（1回）|・[2-4](連撃|回)/g,"");
 const row=skill||(physical?{行動:"A",名前:baseName,攻撃手段:physical.method,攻撃回数:physical.count}:undefined);
 const hit=areaPreview?.hit!==false&&row&&!isV39ExplicitSelfTarget(row)&&!isV39SupportSkill(row,attacker);
 const hitEntries=hit?[{...target,targetId:"defender",total:1}]:[];
 const player=new V39AreaEffectPlayer(scene),original=player.play.bind(player);
 const tracks=new Map();
 let closed=false,clipStart=0,clipTimeline,priorDelay=0;
 function motionNow(){
  const elapsed=clock.now()-clipStart;
  return (clipTimeline?clipStart+clipTimeline.sample(elapsed).elapsed:clock.now())-priorDelay;
 }
 function playUnitMotion(id,motion,vector){
  const poses=buildV39UnitMotionFrames(motion,vector,view.tileWidth);
  if(!poses.length)return null;
  const duration=motion.duration;
  const overlays=buildV39UnitOverlayTracks(poses,duration,motion);
  tracks.set(id,{phase:motion.phase,start:motionNow(),layers:[...overlays,{frames:poses,duration}]});
  return {finished:new Promise(resolve=>clock.later(resolve,duration))};
 }
 function poses(id){
  const track=tracks.get(id);
  if(!track)return [];
  const elapsed=motionNow()-track.start;
  return track.layers.map((layer,i)=>{
   const main=i===track.layers.length-1;
   if(elapsed>=layer.duration)return main?{}:null;
   return sampleV39UnitMotionFrame(layer.frames,elapsed/layer.duration);
  }).filter(Boolean);
 }
 player.play=request=>{
  if(!("instances" in request))return original(request);
  const sources=request.sequenceSources;
  const match=s=>s.src.endsWith("/"+name+".webp")||s.src.endsWith("/"+encodeURIComponent(name)+".webp");
  const exact=sources.some(match);
  const selected=exact?match:s=>s.src===sources[0].src;
  request={...request,previewSheet:sheet,planeURLs,sequenceSources:sources.map(s=>selected(s)?{...s,src:url}:s)};
  if(editorTiming||(!skill&&physical&&physical.count>1)){
   const clip=request.sequenceSources.find(s=>s.src===url);
   request.sequenceSources=[{...clip,durationShare:1,frameStart:0,frameEnd:frames-1}];
   if(editorTiming)request.areaDelayMs=0;
  }
  // In sheet-only loops the editor skips the casting prelude. Show its pose
  // alongside the sheet; full game timing keeps the original preparation phase.
  let first=true;
  const notify=request.onFrame;
  request.onFrame=data=>{
   if(data.timeline!==clipTimeline){
    priorDelay=clock.now()-motionNow();
    clipTimeline=data.timeline;clipStart=data.playbackStartedAt??clock.now();
   }
   if(first&&editorTiming){
    for(const track of tracks.values())if(track.phase==="prepare")track.start=motionNow();
   }
   first=false;
   notify?.(data);
   // Single-shot previews retain the last frame. Let a final hold finish first.
   const ending=!data.timeline||clock.now()-data.playbackStartedAt+16>=data.timeline.length;
   if(!closed)onFrame(data.frameIndex,request.sequenceSources.length===1&&ending);
  };
  onSource({exact,fit:!!request.fitDiameterPx,scale:request.scalePercent,powerScale:request.powerScale});
  return original(request);
 };
 const aim=areaPreview?.geometry?.aimedTile??target;
 const center=gachaEffectCenter(aim);
 const redirectedTorso=areaPreview?.redirected&&sheet?.placement==="extend"&&!physical
   ?clippedBeamTorso(center,fighterGeometry?.torso,targetGeometry?.torso,gachaEffectCenter(target)):center;
 const recipient=areaPreview?.self?fighterGeometry:areaPreview?.redirected?{...targetGeometry,torso:redirectedTorso}:targetGeometry;
 async function play(){
  if(closed)return false;
  tracks.clear();
  clipTimeline=null;priorDelay=0;
  const before=new Set(scene.textures.getTextureKeys());
  const ok=await playV39MapEffect({
   ...(editorTiming?{totalDurationMs:1000*frames/fps}:{}),
   ...aim,worldX:center.x,worldY:center.y,attackerTile,aimedTile:aim,
   attacker,skillRow:row,effectName:name,power,hitEntries,areaTiles:area,attackArea:area.length>1,...areaPreview?.geometry
  },{player,getScene:()=>closed?null:scene,fighterGeometry,targetGeometry:recipient,playUnitMotion,
    groundProjection:areaPreview?.ground||areaPreview?.groundProjection,
    sheet:areaPreview?.ground&&sheet?.placement==="auto"?{...sheet,placement:"ground",anchorY:.7}:sheet,singleSheet:editorTiming||(!skill&&physical?.count>1),contactAttack:skill?undefined:physical?.contact,hitPoint:()=>targetGeometry.torso});
  if(closed)return false;
  const cached=new Set(player.textureKeys.values());
  for(const key of scene.textures.getTextureKeys()){
   if(!before.has(key)&&key.startsWith("portable-effect-")&&!cached.has(key)
    &&!scene.children.list.some(child=>child.texture?.key===key))scene.textures.remove(key);
  }
  return ok;
 }
 return {play,poses,destroy(){closed=true;tracks.clear();player.destroy();}};
}
