import {computeSkillScaledTriplet} from "./skill-power.js";
import {applyV39DisasterDamage} from "./v39-disaster-damage.js";
import {v39WallStepHeight} from "./v39-defense-rules.js";
import {canUnitEnterV39Tile} from "./v39-terrain-traversal.js";
import {getV39UnitFootprint,isV39FootprintOnMap} from "./v39-unit-footprint.js";
import {resolveV39Siz} from "./v39-siz-status-rules.js";

const alive=unit=>unit.state!=="死亡"&&Number(unit.hp??unit.currentHp)>0;
const center=tiles=>(tiles[0].x+tiles.at(-1).x)/2;
const overlaps=(a,b)=>a.some(p=>b.some(q=>p.x===q.x));

// The two bodies may overlap during separation. Other bodies and walls block the push.
function pushAnchor(map,state,moving,other,bodies,random){
  const direction=Math.sign(center(moving.tiles)-center(other.tiles))||(random()<.5?-1:1);
  const obstacles=bodies.filter(body=>body!==moving&&body!==other&&alive(body.unit)
    &&(body.side!==moving.side||!map.gachaVerticalGap(moving.unit,body.unit,state)));
  const shift=dx=>moving.tiles.map(p=>({...p,x:p.x+dx}));
  const legal=tiles=>isV39FootprintOnMap(tiles,map)
    &&tiles.every(p=>canUnitEnterV39Tile(map,p.x,p.y,moving.unit))
    &&!obstacles.some(body=>overlaps(tiles,body.tiles))
    &&!map.defenseStructures.some(w=>w.hp>0&&w.edge&&tiles.some(t=>t.x===w.edge.from.x)&&tiles.some(t=>t.x===w.edge.to.x));
  for(const sign of [direction,-direction]){
    let previous=moving.tiles;
    for(let i=1;i<map.w;i++){
      const tiles=shift(i*sign);
      if(!legal(tiles)||tiles.some((p,j)=>v39WallStepHeight(map,previous[j],p)>0))break;
      if(!overlaps(tiles,other.tiles))return moving.unit.x+i*sign;
      previous=tiles;
    }
  }
  // Neither direction is open. Use the nearest legal space without pushing a third unit.
  for(let i=1;i<map.w;i++)for(const sign of [direction,-direction]){
    const tiles=shift(i*sign);
    if(legal(tiles)&&!overlaps(tiles,other.tiles))return moving.unit.x+i*sign;
  }
  return null;
}

// The map already stores the landing altitude. Check contacts from top to bottom.
export function resolveV39GachaLanding(state,map,side,unit,fromLevel,reserveWorldId,random=Math.random){
  const level=map.gachaAltitude(unit);
  const bodies=state.players.flatMap((player,index)=>player.factionState.units
    .filter(u=>alive(u)&&u.worldId===unit.worldId&&!u.mountId)
    .map(u=>({side:index,unit:u,tiles:getV39UnitFootprint(u,map,state)})));
  const falling=bodies.find(b=>b.unit.id===unit.id);
  if(!falling)return null;
  const contacts=bodies.filter(b=>b.side===side&&b!==falling&&map.gachaAltitude(b.unit)<fromLevel)
    .map(body=>({body,top:map.gachaAltitude(body.unit)+map.gachaBodyHeight(body.unit,state)-1}))
    .filter(hit=>hit.top>=level).sort((a,b)=>b.top-a.top);
  const entries=[],messages=[],changes=new Map();
  const siz=resolveV39Siz(map.resolveUnitSiz(unit,state));
  for(const {body,top} of contacts){
    if(!alive(falling.unit)||falling.unit.worldId===reserveWorldId)break;
    if(!overlaps(falling.tiles,body.tiles))continue;
    const otherSiz=resolveV39Siz(map.resolveUnitSiz(body.unit,state));
    const lighter=siz<otherSiz||siz===otherSiz&&random()<.5?falling:body;
    const heavier=lighter===falling?body:falling;
    const x=pushAnchor(map,state,lighter,heavier,bodies,random);
    const destination={x:x??-1,position:[x??-1,0],worldId:x===null?reserveWorldId:unit.worldId};
    lighter.unit={...lighter.unit,...destination};
    lighter.tiles=x===null?[]:getV39UnitFootprint(lighter.unit,map,state);
    if(lighter.unit.riderId)changes.set(lighter.unit.riderId,destination);
    const stages=Math.max(1,fromLevel-top);
    const {power}=computeSkillScaledTriplet({全威力:50*stages,判定:"SIZ"},{SIZ:siz});
    const results=[];
    for(const victim of [falling,body]){
      const {unit:next,entry}=applyV39DisasterDamage(victim.unit,{power,element:"打撃"},state.timeline.turnNumber,"落下衝突",random);
      changes.set(next.id,next);
      victim.unit=next;
      if(entry)entries.push({...entry,forcedMovementCollision:true,collisionPower:power});
      results.push(`${next.name} ${entry?.damage??0}`);
    }
    messages.push(`落下衝突 ${stages}段 / ${results.join("・")} / ${lighter.unit.name}${x===null?"は控えへ":"を押し出し"}`);
  }
  if(!messages.length)return null;
  const units=state.players[side].factionState.units.map(u=>changes.has(u.id)?{...u,...changes.get(u.id)}:u);
  return {units,entries,summary:messages.join("、")};
}
