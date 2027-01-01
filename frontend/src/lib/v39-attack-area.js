import {v39HexRay} from "./v39-combat-ray.js";
import {v39MapHexDistance} from "./v39-unit-footprint.js";
import {V39_GACHA_LAYERS} from "./v39-gacha-field-rules.js";

// World maps use offset hexes. The summon field keeps y=0 for map lookups and
// carries height separately, including when two units share the same column.
export const areaCellKey=cell=>`${cell.x},${cell.z??cell.y}`;

// 高度は足元で判定する。地上の大型が上段を占めても飛行扱いにはしない。
export const gachaTargetAltitude=row=>row?.範囲==="円"?"地上":row?.高度;
export function matchesGachaAltitude(row,level){
  const altitude=gachaTargetAltitude(row);
  return !altitude||altitude===(level>0?"空中":"地上");
}
export const areaPreviewColor=(scale,blocked=false)=>blocked?0xef5454:scale<1?0xf08a32:0xffdf57;
// Both the battle and the creator draw the cells left after occlusion.
export function squareAttackEffectGeometry(area){
  const tiles=[...area.cells.values()].filter(cell=>!cell.blocked||cell.structure)
    .map(({x,y,z})=>({x,y,z}));
  return {aimedTile:area.aim,effectAreaTiles:tiles,attackArea:true,radialArea:area.radial,
    effectRangeEnd:area.directional?area.end:undefined};
}
export function areaConfirmationKey(area,aim){
  if(!area.directional)return areaCellKey(aim);
  return [...area.cells].map(([key,cell])=>key+":"+(cell.blocked?0:cell.scale)).join("|");
}
export function areaConfirmationMessage(area){
  if(area.wallTiles)return `壁 ${area.wallTiles.length}マス / 同じ終点を再タップで設置`;
  if(area.forest)return `森化 ${area.size}マス・全体雷雨 / 同じマスで確定`;
  if(!area.size)return "遮蔽で届きません";
  const rates=new Set();
  for(const cell of area.cells.values())if(!cell.blocked)rates.add(Math.round(cell.scale*10000)/100);
  const power=rates.size?"威力 "+[...rates].sort((a,b)=>b-a).join("%・")+"%":"設置物";
  return `${power} / 同じ${area.directional?"方向":"マス"}で確定`;
}

function squareRay(from,to,length){
  const dx=to.x-from.x,dz=to.z-from.z;
  const steps=Math.max(Math.abs(dx),Math.abs(dz));
  if(!steps)return [];
  return Array.from({length},(_,i)=>({
    x:from.x+Math.round(dx*(i+1)/steps),y:0,z:from.z+Math.round(dz*(i+1)/steps)
  }));
}

// Advance along a distance ring, never adding the preceding/following row.
// Widths are 1, 2, 3, ... with half cells at both ends of even rows.
function addRow(center,distance,width,adjacent,depth,add){
  add(center,1);
  const seen=new Set([areaCellKey(center)]);
  let edge=[center];
  for(let offset=1;offset<=Math.floor(width/2);offset++){
    const next=[];
    for(const tile of edge)for(const neighbor of adjacent(tile)){
      const key=areaCellKey(neighbor);
      if(seen.has(key)||depth(neighbor)!==distance)continue;
      seen.add(key);
      next.push(neighbor);
      add(neighbor,offset*2===width ? .5 : 1);
    }
    edge=next;
  }
}

export const pillarBaseLevel=(row,aim)=>["上昇烈風","青色噴流","巨大雷噴流"].includes(row?.名前)?aim?.z??0:0;

export function buildV39AttackCells({map,origin,body,aim,segmentStart,range,type,splash,height,pillarBase=0,deadZone,edgeScale,
  neighbors,within}){
  const vertical=origin.z!==undefined;
  const distance=vertical?(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))
    :(a,b)=>v39MapHexDistance(map,a,b);
  const adjacent=vertical?tile=>[
    {...tile,x:tile.x-1},{...tile,x:tile.x+1},{...tile,z:tile.z-1},{...tile,z:tile.z+1}
  ]:neighbors;
  const depth=tile=>distance(origin,tile);
  const candidates=new Map();
  const valid=tile=>!vertical||tile.x>=0&&tile.x<map.w&&tile.z>=0&&tile.z<V39_GACHA_LAYERS;
  const add=(tile,ratio,from=origin,d=distance(from,tile),axis=false)=>{
    if(!valid(tile)||d<=deadZone||d>range)return;
    const scale=ratio*(d===range?edgeScale:1);
    const key=areaCellKey(tile);
    if(scale>(candidates.get(key)?.scale??0))candidates.set(key,{...tile,scale,from,axis});
  };
  function disk(center,radius,visit){
    if(!vertical){
      for(const tile of within(center,radius).values())visit(tile,tile.distance);
      return;
    }
    for(let x=Math.max(0,center.x-radius);x<=Math.min(map.w-1,center.x+radius);x++){
      for(let z=0;z<V39_GACHA_LAYERS;z++){
        const tile={x,y:0,z},d=distance(center,tile);
        if(d<=radius)visit(tile,d);
      }
    }
  }
  const radial=type==="around"||type==="all"||type==="ground";
  if(radial){
    const occupied=new Set(body.map(areaCellKey));
    for(const part of body)disk(part,range,(tile,d)=>{
      if(vertical&&type==="ground"&&tile.z!==0)return;
      if(!occupied.has(areaCellKey(tile)))add(tile,1,part,d);
    });
  }else if(vertical&&["column","row","segment"].includes(type)){
    // Both endpoints are selected inside the caster's reach. Keep each cell's
    // origin on the caster's body for the usual cover and range checks.
    const cells=type==="column"
      ?Array.from({length:V39_GACHA_LAYERS},(_,z)=>({...aim,z}))
      :type==="row"?Array.from({length:map.w},(_,x)=>({...aim,x}))
      :[segmentStart,...squareRay(segmentStart,aim,distance(segmentStart,aim))];
    for(const tile of cells){
      const from=body.reduce((best,part)=>distance(part,tile)<distance(best,tile)?part:best);
      add(tile,1,from);
    }
  }else if(vertical&&type==="front"&&height>0){
    // 前方の高さは地表から数える。六角マスの幅3と照準の傾きから独立させる。
    const dx=Math.sign(aim.x-origin.x);
    for(let d=1;dx&&d<=range;d++){
      for(let z=0;z<Math.min(height,V39_GACHA_LAYERS);z++){
        add({x:origin.x+dx*d,y:0,z},1,origin,d,z===0);
      }
    }
  }else if(["fan","front","line"].includes(type)){
    const line=vertical?squareRay(origin,aim,range):v39HexRay(map,origin,aim,range);
    for(const [index,center] of line.entries()){
      const d=index+1;
      addRow(center,d,type==="fan"?d:type==="front"?3:1,adjacent,depth,
        (tile,ratio)=>add(tile,ratio,origin,d,tile===center));
    }
  }
  if(vertical&&type==="pillar"){
    // Each layer uses the same horizontal blast falloff.
    const radius=Math.ceil(splash.value);
    for(let x=Math.max(0,aim.x-radius);x<=Math.min(map.w-1,aim.x+radius);x++){
      const ratio=Math.min(1,splash.value-Math.abs(aim.x-x)+1);
      for(let z=pillarBase;z<Math.min(pillarBase+Number(height),V39_GACHA_LAYERS);z++){
        add({x,y:0,z},ratio,origin,depth(aim));
      }
    }
  }else if(type==="circle"||splash.value>0){
    const radius=Math.max(type==="circle"?1:0,Math.ceil(splash.value));
    disk(aim,radius,(tile,d)=>{
      const ratio=type==="circle"&&d<=1?1:Math.min(1,splash.value-d+1);
      // A blast may extend past the last aimable cell, retaining its edge penalty.
      add(tile,ratio,origin,Math.min(depth(tile),range));
    });
  }
  return candidates;
}
