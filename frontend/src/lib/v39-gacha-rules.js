import {resolveV39UnitExpNeed,resolveV39UnitRaceCategory} from './v39-unit-experience.js';
import {settleV39BattleSplits} from './v39-slime-split.js';
import {rollV39AccessoryReward,normalizeV39AccessoryReward} from "./v39-equipment-rules.js";
import battleConfig from "../../../config/v39-gacha-battle-rounds.json";
import drawConfig from "../../../config/v39-gacha-draw.json";
import {parseV39ClassCondition} from './v39-class-rules.js';
import {evolveV39SpeciesLevels,V39_GACHA_FUSION_LEVEL_GAIN} from './v39-monster-fusion-growth.js';
import {canV39GachaRaceUseJob} from './v39-gacha-job-rules.js';
import {classData,getGameDataRows,resolveSoulTokens} from "./game-data-registry.js";
import {parseV39EnemyClassColumn,parseV39EnemyClassComposition,resolveV39EnemyClassGrowth} from "./v39-enemy-class-composition.js";
import {getV39PlayableRaceDefinitions,normalizeV39RaceName} from "./v39-race-definitions.js";
import {resolveV39SummonCatalogComposition} from "./v39-summon-rules.js";
import {resolveV39GachaEquipment} from "./v39-gacha-equipment.js";
import {hasV39MonsterPortrait} from "./map-entity-artwork.js";
import {buildV39UnitEntity,getV39InitialJobClasses} from "./v39-unit-creation-rules.js";
import {getV39RegisteredEnemyDefinitions} from "../v39/ai/v39-enemy-spawn.js";

export const V39_GACHA_DRAW_COUNT = 20;
export const V39_GACHA_UNIT_LEVEL = 10;
const giantFormClass="ジャイアントフォーム";

function pickWeighted(rows, getWeight, random) {
  const total=rows.reduce((sum,row)=>sum+getWeight(row),0);
  let roll=random()*total;
  return rows.find(row=>(roll-=getWeight(row))<0)??rows.at(-1);
}

function enemyCatalogRow(row,composition) {
  const level=composition.minLevel;
  const {enemyClassGrowthStart,prerequisiteClassLevels}=resolveV39EnemyClassGrowth(composition,level,()=>0);
  const {race,className}=composition;
  const levels={
    [race]:enemyClassGrowthStart.raceLevels,
    ...prerequisiteClassLevels,
    ...(className===race?{}:{[className]:enemyClassGrowthStart.classLevels})
  };
  return {名称:row.種族名,総Lv:level,sourceDefinitionId:row.ID,
    クラス構成:Object.entries(levels).map(([name,lv])=>`${name}_${lv}`).join(" ")};
}

function buildCatalogCandidate(catalog,composition) {
  const {race,className,levels}=composition;
  const name=catalog.名称;
  const fusionAppearanceClass=Object.keys(levels).find(name=>name==="エンジェル"||name==="デヴィル");
  const baseLevel=Number(catalog.総Lv);
  const fusionGrowth={levelsByClass:levels,baseLevel,recipeName:name,gachaCatalogName:name,
    baseExp:0,baseNeed:resolveV39UnitExpNeed(baseLevel,resolveV39UnitRaceCategory({race})),classExp:{}};
  return {name,race,className,catalog,fusionGrowth,fusionAppearanceClass,weight:1};
}

function getCelestialDemonCandidates() {
  const {families,excludedNames,secondaryRace,overrides,additionalEntries}=drawConfig.celestialDemonCatalog;
  const secondaryRaceEnemies=getGameDataRows("出現敵").flatMap(row=>{
    if(row.出現数!=null&&Number(row.出現数)===0)return [];
    const composition=parseV39EnemyClassComposition(row);
    return composition&&composition.race!==secondaryRace&&composition.entries?.some(entry=>entry.name===secondaryRace)
      ?[enemyCatalogRow(row,composition)]:[];
  });
  const extras=additionalEntries.map(row=>({...row,クラス構成:resolveSoulTokens(row.クラス構成)}));
  const rows=new Map([...secondaryRaceEnemies,...getGameDataRows("召喚モンスターリスト"),...extras].map(row=>[row.名称,row]));
  return [...rows.values()].flatMap(row=>{
    const name=row.名称;
    if(excludedNames.includes(name))return [];
    const override=overrides[name];
    const catalog=override?{
      ...row,
      ...(override.level?{総Lv:override.level}:{}),
      クラス構成:Object.entries(override.classAliases??{}).reduce(
        (composition,[source,target])=>composition.replaceAll(`${source}_`,`${target}_`),row.クラス構成)
    }:row;
    const composition=resolveV39SummonCatalogComposition(catalog);
    if(!composition)return [];
    const {race,levels}=composition;
    const secondaryDemon=race!==secondaryRace&&Object.hasOwn(levels,secondaryRace);
    if(!families.includes(row.分類)&&!secondaryDemon)return [];
    return [buildCatalogCandidate(catalog,composition)];
  });
}

function getAdvancedBeastCandidates(speciesType) {
  const names=new Set(drawConfig.advancedBeasts);
  const speciesClasses=new Set(classData.filter(row=>row.種類===speciesType&&Number(row.HP)>0).map(row=>row.名前));
  const matchingRecipes=new Set(getGameDataRows("モンスター合成").filter(row=>names.has(row.合成結果)&&
    parseV39EnemyClassColumn(row.素材).some(material=>material.valid&&speciesClasses.has(material.name)))
    .map(row=>row.合成結果));
  const candidates=new Map();
  for(const row of getGameDataRows("出現敵")){
    const name=row.種族名;
    if(!names.has(name)||candidates.has(name)||Number(row.編成人数??1)!==1||
      (row.出現数!=null&&Number(row.出現数)===0))continue;
    const enemy=parseV39EnemyClassComposition(row);
    if(!enemy?.entries||(!matchingRecipes.has(name)&&!enemy.entries.some(entry=>speciesClasses.has(entry.name))))continue;
    const catalog=enemyCatalogRow(row,enemy);
    const composition=resolveV39SummonCatalogComposition(catalog);
    if(composition)candidates.set(name,buildCatalogCandidate(catalog,composition));
  }
  return [...candidates.values()];
}

function classDrawCandidate(name,tier,baseLevel=V39_GACHA_UNIT_LEVEL+V39_GACHA_FUSION_LEVEL_GAIN){
  const candidate={name,race:name,className:name,raceOnly:true,weight:1,tier};
  const row=classData.find(entry=>entry.名前===name);
  const parent=parseV39ClassCondition(row?.条件クラス)?.token??drawConfig.evolutionParentFallbacks[name];
  if(!parent||parent===name||!classData.some(entry=>entry.名前===parent))return candidate;
  const evolution=evolveV39SpeciesLevels({[parent]:V39_GACHA_UNIT_LEVEL},parent,name,baseLevel);
  if(!evolution)return candidate;
  const baseNeed=resolveV39UnitExpNeed(baseLevel,resolveV39UnitRaceCategory(candidate));
  return {...candidate,fusionGrowth:{...evolution,baseLevel,baseNeed,baseExp:0,classExp:{},recipeName:name}};
}

function getV39GachaPool(options) {
  const pool=buildGachaPool(options);
  const groups=pool.groups.map(group=>({...group,candidates:group.candidates.flatMap(candidate=>{
    const visible=className=>hasV39MonsterPortrait({...candidate,className,sourceDefinitionId:candidate.catalog?.sourceDefinitionId});
    if(!candidate.jobChoices)return visible(candidate.className)?[candidate]:[];
    const jobChoices=candidate.jobChoices.filter(job=>visible(job.名前));
    return jobChoices.length?[{...candidate,jobChoices}]:[];
  })})).filter(group=>group.candidates.length);
  return {...pool,groups};
}

function buildGachaPool({rarities,speciesType,catalogDraw,advancedRate=0,classDraw}={}) {
  const tierOne = row => Number(row.Tire)===1 && Number(row.HP)>0;
  const tierOneSpecies = new Map(classData.filter(tierOne).map(row=>[row.名前,row]));
  if(catalogDraw){
    const candidates=getCelestialDemonCandidates();
    const groups=drawConfig.celestialDemonCatalog.rarityBands.map(({rarity,rate,minLevel=1,maxLevel=Infinity})=>({
      rarity,rate,candidates:candidates.filter(({fusionGrowth:{baseLevel}})=>baseLevel>=minLevel&&baseLevel<=maxLevel)
    }));
    return {groups,tierOneSpecies};
  }
  const rates=Object.entries(classDraw?.ratesByTier??{}).filter(([,rate])=>rate>0);
  const allowedTiers=rates.length?rates.map(([tier])=>Number(tier)):[1,2];
  const chosenClasses=classDraw?new Map(classData.filter(row=>Number(row.HP)>0&&allowedTiers.includes(Number(row.Tire))&&
    (classDraw.names?.includes(row.名前)||(classDraw.type&&classDraw.type===row.種類))&&
    !classDraw.exclude?.includes(row.名前)).map(row=>[row.名前,Number(row.Tire)])):null;
  if(chosenClasses&&!classDraw.withJobs){
    const candidates=[...chosenClasses].map(([name,tier])=>classDrawCandidate(name,tier));
    const groups=rates.length?rates.map(([tier,rate])=>({
      rarity:Number(tier),rate,candidates:candidates.filter(candidate=>candidate.tier===Number(tier))
    })):[{rarity:2,rate:1,candidates}];
    return {groups,tierOneSpecies};
  }
  const jobs = getV39InitialJobClasses().filter(tierOne);
  const races = getV39PlayableRaceDefinitions().filter(row=>tierOneSpecies.has(row.className));
  const jobsByRace=new Map(races.map(row=>[row.className,jobs.filter(job=>canV39GachaRaceUseJob(row.className,job.名前))]));
  if(chosenClasses){
    const candidates=races.filter(row=>chosenClasses.has(row.className)&&jobsByRace.get(row.className).length)
      .map(row=>({race:row.key,name:row.name,jobChoices:jobsByRace.get(row.className),weight:1}));
    return {groups:[{rarity:2,rate:1,candidates}],tierOneSpecies};
  }
  const groups = drawConfig.rarityGroups.filter(({rate,rarity})=>rate>0&&(!rarities||rarities.includes(rarity)))
    .map(({rarity,rate,species=[],races:allowedRaces=[],speciesWeights={}})=>({
    rarity,rate,candidates:[
      ...species.filter(name=>tierOneSpecies.has(name)&&(!speciesType||tierOneSpecies.get(name).種類===speciesType))
        .map(name=>({race:name,name,className:name,raceOnly:true,weight:speciesWeights[name]??1})),
      ...races.filter(row=>allowedRaces.includes(row.className)&&jobsByRace.get(row.className).length).map(row=>({
        race:row.key,name:row.name,jobChoices:jobsByRace.get(row.className),weight:speciesWeights[row.className]??1
      }))
    ].filter(({weight})=>weight>0)
  }));
  if(advancedRate>0){
    const candidates=getAdvancedBeastCandidates(speciesType);
    if(candidates.length){
      groups[0].rate=100-advancedRate;
      groups.push({rarity:2,rate:advancedRate,candidates});
    }
  }
  return {groups,tierOneSpecies};
}

export function getV39GachaPoolEntries(box) {
  const {groups}=getV39GachaPool(box);
  if(groups.some(group=>!group.candidates.length))return [];
  const total=groups.reduce((sum,g)=>sum+Number(g.rate),0);
  return groups.flatMap(({rarity,candidates,rate})=>{
    const weights=candidates.reduce((sum,c)=>sum+Number(c.weight),0);
    return candidates.map(({name,race,className,catalog,fusionGrowth,fusionAppearanceClass,weight})=>({
    probability:total&&weights?Number(rate)/total*Number(weight)/weights:null,
    name,race,className:className??name,rarity,fusionGrowth,fusionAppearanceClass,sourceDefinitionId:catalog?.sourceDefinitionId
  }));
  });
}

// Reuse the existing base species, job eligibility, equipment and insect growth.
export function getV39GachaTierOneBaseCandidates(box){
  const {groups}=getV39GachaPool(box);
  return groups.flatMap(group=>group.candidates.filter(row=>!row.fusionGrowth&&!row.catalog&&(row.tier==null||row.tier===1)));
}

export function buildV39GachaCandidateUnit(candidate,{id,rarity,random=Math.random,tierOneSpecies,hasGiantFormClass,preserveExplicitGrowth=false}){
  tierOneSpecies??=new Map(classData.filter(row=>Number(row.Tire)===1&&Number(row.HP)>0).map(row=>[row.名前,row]));
  hasGiantFormClass??=classData.some(row=>row.名前===giantFormClass);
  const {race,name,className,raceOnly=false,jobChoices,catalog,fusionGrowth,fusionAppearanceClass}=candidate;
  const drawnClass=jobChoices?jobChoices[Math.min(jobChoices.length-1,Math.floor(random()*jobChoices.length))].名前:className;
  const startsAsGiantInsect=!(preserveExplicitGrowth&&fusionGrowth)&&raceOnly&&hasGiantFormClass&&tierOneSpecies.get(race)?.種類==="蟲";
  const unit=buildV39UnitEntity({
    id,name,race,gachaRarity:rarity,className:drawnClass,level:fusionGrowth?.baseLevel??V39_GACHA_UNIT_LEVEL,
    unitType:raceOnly?"通常ユニット":"ヒーロー",isMob:raceOnly,isNamed:false,raceOnly,
    ...(fusionGrowth?{
      fusionGrowth:structuredClone(fusionGrowth),fusionAppearanceClass,
      prerequisiteClassLevels:Object.fromEntries(Object.entries(fusionGrowth.levelsByClass).filter(([key])=>key!==race&&key!==className))
    }:{}),
    equipment:resolveV39GachaEquipment({name,race,className:drawnClass,fusionGrowth},catalog),
    ...(startsAsGiantInsect?{
      prerequisiteClassLevels:{[giantFormClass]:1},
      classGrowthStart:{level:V39_GACHA_UNIT_LEVEL,raceLevels:V39_GACHA_UNIT_LEVEL-1,classLevels:0}
    }:{})
  });
  return {...unit,...(catalog?.sourceDefinitionId?{sourceDefinitionId:catalog.sourceDefinitionId}:{})};
}

export function drawV39GachaUnits({random=Math.random,count=V39_GACHA_DRAW_COUNT,forcedRarity,...box}={}) {
  const pool=getV39GachaPool(box);
  const {tierOneSpecies}=pool;
  const groups=forcedRarity==null?pool.groups:pool.groups.filter(group=>group.rarity===forcedRarity);
  if(!groups.length||groups.some(group=>!group.candidates.length))return [];
  const hasGiantFormClass=classData.some(row=>row.名前===giantFormClass);

  return Array.from({length:count},(_,index)=>{
    const group=pickWeighted(groups,row=>row.rate,random);
    const candidate=pickWeighted(group.candidates,row=>row.weight,random);
    return buildV39GachaCandidateUnit(candidate,{
      id:`gacha-unit-${index+1}`,rarity:group.rarity,random,tierOneSpecies,hasGiantFormClass
    });
  });
}

export const V39_GACHA_BATTLE_DIFFICULTIES=battleConfig.difficulties;

const streakClassTiers=new Map(classData.map(row=>[row.名前,Number(row.Tier??row.Tire)||1]));

function streakDefinitionRarity(row){
  const names=row.catalog?Object.keys(row.composition.levels):row.composition.entries?.map(entry=>entry.name)??[row.race,row.className];
  return Math.min(4,Math.max(1,...names.map(name=>streakClassTiers.get(name)??1)));
}

function streakDefinitions({useSummonCatalog=false,includeExplicit=false}={}){
  if(!useSummonCatalog)return getV39RegisteredEnemyDefinitions({includeExplicit});
  return getGameDataRows('召喚モンスターリスト').flatMap(catalog=>{
    const composition=resolveV39SummonCatalogComposition(catalog);
    if(!composition||!catalog.名称)return [];
    if(!hasV39MonsterPortrait(buildCatalogCandidate(catalog,composition)))return [];
    const level=Number(catalog.総Lv);
    return [{catalog,composition,name:catalog.名称,race:composition.race,className:composition.className,
      minLevel:level,maxLevel:level,definitionId:`summon:${catalog.名称}`}];
  });
}

function streakPool(options){
  return streakDefinitions(options).filter(row=>row.name!=="ショゴスタイプ");
}

function streakRewardPool(rarity,useSummonCatalog){
  return streakPool({includeExplicit:true,useSummonCatalog}).filter(row=>streakDefinitionRarity(row)===rarity);
}

function streakLevel(row,level){
  return Math.min(row.maxLevel,Math.max(row.minLevel,level));
}

function closestStreakDefinitions(rows,level,rarity){
  const score=row=>Math.abs(streakLevel(row,level)-level)*4+Math.abs(streakDefinitionRarity(row)-rarity);
  const best=Math.min(...rows.map(score));
  return rows.filter(row=>score(row)===best);
}

function findStreakDefinition(species,level,useSummonCatalog){
  const rows=streakDefinitions({includeExplicit:true,useSummonCatalog}).filter(row=>row.name===species);
  return closestStreakDefinitions(rows,level,streakClassTiers.get(species)??1)[0];
}

function buildStreakUnit(id,row,level,rarity,random){
  if(!row)throw new Error("勝ち抜きに使用できるユニットが登録されていません");
  const {name,race,className,definitionId,catalog,composition}=row;
  level=streakLevel(row,level);
  const candidate=catalog?buildCatalogCandidate(catalog,composition):null;
  const growth=candidate?{
    fusionGrowth:candidate.fusionGrowth,fusionAppearanceClass:candidate.fusionAppearanceClass,
    prerequisiteClassLevels:Object.fromEntries(Object.entries(composition.levels).filter(([key])=>key!==race&&key!==className))
  }:resolveV39EnemyClassGrowth(composition,level,random);
  const unit=buildV39UnitEntity({id,name,race,className,level,raceOnly:race===className,
    ...growth,gachaRarity:rarity,unitType:"通常ユニット",isMob:true,isNamed:false,
    equipment:resolveV39GachaEquipment({name,race,className},catalog)});
  if(!unit.derivedCharacter?.ok||!(unit.hp>0))throw new Error(`Invalid streak unit: ${name}`);
  return {...unit,sourceDefinitionId:definitionId};
}

export function buildV39GachaBattleRounds(difficultyId,random=Math.random,{useSummonCatalog=false}={}) {
  if(!battleConfig.rounds?.length||battleConfig.rounds.some(round=>!round.enemies?.length)){
    throw new Error("Each gacha battle round needs at least one opponent.");
  }
  const difficulty=V39_GACHA_BATTLE_DIFFICULTIES.find(row=>row.id===difficultyId);
  const definitions=streakPool({useSummonCatalog});
  if(difficulty){
    let defeated=0;
    return battleConfig.rounds.map(({enemies},round)=>enemies.map((_,index)=>{
      const increase=defeated++*battleConfig.levelIncreasePerDefeat;
      const level=difficulty.minLevel+increase+Math.floor(random()*(difficulty.maxLevel-difficulty.minLevel+1));
      const rarity=battleConfig.enemyRarityThresholds.filter(minimum=>level>=minimum).length;
      const pool=closestStreakDefinitions(definitions,level,rarity);
      const row=pickWeighted(pool,()=>1,random);
      return buildStreakUnit(`gacha-enemy-${round+1}-${index+1}`,row,level,rarity,random);
    }));
  }
  return battleConfig.rounds.map(({enemies},round)=>enemies.map(({species,level},index)=>{
    const row=findStreakDefinition(species,level,useSummonCatalog)??closestStreakDefinitions(definitions,level,1)[0];
    return buildStreakUnit(`gacha-enemy-${round+1}-${index+1}`,row,level,undefined,random);
  }));
}

export function collectV39GachaMixedFusionSpecies(previous,materials) {
  const species=new Set(materials.map(unit=>normalizeV39RaceName(unit.race)).filter(Boolean));
  return species.size>=2?new Set([...previous,...species]):previous;
}

export function rollV39GachaStreakReward(difficultyId,random=Math.random,{useSummonCatalog=false}={}){
  const difficulty=V39_GACHA_BATTLE_DIFFICULTIES.find(row=>row.id===difficultyId);
  if(!difficulty)return null;
  const rarity=difficulty.rewardRarity;
  let pool=streakPool({includeExplicit:true,useSummonCatalog});
  const choices=[];
  for(let index=0;index<battleConfig.clearRewardCandidateCount;index++){
    const id=`streak-${index+1}`;
    if(random()<battleConfig.accessoryRewardChance||!pool.length){
      const item=rollV39AccessoryReward(difficulty.accessoryQuality,random);
      if(item){choices.push({id,kind:"accessory",item:{name:item.name,quality:item.quality,enchantments:item.enchantments}});continue;}
    }
    if(!pool.length)break;
    const distance=row=>Math.abs(streakDefinitionRarity(row)-rarity);
    const closest=Math.min(...pool.map(distance));
    const row=pickWeighted(pool.filter(candidate=>distance(candidate)===closest),()=>1,random);
    pool=pool.filter(candidate=>candidate.name!==row.name);
    choices.push({id:`streak-${index+1}`,species:row.race,sourceDefinitionId:row.definitionId,
      level:streakLevel(row,V39_GACHA_UNIT_LEVEL),rarity});
  }
  return {difficultyId,choices,...(useSummonCatalog?{useSummonCatalog:true}:{})};
}

function resolveStreakRewardDefinition(choice,useSummonCatalog=choice.sourceDefinitionId?.startsWith('summon:')){
  const {species,sourceDefinitionId,level,rarity}=choice;
  const registered=streakDefinitions({includeExplicit:true,useSummonCatalog});
  if(sourceDefinitionId){
    const row=registered.find(row=>row.definitionId===sourceDefinitionId);
    if(row)return row;
  }
  // Reward species is an encounter name, which can lag behind the class rename.
  const named=findStreakDefinition(species,level,useSummonCatalog)
    ?? (species==="フェイソウル" ? findStreakDefinition("フェイ",level,useSummonCatalog)
      : species==="フェイ" ? findStreakDefinition("フェイソウル",level,useSummonCatalog) : undefined);
  if(!rarity)return named;
  if(named&&streakDefinitionRarity(named)===rarity)return named;
  const pool=streakRewardPool(rarity,useSummonCatalog);
  const alternatives=closestStreakDefinitions(pool.length?pool:streakPool({includeExplicit:true,useSummonCatalog}),level,rarity);
  const slot=Math.max(0,Number(choice.id?.split('-').at(-1))-1)||0;
  return alternatives[slot%alternatives.length];
}

export function getV39GachaClearRewardChoices(mixedSpeciesCount,pendingReward) {
  const candidates=pendingReward?.choices
    ?[...pendingReward.choices,...battleConfig.clearRewardChoices.filter(row=>row.mixedSpeciesRequired)]
    :battleConfig.clearRewardChoices;
  return candidates.flatMap(({count=1,mixedSpeciesRequired=0,...choice})=>{
    if(choice.kind==="accessory"){
      const item=normalizeV39AccessoryReward(choice.item);
      return item?[{...choice,item,name:item.name,count:1,mixedSpeciesRequired:0,available:true}]:[];
    }
    const row=resolveStreakRewardDefinition(choice,pendingReward?.useSummonCatalog);
    return row?[{...choice,count,mixedSpeciesRequired,available:mixedSpeciesCount>=mixedSpeciesRequired,
      name:row.name,race:row.race,className:row.className,sourceDefinitionId:row.definitionId,level:streakLevel(row,choice.level),
      ...(row.catalog?{fusionGrowth:{gachaCatalogName:row.name}}:{})}]:[];
  });
}

export function buildV39GachaClearReward(roster) {
  const reward=battleConfig.clearReward;
  const row=resolveStreakRewardDefinition(reward)
    ??closestStreakDefinitions(streakPool(),reward.level,streakClassTiers.get(reward.species)??2)[0];
  return buildGachaRewardUnit(roster,reward,row);
}

export function buildV39GachaClearRewardChoice(roster,choiceId,mixedSpeciesCount,pendingReward) {
  const choice=getV39GachaClearRewardChoices(mixedSpeciesCount,pendingReward).find(row=>row.id===choiceId&&row.available);
  if(!choice||choice.kind==="accessory")return [];
  const rewards=[];
  const row=resolveStreakRewardDefinition(choice);
  for(let index=0;index<choice.count;index++){
    rewards.push(buildGachaRewardUnit([...roster,...rewards],choice,row));
  }
  return rewards;
}

function buildGachaRewardUnit(roster,{level,rarity},row) {
  const ids=new Set(roster.map(unit=>unit.id));
  let serial=1;
  while(ids.has(`gacha-clear-reward-${serial}`))serial++;
  return {...buildStreakUnit(`gacha-clear-reward-${serial}`,row,level,rarity,()=>0),gachaClearReward:true};
}

export function countV39GachaDefeats(originalEnemies,battleEnemies) {
  const ids=new Set(originalEnemies.map(unit=>unit.id));
  return new Set(battleEnemies.filter(unit=>ids.has(unit.id)
    &&(unit.state==="死亡"||Number(unit.hp??unit.currentHp)<=0)).map(unit=>unit.id)).size;
}

export function claimV39GachaRoundDefeatTickets(progress,battle,battleEnemies) {
  const round=battle.roundIndex;
  if(battle.defeatTicketsPaidRound===round)return 0;
  const earned=countV39GachaDefeats(battle.rounds[round],battleEnemies);
  battle.defeatTicketsPaidRound=round;
  progress.tickets+=earned;
  return earned;
}

export function carryV39GachaRoster(roster,battleUnits) {
  const byId=new Map(settleV39BattleSplits(battleUnits,roster).map(unit=>[unit.id,unit]));
  return roster.map(unit=>{
    const latest=byId.get(unit.id);
    if(!latest)return unit;
    const hp=latest.state==="死亡"?0:Math.min(unit.maxHp,Math.max(0,latest.hp??latest.currentHp));
    const ap=hp>0?unit.maxAp:0;
    return {...unit,hp,currentHp:hp,ap,currentAp:ap,actionPoint:ap,state:hp>0?unit.state:"死亡"};
  });
}
