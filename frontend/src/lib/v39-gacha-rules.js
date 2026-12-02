import battleConfig from "../../../config/v39-gacha-battle-rounds.json";
import drawConfig from "../../../config/v39-gacha-draw.json";
import {canV39GachaRaceUseJob} from './v39-gacha-job-rules.js';
import {classData} from "./game-data-registry.js";
import {getV39PlayableRaceDefinitions} from "./v39-race-definitions.js";
import {buildV39UnitEntity,getV39InitialJobClasses} from "./v39-unit-creation-rules.js";

export const V39_GACHA_DRAW_COUNT = 6;
export const V39_GACHA_UNIT_LEVEL = 10;
const giantInsectClass="ジャイアントインセクト";

function pickWeighted(rows, getWeight, random) {
  const total=rows.reduce((sum,row)=>sum+getWeight(row),0);
  let roll=random()*total;
  return rows.find(row=>(roll-=getWeight(row))<0)??rows.at(-1);
}

export function drawV39GachaUnits({random=Math.random}={}) {
  const tierOne = row => Number(row.Tire)===1 && Number(row.HP)>0;
  const tierOneSpecies = new Map(classData.filter(tierOne).map(row=>[row.名前,row]));
  const hasGiantInsectClass=classData.some(row=>row.名前===giantInsectClass);
  const jobs = getV39InitialJobClasses().filter(tierOne);
  const races = getV39PlayableRaceDefinitions().filter(row=>tierOneSpecies.has(row.className));
  const jobsByRace=new Map(races.map(row=>[row.className,jobs.filter(job=>canV39GachaRaceUseJob(row.className,job.名前))]));
  const groups = drawConfig.rarityGroups.filter(({rate})=>rate>0).map(({rarity,rate,species=[],races:allowedRaces=[],speciesWeights={}})=>({
    rarity,rate,candidates:[
      ...species.filter(name=>tierOneSpecies.has(name)).map(name=>({race:name,name,className:name,raceOnly:true,weight:speciesWeights[name]??1})),
      ...races.filter(row=>allowedRaces.includes(row.className)&&jobsByRace.get(row.className).length).map(row=>({
        race:row.key,name:row.name,jobChoices:jobsByRace.get(row.className),weight:speciesWeights[row.className]??1
      }))
    ].filter(({weight})=>weight>0)
  }));
  if(!groups.length||groups.some(group=>!group.candidates.length))return [];

  const pick=rows=>rows[Math.min(rows.length-1,Math.floor(random()*rows.length))];
  return Array.from({length:V39_GACHA_DRAW_COUNT},(_,index)=>{
    const group=pickWeighted(groups,row=>row.rate,random);
    const {race,name,className,raceOnly=false,jobChoices}=pickWeighted(group.candidates,row=>row.weight,random);
    const drawnClass=jobChoices?pick(jobChoices).名前:className;
    const startsAsGiantInsect=raceOnly&&hasGiantInsectClass&&tierOneSpecies.get(race)?.種類==="蟲";
    const unit=buildV39UnitEntity({
      id:`gacha-unit-${index+1}`,name,race,className:drawnClass,level:V39_GACHA_UNIT_LEVEL,
      unitType:raceOnly?"通常ユニット":"ヒーロー",isMob:raceOnly,isNamed:false,raceOnly,
      ...(startsAsGiantInsect?{
        prerequisiteClassLevels:{[giantInsectClass]:1},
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
