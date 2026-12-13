import config from "../../../config/v39-gacha-exploration.json";
import {settleV39BattleSplits} from "./v39-slime-split.js";
import {getGameDataRows} from "./game-data-registry.js";
import {getV39FusionRecipes,matchesV39EncounterFusionMaterials} from "./v39-monster-fusion.js";
import {countV39GachaDefeats,drawV39GachaUnits} from "./v39-gacha-rules.js";
import {normalizeV39EquipmentInventory} from "./v39-equipment-rules.js";
import {parseV39EnemyClassComposition,resolveV39EnemyClassGrowth} from "./v39-enemy-class-composition.js";
import {resolveV39UnitExpDisplay,resolveV39UnitTotalExpForLevel} from "./v39-unit-experience.js";
import {getV39EnemySpawnDefinitions,createV39EventEnemy} from "../v39/ai/v39-enemy-spawn.js";
import {applyV39DerivedCharacterData} from "../v39/unit/v39-character-derived-rules.js";

export const V39_GACHA_EXPLORATION=config;
const partyCount=6;
const living=unit=>unit?.hp>0&&unit.state!=="死亡";
const pick=(rows,random)=>rows[Math.floor(random()*rows.length)];
const randomInteger=(min,max,random)=>min+Math.floor(random()*(max-min+1));
const threatNames=["通常戦","強敵戦","希少戦"];

export function normalizeV39GachaExploration(value,units,selectedId) {
  const party=units.filter(living).slice(0,config.partyLimit).map(unit=>unit.id);
  if(party.includes(selectedId))party.unshift(party.splice(party.indexOf(selectedId),1)[0]);
  const ids=new Set(units.map(unit=>unit.id));
  return {
    activeParty:Number.isInteger(value?.activeParty)&&value.activeParty>=0&&value.activeParty<partyCount?value.activeParty:0,
    parties:Array.from({length:partyCount},(_,i)=>Array.isArray(value?.parties?.[i])
      ?[...new Set(value.parties[i].filter(id=>ids.has(id)))].slice(0,config.partyLimit):i===0?party:[]),
    tickets:Math.max(0,Math.trunc(Number(value?.tickets)||0)),
    drawBox:config.drawBoxes.some(box=>box.id===value?.drawBox)?value.drawBox:config.drawBoxes[0].id,
    inventory:normalizeV39EquipmentInventory(value?.inventory),
    recipes:Array.isArray(value?.recipes)?[...new Set(value.recipes)]:[],
    pendingFusionSkillLogs:Array.isArray(value?.pendingFusionSkillLogs)
      ? value.pendingFusionSkillLogs.filter(row=>typeof row?.message==="string"&&typeof row?.skills==="string").slice(0,100)
      : [],
    clearedDepths:value?.clearedDepths&&typeof value.clearedDepths==="object"?value.clearedDepths:{},
    shrines:Array.isArray(value?.shrines)?[...new Set(value.shrines)]:[],
    automaticRevival:value?.automaticRevival!==false,
    starterConfirmed:value?.started===true||value?.starterConfirmed===true
      ||(value!=null&&value.starterConfirmed==null&&units.length>0),
    started:value?.started===true,
    cleared:value?.cleared===true,
    expedition:value?.expedition??null
  };
}

export function recordV39GachaFusionSkillLog(progress,{unitName,newSkillNames}){
  if(!newSkillNames.length)return;
  const entry={message:`合成 · ${unitName}がスキルを獲得`,skills:newSkillNames.join("、")};
  progress.pendingFusionSkillLogs=[entry,...(progress.pendingFusionSkillLogs??[])].slice(0,100);
}

export function getV39GachaParty(progress,units) {
  const byId=new Map(units.map(unit=>[unit.id,unit]));
  return progress.parties[progress.activeParty].map(id=>byId.get(id)).filter(living);
}

export function updateV39GachaParty(progress, units, ids, {encounter}={}) {
  const expedition=progress.expedition;
  if (expedition && (!encounter || expedition.encounter!==encounter || expedition.finished)) return false;
  const byId=new Map(units.map(unit=>[unit.id,unit]));
  if (ids.length>config.partyLimit || new Set(ids).size!==ids.length || ids.some(id=>!byId.has(id))) return false;
  if (expedition) {
    const livingIds=ids.filter(id=>living(byId.get(id)));
    if (!livingIds.length) return false;
    const participants=new Set([...(expedition.partyIds??[]),...livingIds]);
    expedition.partyIds=ids.filter(id=>participants.has(id));
  }
  progress.parties[progress.activeParty]=[...ids];
  return true;
}

export function getV39GachaTicketDrawLimit(progress,ownedCount=0) {
  const freeSlots=Math.max(0,config.rosterLimit-ownedCount);
  return progress.expedition?0:Math.min(freeSlots,Math.floor(Math.min(progress.tickets,config.ticketSpendLimit)/config.ticketCost));
}

export function drawV39GachaTicketUnits(progress,units,{count,random=Math.random,forcedRarity,ignoreRosterLimit=false}={}) {
  if(!Number.isInteger(count)||count<1||count>getV39GachaTicketDrawLimit(progress,ignoreRosterLimit?0:units.length))return [];
  const box=config.drawBoxes.find(row=>row.id===progress.drawBox)??config.drawBoxes[0];
  const drawn=drawV39GachaUnits({...box,random,count,forcedRarity});
  if(drawn.length!==count)return [];
  const ids=new Set(units.map(unit=>unit.id));
  let serial=0;
  return drawn.map(unit=>{
    let id;
    do { id=`gacha-ticket-unit-${++serial}`; } while(ids.has(id));
    return {...unit,id};
  });
}

export function drawV39GachaTicketUnit(progress,units,random=Math.random,{forcedRarity}={}) {
  return drawV39GachaTicketUnits(progress,units,{count:1,random,forcedRarity})[0]??null;
}

function guardianUnit(definition,level) {
  const [main,...sub]=definition.classes;
  const composition=parseV39EnemyClassComposition({種族:main,サブクラス:sub.join(","),Lv_Min:level,Lv_Max:level});
  const growth=resolveV39EnemyClassGrowth(composition,level);
  if(!growth||!composition)return null;
  const unit=applyV39DerivedCharacterData({id:"gacha-exploration-guardian",name:definition.guardian,
    race:composition.race,className:composition.className,level,...growth,...definition.artwork,
    strongFusionResultName:definition.guardian});
  if(!unit.derivedCharacter?.ok)return null;
  return {...unit,hp:unit.maxHp,currentHp:unit.maxHp,ap:100,maxAp:100,state:"生存"};
}

function createEncounterEnemy(row,index,level,random) {
  return createV39EventEnemy({id:`gacha-exploration-enemy-${index}`,name:row.name,
    race:row.race,className:row.className,level,x:0,y:0,random,
    metadata:{sourceDefinitionId:row.definitionId}});
}

function shrineMinions(terrain,random) {
  const level=config.shrineMinionLevel;
  const rows=getV39EnemySpawnDefinitions(terrain).filter(row=>!row.composition.entries||row.minLevel<=level);
  const remaining=[...rows];
  const units=[];
  while(units.length<config.shrineMinionCount){
    if(!remaining.length){
      if(!units.length)return [];
      remaining.push(...rows);
    }
    const [row]=remaining.splice(Math.floor(random()*remaining.length),1);
    const enemy=createEncounterEnemy(row,units.length,level,random);
    if(!enemy)continue;
    const unit=enemy.level===level?enemy:applyV39DerivedCharacterData({...enemy,level});
    if(!unit.derivedCharacter?.ok)continue;
    units.push({...unit,hp:unit.maxHp,currentHp:unit.maxHp});
    for(let index=remaining.length-1;index>=0;index--){
      if(remaining[index].name===row.name)remaining.splice(index,1);
    }
  }
  return units;
}

export function createV39GachaEncounter({region,depth,shrineId,final=false},progress,random=Math.random,{testMode=false}={}) {
  if(shrineId||final){
    const shrine=final?config.finalBoss:config.shrines.find(row=>row.id===shrineId);
    const unlocked=final?config.shrines.every(row=>progress.shrines.includes(row.id))
      :shrine&&progress.clearedDepths[shrine.region]===config.regions[shrine.region].max;
    if(!shrine||(!testMode&&!unlocked))return null;
    const unit=guardianUnit(shrine,final?50:40);
    if(!unit)return null;
    const terrain=config.regions[shrine.region];
    const minions=final?[]:shrineMinions(terrain.terrain,random);
    if(!final&&minions.length!==config.shrineMinionCount)return null;
    return {region:shrine.region,field:final?terrain.field:shrine.name,depth:terrain.max,shrineId,final,
      label:shrine.name,threat:2,enemies:[...minions,unit]};
  }
  const terrain=config.regions[region];
  if(!terrain||!Number.isInteger(depth)||depth<terrain.min||depth>terrain.max)return null;
  const [min,max,strongLevel,minUnits,maxUnits]=config.depths[depth];
  const rows=getV39EnemySpawnDefinitions(terrain.terrain);
  if(!rows.length)return null;
  const roll=random();
  const threat=roll<.7?0:roll<.95?1:2;
  const count=randomInteger(minUnits,maxUnits,random);
  const enemies=[];
  for(let index=0;index<count;index++){
    const targetMin=index===0&&threat?strongLevel:min;
    const targetMax=index===0&&threat?strongLevel:max;
    const matching=rows.filter(row=>row.minLevel<=targetMax&&row.maxLevel>=targetMin);
    const legacy=rows.filter(row=>!row.composition.entries);
    const pool=matching.length?matching:legacy;
    if(!pool.length)return null;
    const candidates=[...pool];
    let enemy=null;
    while(candidates.length&&!enemy){
      const [row]=candidates.splice(Math.floor(random()*candidates.length),1);
      const lower=matching.length?Math.max(row.minLevel,targetMin):targetMin;
      const upper=matching.length?Math.min(row.maxLevel,targetMax):targetMax;
      const level=randomInteger(lower,upper,random);
      enemy=createEncounterEnemy(row,index,level,random);
    }
    if(!enemy)return null;
    enemies.push(enemy);
  }
  return {region,depth,field:terrain.field,label:threatNames[threat],threat,enemies};
}

export function scoutV39GachaEncounter(request,progress,units,random=Math.random,{testMode=false}={}) {
  const expedition=progress.expedition;
  const party=getV39GachaParty(progress,units);
  if(!party.length||expedition?.encounter||expedition?.finished)return null;
  const encounter=createV39GachaEncounter(request,progress,random,{testMode});
  if(!encounter)return null;
  progress.started=true;
  progress.expedition={...expedition,region:encounter.region,depth:encounter.depth,
    partyIds:expedition?.partyIds??party.map(unit=>unit.id),encounter};
  return encounter;
}

export function getV39GachaExplorationRecipes() {
  return getGameDataRows("モンスター合成").filter(row=>row.状態==="確定"&&row.合成結果&&row.素材);
}

export function rollV39GachaExplorationLoot(encounter,knownRecipes,random=Math.random,roster=[]) {
  const {depth,threat,enemies=[]}=encounter;
  const recipes=getV39GachaExplorationRecipes().filter(row=>!knownRecipes.includes(row.合成結果));
  let recipe=null;
  if(random()<[.1,.3,1][threat]){
    const known=new Set(knownRecipes);
    const preferred=roster.length&&enemies.length
      ?getV39FusionRecipes({gachaPreparation:true}).filter(row=>!known.has(row.合成結果)
        &&matchesV39EncounterFusionMaterials(row,roster,enemies)).map(row=>row.合成結果)
      :[];
    const candidates=[...new Set(preferred.length?preferred:recipes.map(row=>row.合成結果))];
    if(candidates.length)recipe=pick(candidates,random);
  }
  return {tickets:1+Math.floor(depth/2)+threat,recipes:recipe?[recipe]:[],items:[]};
}

export function mergeV39GachaExplorationLoot(a,b) {
  const defeatTickets=(a?.defeatTickets??0)+(b.defeatTickets??0);
  return {tickets:(a?.tickets??0)+b.tickets,...(defeatTickets?{defeatTickets}:{}),recipes:[...new Set([...(a?.recipes??[]),...b.recipes])],
    items:[...(a?.items??[]),...b.items]};
}

export function carryV39GachaExplorationUnits(units,battleUnits) {
  const latest=new Map(settleV39BattleSplits(battleUnits,units).map(unit=>[unit.id,unit]));
  return units.map(unit=>{
    const battled=latest.get(unit.id);
    if(!battled)return unit;
    const {level,exp,totalExp,expPeakLevel,fusionGrowth,prerequisiteClassLevels}=battled;
    const carried=applyV39DerivedCharacterData({...unit,level,exp,totalExp,expPeakLevel,fusionGrowth,prerequisiteClassLevels});
    const hp=living(battled)?Math.min(carried.maxHp,battled.hp):0;
    return {...carried,hp,currentHp:hp,state:hp>0?"生存":"死亡"};
  });
}

export function settleV39GachaExplorationBattle(progress,units,battleUnits,random=Math.random,{battleEnemies=[]}={}) {
  const expedition=progress.expedition;
  const encounter=expedition?.encounter;
  if(!encounter)return null;
  const next=carryV39GachaExplorationUnits(units,battleUnits);
  const won=battleUnits.some(living);
  const defeatTickets=countV39GachaDefeats(encounter.enemies??[],battleEnemies);
  if(defeatTickets)expedition.loot=mergeV39GachaExplorationLoot(expedition.loot,{tickets:0,defeatTickets,recipes:[],items:[]});
  if(!won){
    bankV39GachaExplorationLoot(progress,expedition.loot);
    progress.expedition=null;
    const partyIds=new Set(expedition.partyIds);
    let lostExp=0;
    const penalized=next.map(unit=>{
      if(!partyIds.has(unit.id))return unit;
      const {exp,need,category}=resolveV39UnitExpDisplay(unit);
      const loss=Math.min(exp,Math.floor(need*config.defeatExpLossRate));
      if(loss<=0)return unit;
      lostExp+=loss;
      const remaining=exp-loss;
      const totalExp=resolveV39UnitTotalExpForLevel(unit.level,category)+remaining;
      return {...unit,exp:remaining,totalExp,status:{...unit.status,exp:remaining,totalExp},
        ...(unit.fusionGrowth?{fusionGrowth:{...unit.fusionGrowth,baseExp:remaining}}:{})};
    });
    return {won,units:penalized,lostExp};
  }
  const known=[...progress.recipes,...(expedition.loot?.recipes??[])];
  expedition.loot=mergeV39GachaExplorationLoot(expedition.loot,rollV39GachaExplorationLoot(encounter,known,random,next));
  if(encounter.shrineId)progress.shrines=[...new Set([...progress.shrines,encounter.shrineId])];
  else if(encounter.final)progress.cleared=true;
  else progress.clearedDepths[encounter.region]=Math.max(progress.clearedDepths[encounter.region]??0,encounter.depth);
  expedition.encounter=null;
  expedition.finished=!!(encounter.shrineId||encounter.final);
  return {won,units:next};
}

export function returnV39GachaExploration(progress,units) {
  const expedition=progress.expedition;
  if(!expedition||expedition.encounter)return units;
  const result=units.map(unit=>{
    if(!expedition.partyIds.includes(unit.id))return unit;
    const hp=living(unit)?unit.maxHp:progress.automaticRevival?Math.max(1,Math.floor(unit.maxHp*config.returnReviveHpFraction)):0;
    const ap=hp>0?unit.maxAp:0;
    return {...unit,hp,currentHp:hp,ap,currentAp:ap,actionPoint:ap,state:hp>0?"生存":"死亡"};
  });
  bankV39GachaExplorationLoot(progress,expedition.loot);
  progress.expedition=null;
  return result;
}

export function bankV39GachaExplorationLoot(progress,loot) {
  if(loot){
    progress.tickets+=(loot.tickets??0)+(loot.defeatTickets??0);
    progress.recipes=[...new Set([...progress.recipes,...loot.recipes])];
    progress.inventory=normalizeV39EquipmentInventory([...progress.inventory,...loot.items]);
  }
}
