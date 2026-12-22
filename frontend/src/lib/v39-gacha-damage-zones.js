import {resolveSkillBasePower} from "./skill-power.js";
import {hasV39SkillEffect} from "./v39-combat-ray.js";
import {parseV39TurnCount} from "./v39-turn-timing.js";
import {getV39UnitFootprint} from "./v39-unit-footprint.js";

// A status-only placement (e.g. smoke) is not a damage zone.
export function isV39DamagePlacement(row){
  return (hasV39SkillEffect(row,"設置")||hasV39SkillEffect(row,"ダメージ設置"))
    &&parseV39TurnCount(row.効果時間)>0&&resolveSkillBasePower(row)>0;
}

export function placeV39DamageZone(map,attacker,row,area,turn){
  const columns=[...area.keys()].map(key=>Number(key.split(",")[0])).sort((a,b)=>a-b);
  const zone={
    id:`zone-${turn}-${map.damageZones.length}`,name:row.名前,columns,
    skillRow:row,sourceId:attacker.id,sourceName:attacker.name,sourceStatus:attacker.status,
    expiresAtTurn:turn+parseV39TurnCount(row.効果時間)
  };
  map.damageZones.push(zone);
  return zone;
}

// All movement on the summon field is horizontal. Sweep the whole footprint once
// per zone, even if a charge crosses several columns or both feet are inside.
export function touchesV39DamageZone(zone,unit,map,state,previous){
  const body=getV39UnitFootprint(unit,map,state);
  if(!previous)return body.some(p=>zone.columns.includes(p.x));
  const dx=previous.x-unit.x;
  if(!dx||body.some(p=>zone.columns.includes(p.x+dx)))return false;
  return body.some(p=>zone.columns.some(x=>x>=Math.min(p.x,p.x+dx)&&x<=Math.max(p.x,p.x+dx)));
}
