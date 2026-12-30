import { HEX_TILE_CONFIG } from "./phaser-map-panel-config.js";

// The battle camera uses one hex width for both axes, with altitude zero
// centred half a square above the ground.
export function gachaEffectCenter({x,z}){
  const {width,height}=HEX_TILE_CONFIG;
  return {x:(x+.5)*width,y:height/2-z*width};
}

// 大きい直線・大きい拡散の128px原画で、噴流が占める高さの目安（透明部を除く）。
function breathInkHeight(sheet,fan){
  if(!fan)return 26;
  if(sheet.startsWith("植物"))return 36;
  if(/^(雷|音)/.test(sheet))return 44;
  if(/^(重力|力場)/.test(sheet))return 54;
  return 64;
}

// 噴き出しは約11px、先端は約109px。透明な部分を口元と着弾点の外へ出す。
function breathEndpoints(mouth,tip){
  const px=(tip.x-mouth.x)/98,py=(tip.y-mouth.y)/98;
  return {from:{x:mouth.x-11*px,y:mouth.y-11*py},to:{x:tip.x+19*px,y:tip.y+19*py}};
}

export function fitV39BreathSheet(sheet,mouth,origin,end,centers,{gacha=false,singleTarget}={}){
  if(gacha&&singleTarget)return breathEndpoints(mouth,singleTarget);
  const fan=sheet.endsWith("／大きい拡散");
  if(!fan&&!sheet.endsWith("／大きい直線")&&!gacha)return null;
  const bounds=projectV39EffectArea(origin,end,centers,fan,gacha);
  if(!bounds)return null;
  return {...breathEndpoints(mouth,bounds.tip),diameter:bounds.width*128/breathInkHeight(sheet,fan)};
}

// Project the visible cells along and across the cast direction before
// allowing for the transparent border specific to each sheet.
export function projectV39EffectArea(origin,end,centers,fan,gacha){
  const dx=end.x-origin.x,dy=end.y-origin.y,length=Math.hypot(dx,dy);
  if(!length)return null;
  const ux=dx/length,uy=dy/length;
  const cell=HEX_TILE_CONFIG.width;
  let left=0,right=0,reach=0;
  // 射線と垂直な方向に投影。地面・上限・遮蔽で扇の片側が欠けた場合も
  // 口元を固定し、先端だけを実際に届くマスの中央へ寄せる。
  for(const point of centers){
    const x=point.x-origin.x,y=point.y-origin.y;
    reach=Math.max(reach,x*ux+y*uy);
    if(fan){
      const side=y*ux-x*uy;
      left=Math.min(left,side);
      right=Math.max(right,side);
    }
  }
  if(!reach)return null;
  if(gacha)reach+=cell*.5*(Math.abs(ux)+Math.abs(uy));
  const offset=(left+right)/2;
  const tipX=origin.x+ux*reach-uy*offset,tipY=origin.y+uy*reach+ux*offset;
  return {tip:{x:tipX,y:tipY},width:right-left+cell};
}

// 再生エフェクトと常設結界で共通の、全対象マスを包む重心・外接円。
export function resolveV39EffectAreaGeometry(tiles, coverageScale = 1) {
  const {width,height,rowStep,oddRowOffsetX} = HEX_TILE_CONFIG;
  if(tiles[0]?.z!==undefined){
    const columns=tiles.map(tile=>tile.x),levels=tiles.map(tile=>tile.z);
    const left=Math.min(...columns),right=Math.max(...columns);
    const top=Math.max(...levels),bottom=Math.min(...levels);
    const span=(right-left+1)*width,rise=(top-bottom+1)*width;
    return {...gachaEffectCenter({x:(left+right)/2,z:(top+bottom)/2}),
      span,rise,diameter:Math.max(span,rise)};
  }
  const centers = tiles.map(tile=>({
    x:tile.x*width+(tile.y%2 ? oddRowOffsetX : 0)+width/2,
    y:tile.y*rowStep+height/2
  }));
  const x=centers.reduce((sum,p)=>sum+p.x,0)/centers.length;
  const y=centers.reduce((sum,p)=>sum+p.y,0)/centers.length;
  const corners=[[0,-height/2],[width/2,height/2-rowStep],[width/2,rowStep-height/2],
    [0,height/2],[-width/2,rowStep-height/2],[-width/2,height/2-rowStep]];
  const radius=Math.max(...centers.flatMap(center=>corners.map(([dx,dy])=>Math.hypot(center.x+dx-x,center.y+dy-y))));
  return {x,y,diameter:radius*2*coverageScale};
}
