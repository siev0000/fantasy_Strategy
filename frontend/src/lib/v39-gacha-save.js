import {resolveSoulClass} from "./game-data-registry.js";
import {validGachaApOrder} from "../v39/combat/v39-gacha-ap-order.js";
import {getV39UnitMonsterSkills} from './v39-monster-skills.js';
import {normalizeV39AccessoryReward} from "./v39-equipment-rules.js";
import {normalizeV39GachaExploration} from "./v39-gacha-exploration.js";
import {migrateV39LegacyGiantFormSave} from "./v39-legacy-giant-form-save.js";
import {normalizeV39LegacyCombatSave} from "./v39-legacy-combat-save.js";
import {applyV39DerivedCharacterData} from "../v39/unit/v39-character-derived-rules.js";
import {applyV39GachaEquipment} from "./v39-gacha-equipment.js";
import {redistributeV39SavedFusionLevels} from "./v39-monster-fusion-growth.js";
import {resolveV39TransformationMaxHp,resolveV39TransformationSizeBonus,scaleV39TransformationHp} from "./v39-transformation.js";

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
      if(match.apOrder!=null&&(![0,1].includes(match.firstSide)||!validGachaApOrder(match.apOrder,players)))return null;
    }
  }
  const reward=value.pendingReward;
  const choices=reward?.choices;
  if(reward&&typeof reward!=='string'&&
    !(typeof reward.difficultyId==='string'&&Array.isArray(choices)&&choices.length>=1&&choices.length<=3&&
      new Set(choices.map(choice=>choice?.id)).size===choices.length&&choices.every(choice=>
        /^streak-[1-3]$/.test(choice?.id)&&(choice.kind==="accessory"?Boolean(normalizeV39AccessoryReward(choice.item)):
        (!choice.kind||choice.kind==="unit")&&typeof choice.species==='string'&&choice.species&&
        Number.isInteger(choice.level)&&choice.level>0&&[2,3,4].includes(choice.rarity)))))return null;
  return {version,units,selectedId:includesUnit(units,value.selectedId)?value.selectedId:'',
    mixedFusionSpecies:[...new Set(value.mixedFusionSpecies.filter(name=>typeof name==='string'&&name))],
    battle:battle||null,pendingReward:reward||'',
    exploration};
}

export function inspectV39GachaSave(){
  try{
    const raw=localStorage.getItem(storageKey);
    if(raw===null)return {status:"missing"};
    const progress=parseV39GachaSave(raw,{throwOnError:true});
    return {status:"loaded",progress};
  }catch(error){return {status:"error",reason:error.message};}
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

// Keep large rosters and battle snapshots out of the legacy localStorage slot.
export function openV39GachaAutosave(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("v39-gacha-autosave",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("progress");
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>db.close();
      // Transactions on this store commit in order, including a reset after a pending write.
      function run(mode,operation){
        return new Promise((done,fail)=>{
          const transaction=db.transaction("progress",mode);
          const action=operation(transaction.objectStore("progress"));
          transaction.oncomplete=()=>done(action.result);
          transaction.onabort=()=>fail(transaction.error);
        });
      }
      resolve({
        read:()=>run("readonly",store=>store.get("current")),
        write:json=>run("readwrite",store=>store.put(json,"current")),
        clear:()=>run("readwrite",store=>store.delete("current")),
        close:()=>db.close()
      });
    };
  });
}

/** Shared format for browser checkpoints and explicit file saves. */
export function serializeV39GachaSave(progress){
  const normalized=normalizeV39GachaSave({...progress,version});
  if(!normalized)throw new Error("召喚バトルのセーブデータが無効です。");
  return JSON.stringify(normalized);
}
function refreshSavedAbilities(progress){
  // Older saves can contain additive resistances and abilities calculated before passive SIZ was applied.
  const refresh=(units,runtime,turn,owned=false)=>units.map(unit=>{
    if(!unit.derivedCharacter?.ok)return unit;
    const savedUnit=unit;
    if(owned)unit=redistributeV39SavedFusionLevels(unit);
    const redistributed=unit!==savedUnit;
    unit=applyV39GachaEquipment(unit);
    const updated=applyV39DerivedCharacterData(unit);
    if(!updated.derivedCharacter?.ok)return redistributed?savedUnit:unit;
    const missingSkills=getV39UnitMonsterSkills(savedUnit).some(name=>!savedUnit.acquiredSkillNames?.includes(name)
      ||!savedUnit.techniques?.some(row=>row.name===name));
    if(missingSkills){
      // Recalculate passive effects as well as actions, retaining manually added techniques.
      const merge=(current,saved)=>[
        ...current,...(saved??[]).filter(row=>!current.some(skill=>skill.name===row.name))
      ];
      updated.techniques=merge(updated.techniques,savedUnit.techniques);
      updated.derivedCharacter.techniques=merge(updated.derivedCharacter.techniques,savedUnit.derivedCharacter.techniques);
    }
    const effects=runtime?.activeEffectsByUnitId?.[unit.id]??[];
    const transformation=effects.find(effect=>effect.stackGroup==='transformation'&&effect.expiresAtTurn>turn);
    const passiveSizeChanged=Boolean(unit.derivedCharacter.passiveBonuses?.status?.SIZ||unit.golemBuild?.bonuses?.status?.SIZ);
    const transformBonus=resolveV39TransformationSizeBonus(updated,transformation);
    if(transformation&&(redistributed||passiveSizeChanged||transformBonus)){
      transformation.baseMaxHp=redistributed||passiveSizeChanged?updated.maxHp:transformation.baseMaxHp??updated.maxHp;
      const maxHp=resolveV39TransformationMaxHp(transformation.baseMaxHp,
        updated.status.SIZ,transformation.sizeSpec,transformBonus);
      return scaleV39TransformationHp({...updated,maxHp:unit.maxHp,hp:unit.hp,currentHp:unit.currentHp},maxHp);
    }
    if(missingSkills&&transformation)return {...updated,maxHp:savedUnit.maxHp,hp:savedUnit.hp,currentHp:savedUnit.currentHp};
    if(redistributed||missingSkills||passiveSizeChanged||unit.gachaAccessoryCustomized&&!transformation)return updated;
    const currentTechniques=new Map(updated.techniques.filter(row=>row.source).map(row=>[row.name,row]));
    const refreshTechniques=rows=>rows?.map(row=>currentTechniques.get(row.name??row.source?.名前??row.名前)??row);
    return {...unit,resistances:updated.resistances,techniques:refreshTechniques(unit.techniques),
      derivedCharacter:{...unit.derivedCharacter,resistances:updated.derivedCharacter.resistances,
        techniques:refreshTechniques(unit.derivedCharacter.techniques)}};
  });
  progress.units=refresh(progress.units,undefined,undefined,true);
  const expedition=progress.exploration.expedition;
  if(expedition?.encounter?.enemies)expedition.encounter.enemies=refresh(expedition.encounter.enemies);
  const battle=progress.battle;
  if(battle){
    battle.members=refresh(battle.members,undefined,undefined,true);
    battle.rounds=battle.rounds.map(refresh);
    const matchState=battle.checkpoint?.match.state;
    for(const player of matchState?.players??[]){
      const faction=player.factionState;
      faction.units=refresh(faction.units,faction.combatRuntime,matchState.timeline?.turnNumber,player.id==='gacha-player');
    }
  }
  return progress;
}

export function parseV39GachaSave(text,{throwOnError=false}={}){
  try{
    let data;
    try{data=JSON.parse(text);}
    catch{throw new Error("セーブJSONを読み取れませんでした。");}
    const progress=normalizeV39GachaSave(data);
    if(!progress)throw new Error("無効または非対応の召喚バトルのセーブです。");
    const migrated=migrateV39LegacyGiantFormSave(normalizeV39LegacyCombatSave(progress,"召喚バトル"),applyV39DerivedCharacterData,resolveSoulClass);
    return refreshSavedAbilities(migrated);
  }catch(error){
    if(throwOnError)throw error;
    return null;
  }
}
function gachaSaveFilename(name,now=new Date()){
  const title=String(name??"").trim().replace(/\.json$/i,"")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g,"").replace(/^[. ]+|[. ]+$/g,"")||"召喚";
  const pad=value=>String(value).padStart(2,"0");
  const day=now.getFullYear()+pad(now.getMonth()+1)+pad(now.getDate());
  return `${title}_${day}_${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

export function downloadV39GachaSave(progress,name){
  const json=serializeV39GachaSave(progress);
  const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
  const link=document.createElement("a");
  try{
    link.href=url;
    link.download=gachaSaveFilename(name);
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
