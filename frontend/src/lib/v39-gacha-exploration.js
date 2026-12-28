import {resolveSoulTokens} from "./game-data-registry.js";
import {gachaFusionHistory} from "./v39-gacha-fusion-history.js";
import config from "../../../config/v39-gacha-exploration.json";
import {settleV39BattleSplits} from "./v39-slime-split.js";
import {getV39FusionRecipes,matchesV39EncounterFusionMaterials,matchesV39FusionRecipeEnemyMaterial} from "./v39-monster-fusion.js";
import {countV39GachaDefeats,drawV39GachaUnits} from "./v39-gacha-rules.js";
import {normalizeV39EquipmentInventory,rollV39AccessoryReward} from "./v39-equipment-rules.js";
import {parseV39EnemyClassComposition,resolveV39EnemyClassGrowth} from "./v39-enemy-class-composition.js";
import {resolveV39UnitExpDisplay,resolveV39UnitTotalExpForLevel} from "./v39-unit-experience.js";
import {getV39EnemySpawnDefinitions,getV39FactionEnemyDefinitions,createV39EventEnemy} from "../v39/ai/v39-enemy-spawn.js";
import {hasV39MonsterPortrait} from "./map-entity-artwork.js";
import {applyV39DerivedCharacterData} from "../v39/unit/v39-character-derived-rules.js";

export const V39_GACHA_EXPLORATION=config;
const partyCount=6;
const living=unit=>unit?.hp>0&&unit.state!=="死亡";
const pick=(rows,random)=>rows[Math.floor(random()*rows.length)];
const randomInteger=(min,max,random)=>min+Math.floor(random()*(max-min+1));
const encounterRewards=[
  {label:"通常戦",recipeChance:.1,tier2Chance:.5},
  {label:"強敵戦",recipeChance:.3,tier2Chance:.75},
  {label:"希少戦",recipeChance:1,tier2Chance:1}
];
const accessoryChance=threat=>config.accessoryRewards.chanceByThreat[threat]??0;
const accessoryQualityRates=depth=>config.accessoryRewards.qualityByDepth.find(row=>depth<=row.maxDepth)??config.accessoryRewards.qualityByDepth.at(-1);
const defeatTicketsPerEnemy=1;
const winTickets=(depth,threat)=>1+Math.floor(depth/2)+threat;
const uniqueRecipeNames=rows=>[...new Set(rows.map(row=>row.合成結果))];

// 通常出現OFFも召喚の探索・神域・候補表示では同じ抽選対象。
const explorationEnemies=terrain=>getV39EnemySpawnDefinitions(terrain,{gacha:true});

function encounterEnemyPool(rows,min,max,strict=false){
  const matching=rows.filter(row=>row.minLevel<=max&&row.maxLevel>=min);
  return strict||matching.length
    ?matching.map(row=>({row,min:Math.max(row.minLevel,min),max:Math.min(row.maxLevel,max)}))
    :rows.filter(row=>!row.composition.entries).map(row=>({row,min,max}));
}

// 抽選前に候補不足の勢力を除くと、その分が他勢力に振り替わってしまう。
function factionRates(region,depth){
  const entry=config.factionEncounters[region]?.[depth];
  if(!entry?.rate)return [];
  const weights=Object.entries(entry.weights).filter(([,weight])=>weight>0);
  const total=weights.reduce((sum,[,weight])=>sum+weight,0);
  return weights.map(([name,weight])=>({name,percent:entry.rate*weight/total}));
}

function rollFaction(region,depth,random){
  const rates=factionRates(region,depth);
  if(!rates.length)return null;
  const roll=random()*100;
  let end=0;
  for(const {name,percent} of rates){
    end+=percent;
    if(roll<end)return name;
  }
  return null;
}

// Interior nulls preserve slot positions. Trailing empty slots are implicit.
function partySlots(ids){
  const slots=[...ids];
  while(slots.length&&slots.at(-1)===null)slots.pop();
  return slots;
}

function restorePartySlots(slots,owned){
  const seen=new Set();
  return partySlots(slots.filter(id=>{
    if(id===null)return true;
    if(!owned.has(id)||seen.has(id))return false;
    seen.add(id);
    return true;
  }).slice(0,config.partyLimit));
}

// 神域の深度は1始まり。報酬が参照する地域の深度とは別に管理する。
function clearedShrineDepth(shrine,progress){
  if(Array.isArray(progress?.shrines)&&progress.shrines.includes(shrine.id))return shrine.stages.length;
  const saved=progress?.shrineDepths?.[shrine.id];
  return Number.isInteger(saved)&&saved>0&&saved<shrine.stages.length?saved:0;
}

export function getV39GachaShrineStages(shrine,progress,{testMode=false}={}){
  const cleared=clearedShrineDepth(shrine,progress);
  const unlocked=cleared>0||progress.clearedDepths?.[shrine.region]>=config.regions[shrine.region].max;
  return shrine.stages.map((name,index)=>{
    const boss=index===shrine.stages.length-1;
    return {name,depth:index+1,field:index===0?shrine.name:shrine.name+"・"+name,
      open:testMode||(unlocked&&index<=cleared),completed:index<cleared,boss,
      level:index===0?30:config.shrineMinionLevel,count:boss?config.shrineMinionCount:index===0?2:3};
  });
}

export function v39ExplorationLocation({region,depth,shrineId,shrineDepth}){
  const shrine=shrineId&&config.shrines.find(row=>row.id===shrineId);
  if(!shrine)return region+" · 深度"+depth;
  const stage=shrineDepth??shrine.stages.length;
  return shrine.name+"・"+shrine.stages[stage-1]+" · 深度"+stage;
}

export function normalizeV39GachaExploration(value,units,selectedId) {
  const party=units.filter(living).slice(0,config.partyLimit).map(unit=>unit.id);
  if(party.includes(selectedId))party.unshift(party.splice(party.indexOf(selectedId),1)[0]);
  const ids=new Set(units.map(unit=>unit.id));
  const shrines=Array.isArray(value?.shrines)?[...new Set(value.shrines)]:[];
  const shrineDepths={};
  let expedition=value?.expedition??null;
  for(const shrine of config.shrines){
    const cleared=clearedShrineDepth(shrine,value);
    if(cleared)shrineDepths[shrine.id]=cleared;
    // 旧版の神域遭遇は全て四神戦。敵と戦闘途中の状態は再生成しない。
    const encounter=expedition?.encounter;
    if(encounter?.shrineId===shrine.id){
      const stages=getV39GachaShrineStages(shrine,value);
      const stage=stages.find(row=>row.depth===encounter.shrineDepth)??stages.at(-1);
      expedition={...expedition,shrineId:shrine.id,shrineDepth:stage.depth,
        encounter:{...encounter,shrineDepth:stage.depth,field:stage.field}};
    }
  }
  return {
    activeParty:Number.isInteger(value?.activeParty)&&value.activeParty>=0&&value.activeParty<partyCount?value.activeParty:0,
    parties:Array.from({length:partyCount},(_,i)=>Array.isArray(value?.parties?.[i])
      ?restorePartySlots(value.parties[i],ids):i===0?party:[]),
    tickets:Math.max(0,Math.trunc(Number(value?.tickets)||0)),
    drawBox:config.drawBoxes.some(box=>box.id===value?.drawBox)?value.drawBox:config.drawBoxes[0].id,
    inventory:normalizeV39EquipmentInventory(value?.inventory),
    recipes:Array.isArray(value?.recipes)?[...new Set(value.recipes)]:[],
    discoveredFusionKeys:gachaFusionHistory(value?.discoveredFusionKeys,units),
    pendingFusionSkillLogs:Array.isArray(value?.pendingFusionSkillLogs)
      ? value.pendingFusionSkillLogs.filter(row=>typeof row?.message==="string"&&typeof row?.skills==="string").slice(0,100)
      : [],
    clearedDepths:value?.clearedDepths&&typeof value.clearedDepths==="object"?value.clearedDepths:{},
    shrines,shrineDepths,
    automaticRevival:value?.automaticRevival!==false,
    multiBattle:value?.multiBattle===true,
    streakUseSummonCatalog:value?.streakUseSummonCatalog===true,
    starterConfirmed:value?.started===true||value?.starterConfirmed===true
      ||(value!=null&&value.starterConfirmed==null&&units.length>0),
    started:value?.started===true,
    cleared:value?.cleared===true,
    expedition
  };
}

export function prepareV39GachaStarterExploration(progress,units) {
  return normalizeV39GachaExploration({...progress,starterConfirmed:false,
    parties:Array.from({length:partyCount},()=>[])},units,"");
}

export function inheritV39GachaFusionSlots(progress,materials,resultId){
  const sourceIds=new Set(materials.map(unit=>unit.id));
  // Evolution can keep the main unit ID even when a secondary material was first.
  progress.parties=progress.parties.map(slots=>{
    const first=slots.findIndex(id=>sourceIds.has(id));
    if(first<0)return slots;
    return partySlots(slots.map((id,index)=>index===first?resultId:sourceIds.has(id)?null:id));
  });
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

export function getV39GachaAutoPartyIds(units) {
  const rows=units.filter(living).map((unit,index)=>({
    id:unit.id,index,level:resolveV39UnitExpDisplay(unit).level,rarity:Number(unit.gachaRarity)||0
  }));
  rows.sort((a,b)=>b.level-a.level||b.rarity-a.rarity||a.index-b.index);
  return [...new Set(rows.map(row=>row.id))].slice(0,config.partyLimit);
}

export function updateV39GachaParty(progress, units, ids, {encounter}={}) {
  const expedition=progress.expedition;
  if (expedition && (!encounter || expedition.encounter!==encounter || expedition.finished)) return false;
  const byId=new Map(units.map(unit=>[unit.id,unit]));
  const assigned=ids.filter(id=>id!==null);
  if (ids.length>config.partyLimit || new Set(assigned).size!==assigned.length || assigned.some(id=>!byId.has(id))) return false;
  if (expedition) {
    const livingIds=assigned.filter(id=>living(byId.get(id)));
    if (!livingIds.length) return false;
    const participants=new Set([...(expedition.partyIds??[]),...livingIds]);
    expedition.partyIds=assigned.filter(id=>participants.has(id));
  }
  progress.parties[progress.activeParty]=partySlots(ids);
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
  const [main,...sub]=definition.classes.map(resolveSoulTokens);
  const composition=parseV39EnemyClassComposition({種族:main,サブクラス:sub.join(",")});
  const growth=resolveV39EnemyClassGrowth(composition,level);
  if(!growth||!composition)return null;
  const unit=applyV39DerivedCharacterData({id:"gacha-exploration-guardian",name:definition.guardian,
    race:composition.race,className:composition.className,level,...growth,...definition.artwork,
    strongFusionResultName:definition.guardian});
  if(!unit.derivedCharacter?.ok||!hasV39MonsterPortrait(unit))return null;
  return {...unit,hp:unit.maxHp,currentHp:unit.maxHp,ap:100,maxAp:100,state:"生存"};
}

function createEncounterEnemy(row,index,level,random) {
  return createV39EventEnemy({id:`gacha-exploration-enemy-${index}`,name:row.name,
    race:row.race,className:row.className,level,x:0,y:0,random,
    metadata:{sourceDefinitionId:row.definitionId}});
}

function shrineMinions(terrain,{level,count},random) {
  const rows=explorationEnemies(terrain).filter(row=>
    (!row.composition.entries||row.minLevel<=level)&&!config.shrines.some(shrine=>shrine.guardian===row.name));
  const remaining=[...rows];
  const units=[];
  while(units.length<count){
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

export function rollV39GachaExplorationWeather(region,depth,random=Math.random){
  const rates=config.weatherByDepth.find(row=>depth<=row.maxDepth).rates[region];
  let roll=randomInteger(0,99,random);
  for(const [kind,percent] of Object.entries(rates)){
    if(roll<percent)return kind==="なし"?null:kind;
    roll-=percent;
  }
  throw new Error(`探索天候の出現率が不足しています（${region} 深度${depth}）`);
}

export function createV39GachaEncounter({region,depth,shrineId,shrineDepth=1,final=false},progress,random=Math.random,{testMode=false}={}) {
  if(final){
    const boss=config.finalBoss;
    if(!boss||(!testMode&&!config.shrines.every(row=>progress.shrines.includes(row.id))))return null;
    const unit=guardianUnit(boss,50);
    const terrain=config.regions[boss.region];
    return unit?{region:boss.region,field:terrain.field,depth:terrain.max,final,label:boss.name,threat:2,enemies:[unit]}:null;
  }
  if(shrineId){
    const shrine=config.shrines.find(row=>row.id===shrineId);
    if(!shrine)return null;
    const stage=getV39GachaShrineStages(shrine,progress,{testMode}).find(row=>row.depth===shrineDepth);
    if(!stage?.open)return null;
    const terrain=config.regions[shrine.region];
    const enemies=shrineMinions(terrain.terrain,stage,random);
    if(enemies.length!==stage.count)return null;
    if(stage.boss){
      const unit=guardianUnit(shrine,40);
      if(!unit)return null;
      enemies.push(unit);
    }
    return {region:shrine.region,field:stage.field,depth:terrain.max,shrineId,shrineDepth,final,
      label:stage.boss?shrine.guardian+"戦":"配下戦",threat:stage.boss?2:shrineDepth-1,enemies};
  }
  const terrain=config.regions[region];
  if(!terrain||!Number.isInteger(depth)||depth<terrain.min||depth>terrain.max)return null;
  const [,,,minUnits,maxUnits]=config.depths[depth];
  const roll=random();
  const threat=roll<.7?0:roll<.95?1:2;
  const count=randomInteger(minUnits,maxUnits,random);
  const faction=rollFaction(region,depth,random);
  const group=faction&&createEncounterGroup(getV39FactionEnemyDefinitions(faction,{gacha:true}),depth,count,threat,random,true);
  const enemies=group??createEncounterGroup(explorationEnemies(terrain.terrain),depth,count,threat,random);
  if(!enemies)return null;
  const weather=rollV39GachaExplorationWeather(region,depth,random);
  const label=(group?`${faction}部隊 · `:"")+encounterRewards[threat].label;
  return {region,depth,field:terrain.field,weather,threat,enemies,label,...(group?{faction}:{})};
}

function createEncounterGroup(rows,depth,count,threat,random,strict=false){
  const [min,max,strongLevel]=config.depths[depth];
  const enemies=[];
  for(let index=0;index<count;index++){
    const targetMin=index===0&&threat?strongLevel:min;
    const targetMax=index===0&&threat?strongLevel:max;
    const candidates=encounterEnemyPool(rows,targetMin,targetMax,strict);
    let enemy=null;
    while(candidates.length&&!enemy){
      const [{row,min,max}]=candidates.splice(Math.floor(random()*candidates.length),1);
      const level=randomInteger(min,max,random);
      enemy=createEncounterEnemy(row,index,level,random);
    }
    if(!enemy)return null;
    enemies.push(enemy);
  }
  return enemies;
}

export function scoutV39GachaEncounter(request,progress,units,random=Math.random,{testMode=false}={}) {
  const expedition=progress.expedition;
  const party=getV39GachaParty(progress,units);
  if(!party.length||expedition?.encounter||expedition?.finished)return null;
  const next=expedition?.shrineId?{shrineId:expedition.shrineId,shrineDepth:expedition.shrineDepth+1}:request;
  const encounter=createV39GachaEncounter(next,progress,random,{testMode});
  if(!encounter)return null;
  progress.started=true;
  progress.expedition={...expedition,region:encounter.region,depth:encounter.depth,
    shrineId:encounter.shrineId,shrineDepth:encounter.shrineDepth,
    partyIds:expedition?.partyIds??party.map(unit=>unit.id),encounter};
  return encounter;
}

export function getV39GachaExplorationRecipes() {
  return getV39FusionRecipes({gachaPreparation:true,gachaExploration:true});
}

function eligibleExplorationRecipes(knownRecipes){
  const known=new Set(knownRecipes);
  const preferred=getV39GachaExplorationRecipes().filter(row=>!known.has(row.合成結果));
  return {preferred,fallback:preferred.filter(row=>row.素材&&(row.状態==="確定"||row.状態==="候補")),
    tier2:preferred.filter(row=>Number(row.Tier)===2)};
}

const regionRecipeCache=new Map();

export function getV39GachaRegionRewardPreview(region,depth,knownRecipes=[]){
  const terrain=config.regions[region];
  if(!terrain||!Number.isInteger(depth)||depth<terrain.min||depth>terrain.max)return null;
  const [min,max,strong,minEnemies,maxEnemies]=config.depths[depth];
  const key=region+"-"+depth;
  if(!regionRecipeCache.has(key)){
    const rows=explorationEnemies(terrain.terrain);
    const bands=[...encounterEnemyPool(rows,min,max),...encounterEnemyPool(rows,strong,strong)];
    for(const {name} of factionRates(region,depth)){
      const members=getV39FactionEnemyDefinitions(name,{gacha:true});
      const regular=encounterEnemyPool(members,min,max,true);
      if(regular.length||minEnemies===1)bands.push(...regular,...encounterEnemyPool(members,strong,strong,true));
    }
    const tested=new Set();
    const enemies=[];
    for(const band of bands){
      const candidate=band.row.definitionId+"-"+band.min;
      if(tested.has(candidate))continue;
      tested.add(candidate);
      const enemy=createEncounterEnemy(band.row,enemies.length,band.min,()=>0);
      if(enemy)enemies.push(enemy);
    }
    const recipes=eligibleExplorationRecipes([]).preferred.filter(recipe=>
      enemies.some(enemy=>matchesV39FusionRecipeEnemyMaterial(recipe,enemy)));
    regionRecipeCache.set(key,uniqueRecipeNames(recipes));
  }
  const known=new Set(knownRecipes);
  const {fallback,tier2}=eligibleExplorationRecipes(knownRecipes);
  return {minEnemies,maxEnemies,defeatTicketsPerEnemy,
    byThreat:encounterRewards.map((reward,threat)=>({...reward,tickets:winTickets(depth,threat),accessoryChance:accessoryChance(threat)})),
    accessoryQualityRates:accessoryQualityRates(depth),
    regionalRecipes:regionRecipeCache.get(key).filter(name=>!known.has(name)),
    fallbackRecipes:uniqueRecipeNames(fallback),tier2Recipes:uniqueRecipeNames(tier2)};
}

export function rollV39GachaExplorationLoot(encounter,knownRecipes,random=Math.random,roster=[]) {
  const {depth,threat,enemies=[]}=encounter;
  const recipes=[];
  const reward=encounterRewards[threat];
  const pools=eligibleExplorationRecipes(knownRecipes);
  function drawRecipe(preferredPool,fallbackPool){
    const available=row=>!recipes.includes(row.合成結果);
    const preferred=roster.length&&enemies.length
      ?preferredPool.filter(row=>available(row)&&matchesV39EncounterFusionMaterials(row,roster,enemies))
      :[];
    const candidates=uniqueRecipeNames(preferred.length?preferred:fallbackPool.filter(available));
    if(candidates.length)recipes.push(pick(candidates,random));
  }
  if(random()<reward?.recipeChance)drawRecipe(pools.preferred,pools.fallback);
  if(random()<reward?.tier2Chance)drawRecipe(pools.tier2,pools.tier2);
  const items=[];
  if(random()<accessoryChance(threat)){
    const rates=accessoryQualityRates(depth);
    const roll=random();
    const quality=roll<rates.common?"common":roll<1-rates.rare?"uncommon":"rare";
    const item=rollV39AccessoryReward(quality,random);
    if(item)items.push({name:item.name,quality:item.quality,qualityLabel:item.qualityLabel,count:1,item});
  }
  return {tickets:winTickets(depth,threat),recipes,items};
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
    return {...carried,regenerationRemainder:hp>0?(battled.regenerationRemainder??0):0,hp,currentHp:hp,state:hp>0?"生存":"死亡"};
  });
}

export function settleV39GachaExplorationBattle(progress,units,battleUnits,random=Math.random,{battleEnemies=[]}={}) {
  const expedition=progress.expedition;
  const encounter=expedition?.encounter;
  if(!encounter)return null;
  const next=carryV39GachaExplorationUnits(units,battleUnits);
  const won=battleUnits.some(living);
  const defeatTickets=countV39GachaDefeats(encounter.enemies??[],battleEnemies)*defeatTicketsPerEnemy;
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
  const shrine=config.shrines.find(row=>row.id===encounter.shrineId);
  const stageDepth=encounter.shrineDepth??shrine?.stages.length;
  const bossDefeated=!!shrine&&stageDepth===shrine.stages.length;
  if(shrine){
    progress.shrineDepths??={};
    progress.shrineDepths[shrine.id]=Math.max(clearedShrineDepth(shrine,progress),stageDepth);
    if(bossDefeated)progress.shrines=[...new Set([...progress.shrines,shrine.id])];
  }else if(encounter.final)progress.cleared=true;
  else progress.clearedDepths[encounter.region]=Math.max(progress.clearedDepths[encounter.region]??0,encounter.depth);
  expedition.encounter=null;
  expedition.finished=bossDefeated||!!encounter.final;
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
