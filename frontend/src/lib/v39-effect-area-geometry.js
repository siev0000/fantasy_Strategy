import { HEX_TILE_CONFIG } from "./phaser-map-panel-config.js";

// The battle camera uses one hex width for both axes, with altitude zero
// centred half a square above the ground.
export function gachaEffectCenter({x,z}){
  const {width,height}=HEX_TILE_CONFIG;
  return {x:(x+.5)*width,y:height/2-z*width};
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
