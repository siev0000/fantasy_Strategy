import legacy from "../../../config/v39-sheet-placement.json";
import { HEX_TILE_CONFIG } from "./phaser-map-panel-config.js";

const tile=HEX_TILE_CONFIG.width;
export function readSheetPlayback(data,file){
  if(data?.format!=="battle-effect"||data.version!==1||data.file!==file||
    data.width!==data.height||data.columns!==data.frames||
    ![data.width,data.frames].every(v=>Number.isInteger(v)&&v>0)||data.width*data.frames>16384||
    !Number.isFinite(data.fps)||data.fps<=0||data.fps>240||
    !["auto","travel","contact","bite","thrust","extend","ground","column","impact"].includes(data.placement))return null;
  const fraction=v=>Number.isFinite(v)&&v>=0&&v<=1;
  if(["ground","column"].includes(data.placement)&&!fraction(data.anchorY))return null;
  if(data.reach!=null&&(!Number.isFinite(data.reach)||data.reach<.1||data.reach>8))return null;
  if(["thrust","extend","travel"].includes(data.placement)&&
    (!fraction(data.start)||!fraction(data.end)||data.end-data.start<.2))return null;
  return data;
}

export function bundledSheetPlayback(id){
  const key=id.replace(/（大）|（1回）|・[2-4](連撃|回)|（前面）|（背面）/g,"");
  return Object.hasOwn(legacy,key)?legacy[key]:null;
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

export function surfacePose(sheet,area,point){
  const ground=sheet.placement==="ground";
  const width=area?.span??tile*1.6;
  // Preserve the height of rocks and debris when spreading cracks horizontally.
  const height=ground?Math.min(width,1.6*tile):Math.max(area?.rise||0,tile*1.75);
  const base=ground?HEX_TILE_CONFIG.height/2+tile/2:(area||point).y+(area?.rise??tile)/2;
  return {x:(area||point).x,y:base-(sheet.anchorY-.5)*height,width,height};
}
