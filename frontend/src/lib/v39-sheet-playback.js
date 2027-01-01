import {resolveAreaType,resolveSplashSpec} from "./v39-combat-engine.js";
import {hasScreenPreset} from "./v39-screen-effects.js";
import manifest from "../../../assets/effect/manifest.json";
import legacy from "../../../config/v39-sheet-placement.json";
import { HEX_TILE_CONFIG } from "./phaser-map-panel-config.js";

const tile=HEX_TILE_CONFIG.width;
// Omitted margin follows the actual attack, including manual preview shapes.
// Never infer a hit from the enlarged visual bounds of a single-target sheet.
export function resolveV39DrawMargin(sheet,request={}){
  const margin=sheet?.drawMargin;
  if(Number.isFinite(margin)&&margin>=0)return margin;
  const area=request.attackArea??(request.fitArea||request.radialArea||
    (request.effectAreaTiles?.length??request.areaTiles?.length??0)>1||
    request.skillRow&&(resolveSplashSpec(request.skillRow).value>0||resolveAreaType(request.skillRow)!=="single"));
  return area ? .5 : 0;
}

export function readSheetPlayback(data,file){
  if(data?.format!=="battle-effect"||data.version!==1||data.file!==file||
    data.width!==data.height||data.columns!==data.frames||
    ![data.width,data.frames].every(v=>Number.isInteger(v)&&v>0)||data.width*data.frames>16384||
    !Number.isFinite(data.fps)||data.fps<=0||data.fps>240||
    !["auto","travel","contact","bite","thrust","extend","ground","column","impact"].includes(data.placement))return null;
  if(data.drawMargin!==undefined&&(!Number.isFinite(data.drawMargin)||data.drawMargin<0))return null;
  const fraction=v=>Number.isFinite(v)&&v>=0&&v<=1;
  if(["ground","column"].includes(data.placement)&&!fraction(data.anchorY))return null;
  if(data.fitTarget!=null&&(data.placement!=="column"||
    ![data.fitTarget.width,data.fitTarget.height].every(n=>Number.isFinite(n)&&n>0&&n<=8)))return null;
  if(data.reach!=null&&(!Number.isFinite(data.reach)||data.reach<.1||data.reach>8))return null;
  if(["thrust","extend","travel"].includes(data.placement)&&
    (!fraction(data.start)||!fraction(data.end)||data.end-data.start<.2))return null;
  if(data.planes||data.beam){
    if(!/^sheets\/[^/\\]+\.webp$/.test(file)||!Array.isArray(data.planes))return null;
    const stem=file.slice("sheets/".length,-5);
    if(data.beam){
      const {launch,arrival,launchSize,hitSize}=data.beam;
      const {projectileSize:size,arcHeight}=data.beam;
      if(arcHeight!==undefined&&(!size||!Number.isFinite(arcHeight)||arcHeight<=0||arcHeight>5))return null;
      if(size!==undefined&&(!Number.isFinite(size)||size<=0||size>8))return null;
      if(data.placement!=="extend"||!fraction(launch)||!fraction(arrival)||arrival<=launch||
        ![launchSize,hitSize].every(v=>Number.isFinite(v)&&v>0&&v<=8)||
        data.planes.length!==3||["launch","body","hit"].some((part,i)=>data.planes[i]!=="beam/"+stem+"."+part+".webp"))return null;
    }else if(data.placement!=="ground"||data.planes.length!==2||
      data.planes[0]!=="ground/"+stem+".floor.webp"||data.planes[1]!=="ground/"+stem+".raised.webp")return null;
  }
  return data;
}

const screenSheets=new Map(manifest.items.filter(row=>hasScreenPreset(row.id))
  .map(row=>[row.file.slice("sheets/".length,-5),row]));

export function bundledSheetPlayback(id){
  const key=id.replace(/（大）|（1回）|・[2-4](連撃|回)|（前面）|（背面）/g,"");
  // The utility clock sheet is outside the magic manifest (19 frames at 12 FPS).
  const preset=key==="停止"?{id:"utility-time-stop-v1",frames:19,fps:12}:screenSheets.get(id);
  if(preset)return {placement:"auto",...legacy[key],screenPreset:preset.id,frames:preset.frames,fps:preset.fps};
  if(!Object.hasOwn(legacy,key))return null;
  if(["地震","大地震","氷震","地面衝撃"].includes(key)){
    const item=(key==="地震"||key==="大地震")&&manifest.items.find(row=>row.name===key);
    const shake=item?{shakePreset:key,frames:item.frames,fps:item.fps}:{};
    return {...legacy[key],...shake,planes:["ground/"+id+".floor.webp","ground/"+id+".raised.webp"]};
  }
  return legacy[key];
}

// Bind the authored ends of a spell to the cast and hit points. A two-point
// line starts on its selected cell, not in the caster's hand.
export function spellBeamPose(sheet,from,to,segment=false){
  const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
  if(length<.001)return null;
  const inset=segment?0:Math.min(.18*tile,length*.22);
  const width=(length-inset)/(sheet.end-sheet.start);
  const fraction=(inset+(.5-sheet.start)*width)/length;
  return {x:from.x+fraction*dx,y:from.y+fraction*dy,angleDeg:Math.atan2(dy,dx)*180/Math.PI,
    stretchLengthPx:width,stretchAxis:"x",// The guide's two bends are at ±0.68 in a sheet drawn at 88% scale.
    height:sheet.id==="thunder-guide"&&sheet.beam?tile*2/(.68*.88):Math.min(2.4*tile,Math.max(tile,width*.68))};
}

// Only the displayed pose moves. Keep tile coordinates, range and hit checks intact.
export function contactPose(sheet,from,to,canStep){
  const dx=to.x-from.x,dy=to.y-from.y,d=Math.hypot(dx,dy);
  if(!d)return null;
  const along=n=>({x:from.x+dx*n/d,y:from.y+dy*n/d});
  const kind=sheet.placement;
  const reach=sheet.reach??(kind==="thrust"?1.45:kind==="bite"?.32:.88);
  const advance=canStep&&kind!=="extend"?Math.max(0,d-reach*tile):0;
  if(kind==="bite")return {point:along(advance),advance};
  if(kind==="contact")return {point:along((advance+d)/2),advance};
  const hand=advance+Math.min(.18*tile,(d-advance)*.22);
  const width=(d-hand)/(sheet.end-sheet.start);
  return {point:along(hand+(.5-sheet.start)*width),advance,width};
}

export function surfacePose(sheet,area,point,target,margin=0,groundOnly=false,airOnly=false){
  const pad=margin*tile;
  // The sheet includes transparent margins. Scale from the trimmed sprite and pin its feet.
  if(sheet.fitTarget&&!area&&target?.spriteWidth>0&&target.spriteHeight>0){
    const width=target.spriteWidth*sheet.fitTarget.width+2*pad;
    const height=target.spriteHeight*sheet.fitTarget.height+(groundOnly?0:2*pad);
    const foot=target.torso.y+target.spriteHeight/2;
    return {x:target.torso.x,y:foot-(sheet.anchorY-.5)*height,width,height};
  }
  const ground=sheet.placement==="ground";
  const width=area?.span??tile*1.6;
  // Preserve the height of rocks and debris when spreading cracks horizontally.
  const height=ground?Math.min(width,(sheet.planes||sheet.raisedOnly?1.6:1)*tile):Math.max(area?.rise||0,tile*1.75);
  const base=ground?HEX_TILE_CONFIG.height/2+tile/2:(area||point).y+(area?.rise??tile)/2;
  // Preserve the ground band and the contact point of foot-anchored columns.
  // Full-frame sheets have no contact pivot. Only their airborne floor is fixed.
  const extra=ground||groundOnly?0:airOnly?pad:2*pad;
  const bottom=base+(area&&sheet.anchorY===1&&!airOnly?extra/2:0);
  return {x:(area||point).x,y:bottom-(sheet.anchorY-.5)*(height+extra),width:width+2*pad,height:height+extra};
}
