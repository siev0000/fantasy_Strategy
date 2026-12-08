import battleConfig from "../../../config/v39-gacha-battle-rounds.json";
import drawConfig from "../../../config/v39-gacha-draw.json";
import {canV39GachaRaceUseJob} from './v39-gacha-job-rules.js';
import {classData} from "./game-data-registry.js";
import {getV39PlayableRaceDefinitions,normalizeV39RaceName} from "./v39-race-definitions.js";
import {buildV39UnitEntity,getV39InitialJobClasses} from "./v39-unit-creation-rules.js";

export const V39_GACHA_DRAW_COUNT = 6;
export const V39_GACHA_UNIT_LEVEL = 10;
const giantFormClass="ジャイアントフォーム";

function pickWeighted(rows, getWeight, random) {
  const total=rows.reduce((sum,row)=>sum+getWeight(row),0);
  let roll=random()*total;
  return rows.find(row=>(roll-=getWeight(row))<0)??rows.at(-1);
}

function getV39GachaPool(rarities) {
  const tierOne = row => Number(row.Tire)===1 && Number(row.HP)>0;
  const tierOneSpecies = new Map(classData.filter(tierOne).map(row=>[row.名前,row]));
  const jobs = getV39InitialJobClasses().filter(tierOne);
  const races = getV39PlayableRaceDefinitions().filter(row=>tierOneSpecies.has(row.className));
  const jobsByRace=new Map(races.map(row=>[row.className,jobs.filter(job=>canV39GachaRaceUseJob(row.className,job.名前))]));
  const groups = drawConfig.rarityGroups.filter(({rate,rarity})=>rate>0&&(!rarities||rarities.includes(rarity)))
    .map(({rarity,rate,species=[],races:allowedRaces=[],speciesWeights={}})=>({
    rarity,rate,candidates:[
      ...species.filter(name=>tierOneSpecies.has(name)).map(name=>({race:name,name,className:name,raceOnly:true,weight:speciesWeights[name]??1})),
      ...races.filter(row=>allowedRaces.includes(row.className)&&jobsByRace.get(row.className).length).map(row=>({
        race:row.key,name:row.name,jobChoices:jobsByRace.get(row.className),weight:speciesWeights[row.className]??1
      }))
    ].filter(({weight})=>weight>0)
  }));
  return {groups,tierOneSpecies};
}

export function getV39GachaPoolEntries(rarities) {
  const {groups}=getV39GachaPool(rarities);
  if(groups.some(group=>!group.candidates.length))return [];
  return groups.flatMap(({rarity,candidates})=>candidates.map(({name,race,className})=>({
    name,race,className:className??name,rarity
  })));
}

export function drawV39GachaUnits({random=Math.random,count=V39_GACHA_DRAW_COUNT,rarities}={}) {
  const {groups,tierOneSpecies}=getV39GachaPool(rarities);
  if(!groups.length||groups.some(group=>!group.candidates.length))return [];
  const hasGiantFormClass=classData.some(row=>row.名前===giantFormClass);

  const pick=rows=>rows[Math.min(rows.length-1,Math.floor(random()*rows.length))];
  return Array.from({length:count},(_,index)=>{
    const group=pickWeighted(groups,row=>row.rate,random);
    const {race,name,className,raceOnly=false,jobChoices}=pickWeighted(group.candidates,row=>row.weight,random);
    const drawnClass=jobChoices?pick(jobChoices).名前:className;
    const startsAsGiantInsect=raceOnly&&hasGiantFormClass&&tierOneSpecies.get(race)?.種類==="蟲";
    const unit=buildV39UnitEntity({
      id:`gacha-unit-${index+1}`,name,race,className:drawnClass,level:V39_GACHA_UNIT_LEVEL,
      unitType:raceOnly?"通常ユニット":"ヒーロー",isMob:raceOnly,isNamed:false,raceOnly,
      ...(startsAsGiantInsect?{
        prerequisiteClassLevels:{[giantFormClass]:1},
        classGrowthStart:{level:V39_GACHA_UNIT_LEVEL,raceLevels:V39_GACHA_UNIT_LEVEL-1,classLevels:0}
      }:{})
    });
    return {...unit,gachaRarity:group.rarity};
  });
}

export function buildV39GachaBattleRounds() {
  if(!battleConfig.rounds?.length||battleConfig.rounds.some(round=>!round.enemies?.length)){
    throw new Error("Each gacha battle round needs at least one opponent.");
  }
  return battleConfig.rounds.map(({enemies},round)=>enemies.map(({species,level},index)=>{
    const unit=buildV39UnitEntity({
      id:`gacha-enemy-${round+1}-${index+1}`,
      name:species,race:species,className:species,level,raceOnly:true,
      unitType:"通常ユニット",isMob:true,isNamed:false
    });
    if(!unit.derivedCharacter?.ok||!(unit.hp>0))throw new Error(`Invalid gacha battle opponent: ${species}`);
    return unit;
  }));
}

export function collectV39GachaMixedFusionSpecies(previous,materials) {
  const species=new Set(materials.map(unit=>normalizeV39RaceName(unit.race)).filter(Boolean));
  return species.size>=2?new Set([...previous,...species]):previous;
}

export function getV39GachaClearRewardChoices(mixedSpeciesCount) {
  return battleConfig.clearRewardChoices.map(({count=1,mixedSpeciesRequired=0,...choice})=>({
    ...choice,count,mixedSpeciesRequired,available:mixedSpeciesCount>=mixedSpeciesRequired
  }));
}

export function buildV39GachaClearReward(roster) {
  return buildGachaRewardUnit(roster,battleConfig.clearReward);
}

export function buildV39GachaClearRewardChoice(roster,choiceId,mixedSpeciesCount) {
  const choice=getV39GachaClearRewardChoices(mixedSpeciesCount).find(row=>row.id===choiceId&&row.available);
  if(!choice)return [];
  const rewards=[];
  for(let index=0;index<choice.count;index++){
    rewards.push(buildGachaRewardUnit([...roster,...rewards],choice));
  }
  return rewards;
}

function buildGachaRewardUnit(roster,{species,level}) {
  const ids=new Set(roster.map(unit=>unit.id));
  let serial=1;
  while(ids.has(`gacha-clear-reward-${serial}`))serial++;
  const unit=buildV39UnitEntity({
    id:`gacha-clear-reward-${serial}`,name:species,race:species,className:species,level,
    raceOnly:true,unitType:"通常ユニット",isMob:true,isNamed:false
  });
  if(!unit.derivedCharacter?.ok||!(unit.hp>0))throw new Error(`Invalid gacha clear reward: ${species}`);
  return {...unit,gachaClearReward:true};
}

export function carryV39GachaRoster(roster,battleUnits) {
  const byId=new Map(battleUnits.map(unit=>[unit.id,unit]));
  return roster.map(unit=>{
    const latest=byId.get(unit.id);
    if(!latest)return unit;
    const hp=latest.state==="死亡"?0:Math.min(unit.maxHp,Math.max(0,latest.hp??latest.currentHp));
    const ap=hp>0?unit.maxAp:0;
    return {...unit,hp,currentHp:hp,ap,currentAp:ap,actionPoint:ap,state:hp>0?unit.state:"死亡"};
  });
}
