import config from "../../../config/v39-gacha-exploration.json";
import {getGameDataRows} from "./game-data-registry.js";
import {buildV39GachaCandidateUnit} from "./v39-gacha-rules.js";
import {buildV39GachaFusionPreview,projectV39GachaFusionBands,pickV39GachaFusionPreviewCandidate} from "./v39-gacha-tier-lineup.js";
import {resolveV39UnitExpNeed,resolveV39UnitRaceCategory} from "./v39-unit-experience.js";

const costByTier=new Map([[1,1],[2,10],[3,30]]);
const exclusiveBaseGroups=new Set(["angels","demons"]);
const excludedEncounterNames=new Set(["ドレイク","ワイバーン","ジャイアントウーズ","タイタンウーズ"]);

export function getV39GachaTierTicketLineup({enemyRows=getGameDataRows("出現敵")}={}){
  const classRows=getGameDataRows("クラス");
  // Encounter species names are the only source of candidates. Class rows
  // describe the held composition; they never add an individual to the pool.
  const directEncounterNames=enemyRows.map(row=>String(row.種族名??"").trim())
    .filter(name=>name&&!excludedEncounterNames.has(name));
  const snapshot=buildV39GachaFusionPreview({enemyRows,classRows,directEncounterNames});
  return {...snapshot,candidates:snapshot.candidates.map(row=>{
    if(row.resultTier!==1||row.members.length!==1)return row;
    return {...row,base:{name:row.name,race:row.race,className:row.race,raceOnly:true},
      standard:!row.groups.some(group=>exclusiveBaseGroups.has(group))};
  })};
}

function prepareCandidate(candidate,levels,{tier,totalLevel}){
  const {name,race,className,base}=candidate;
  const fusionGrowth=base?undefined:{
    levelsByClass:Object.fromEntries(levels.map(({name,level})=>[name,level])),
    baseLevel:totalLevel,recipeName:name,gachaCatalogName:name,baseExp:0,
    baseNeed:resolveV39UnitExpNeed(totalLevel,resolveV39UnitRaceCategory({race})),classExp:{}
  };
  const source=base??{name,race,className,raceOnly:race===className,fusionGrowth};
  const jobs=source.jobChoices??[null];
  // Validate concrete units before counting them in the denominator.
  const variants=jobs.map(job=>buildV39GachaCandidateUnit(job?{...source,jobChoices:[job]}:source,{
    id:"gacha-ticket-candidate",rarity:tier,random:()=>0,preserveExplicitGrowth:true
  })).filter(unit=>unit.derivedCharacter?.ok&&unit.level===totalLevel);
  return variants.length?{name,levels,variants}:null;
}

export function getV39GachaTierTicketBox(lineup,group,tier,{includeHit=true}={}){
  const ticketCost=costByTier.get(tier);
  if(!ticketCost)return null;
  const bands=projectV39GachaFusionBands(lineup,group,tier,{prepare:prepareCandidate,includeHit});
  return bands?{...bands,ticketCost}:null;
}

export function getV39GachaStarterBox(lineup=getV39GachaTierTicketLineup()){
  return getV39GachaTierTicketBox(lineup,"standard",1,{includeHit:false});
}

export function drawV39GachaStarterUnits(box,count,{random=Math.random}={}){
  if(box?.normal?.tier!==1||box.hit.candidates.length)return [];
  return drawV39GachaTierTickets(box,{tickets:0},[],{count,random,testMode:true})?.drawn??[];
}

function canDraw(box){
  return box?.status==="normal-only"||box?.status==="normal-and-hit";
}

export function getV39GachaTierTicketLimit(box,progress,ownedCount,{testMode=false}={}){
  if(!canDraw(box)||progress.expedition)return 0;
  const budget=Math.min(testMode?Infinity:progress.tickets,config.ticketSpendLimit);
  // The isolated test roster contains every available class; match the old test summon path.
  const freeSlots=config.rosterLimit-(testMode?0:ownedCount);
  return Math.max(0,Math.min(freeSlots,Math.floor(budget/box.ticketCost)));
}

// Transaction result only. The caller applies both roster and wallet together on success.
export function drawV39GachaTierTickets(box,progress,units,{count,random=Math.random,testMode=false}={}){
  const limit=getV39GachaTierTicketLimit(box,progress,units.length,{testMode});
  if(!Number.isInteger(count)||count<1||count>limit)return null;
  const occupied=new Set(units.map(row=>row.id));
  const drawn=[];
  let serial=0;
  for(let index=0;index<count;index++){
    const selected=pickV39GachaFusionPreviewCandidate(box,random());
    const variants=selected?.candidate.variants;
    if(!variants?.length)return null;
    const roll=variants.length===1?0:random();
    if(!Number.isFinite(roll)||roll<0||roll>=1)return null;
    let id;
    do{id=`gacha-ticket-unit-${++serial}`;}while(occupied.has(id));
    drawn.push({...structuredClone(variants[Math.floor(roll*variants.length)]),id});
  }
  return {drawn,tickets:progress.tickets-(testMode?0:count*box.ticketCost)};
}
