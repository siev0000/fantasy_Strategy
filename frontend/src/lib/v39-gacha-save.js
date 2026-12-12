import {normalizeV39GachaExploration} from "./v39-gacha-exploration.js";
import {migrateV39LegacyGiantFormSave} from "./v39-legacy-giant-form-save.js";
import {applyV39DerivedCharacterData} from "../v39/unit/v39-character-derived-rules.js";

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

export function inspectV39GachaSave(){
  try{
    const raw=localStorage.getItem(storageKey);
    if(raw===null)return {status:"missing"};
    const progress=parseV39GachaSave(raw);
    return progress?{status:"loaded",progress}:{status:"error"};
  }catch{return {status:"error"};}
}

export function readV39GachaSave(){
  return inspectV39GachaSave().progress??null;
}

export function createV39GachaSaver({isolated=()=>false}={}){
  let pending=null;
  let failed=false;
  function retry(){
    if(isolated())return true;
    if(!failed)return true;
    if(pending===null)return false;
    try{
      localStorage.setItem(storageKey,pending);
      pending=null;
      failed=false;
    }catch{return false;}
    return true;
  }
  return {
    get failed(){return failed;},
    get canRetry(){return pending!==null;},
    save(progress){
      if(isolated())return true;
      pending=null;
      failed=true;
      try{
        const payload=normalizeV39GachaSave({...progress,version});
        if(payload)pending=JSON.stringify(payload);
      }catch{}
      return retry();
    },
    retry
  };
}

export function writeV39GachaSave(progress){
  return createV39GachaSaver().save(progress);
}


// The recovery screen is the only UI that can replace an unreadable save.
export function replaceV39GachaSave(progress,confirm){
  if(!confirm())return "cancelled";
  return writeV39GachaSave(progress)?"saved":"error";
}

/** Explicit file saves; the legacy browser slot is never loaded automatically. */
export function serializeV39GachaSave(progress){
  const normalized=normalizeV39GachaSave({...progress,version});
  if(!normalized)throw new Error("召喚バトルのセーブデータが無効です。");
  return JSON.stringify(normalized);
}
export function parseV39GachaSave(text){
  try{
    const progress=normalizeV39GachaSave(JSON.parse(text));
    return migrateV39LegacyGiantFormSave(progress,applyV39DerivedCharacterData);
  }catch{return null;}
}
export function downloadV39GachaSave(progress){
  const json=serializeV39GachaSave(progress);
  const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
  const link=document.createElement("a");
  try{
    link.href=url;
    link.download="fantasy-strategy-gacha-"+new Date().toISOString().replace(/[:.]/g,"-")+".json";
    document.body.append(link);
    link.click();
  }finally{
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return json;
}
export function clearV39GachaLegacySave(){
  try{localStorage.removeItem(storageKey);return true;}catch{return false;}
}
