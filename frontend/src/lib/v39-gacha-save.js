import {normalizeV39GachaExploration} from "./v39-gacha-exploration.js";

const storageKey='v39-gacha-battle-save-v1';
const version=1;

const hasUnits=units=>Array.isArray(units)&&units.length>0
  &&units.every(unit=>unit&&typeof unit.id==='string'&&unit.id&&typeof unit.race==='string')
  &&new Set(units.map(unit=>unit.id)).size===units.length;
const includesUnit=(units,id)=>units.some(unit=>unit.id===id);

export function normalizeV39GachaSave(value){
  if(value?.version!==version||!Array.isArray(value.mixedFusionSpecies)
    ||!(hasUnits(value.units)||Array.isArray(value.units)&&value.units.length===0))return null;
  const {units,battle}=value;
  const exploration=normalizeV39GachaExploration(value.exploration??{},units,value.selectedId);
  if(battle){
    const {rounds,roundIndex,members,selectedId,checkpoint}=battle;
    if(!Array.isArray(rounds)||!rounds.length||!rounds.every(hasUnits)||!Number.isInteger(roundIndex)
      ||roundIndex<0||roundIndex>=rounds.length||!hasUnits(members)||!includesUnit(members,selectedId))return null;
    if(battle.kind==="exploration"&&!hasUnits(exploration.expedition?.encounter?.enemies))return null;
    if(checkpoint){
      const match=checkpoint.match;
      const players=match?.state?.players;
      if(!Array.isArray(players)||players.length!==2||!Number.isInteger(match.state.timeline?.turnNumber)
        ||!players.every(player=>hasUnits(player?.factionState?.units)
          &&includesUnit(player.factionState.units,player.factionState.selectedUnitId)))return null;
    }
  }
  return {version,units,selectedId:includesUnit(units,value.selectedId)?value.selectedId:'',
    mixedFusionSpecies:[...new Set(value.mixedFusionSpecies.filter(name=>typeof name==='string'&&name))],
    battle:battle||null,pendingReward:typeof value.pendingReward==='string'?value.pendingReward:'',
    exploration};
}

export function readV39GachaSave(){
  try{return normalizeV39GachaSave(JSON.parse(localStorage.getItem(storageKey)||'null'));}
  catch{return null;}
}

export function writeV39GachaSave(progress){
  try{
    const payload=normalizeV39GachaSave({...progress,version});
    if(!payload)return false;
    localStorage.setItem(storageKey,JSON.stringify(payload));
    return true;
  }catch{return false;}
}
