import config from "../../../config/v39-gacha-exploration.json";
import {parseV39ClassCondition} from "./v39-class-rules.js";
import {getGameDataRows} from "./game-data-registry.js";
import {buildV39GachaCandidateUnit,getV39GachaTierOneBaseCandidates} from "./v39-gacha-rules.js";
import {buildV39GachaFusionPreview,projectV39GachaFusionBands,pickV39GachaFusionPreviewCandidate} from "./v39-gacha-tier-lineup.js";
import {resolveV39UnitExpNeed,resolveV39UnitRaceCategory} from "./v39-unit-experience.js";

const costByTier=new Map([[1,1],[2,10],[3,30]]);
const legacyBaseBoxes=new Map([
  ["standard","standard"],["animals","beasts"],["insects","insects"],["spirits","spirits"],
  ["undead","undead"],["demihumans","demihumans"]
]);

// A spirit's established evolution path is an independent source. Follow
// only unique single-parent links, one Tier at a time from the known base pool.
function spiritEvolutions(classRows,bases,recipeNames){
  const classes=new Map();
  for(const row of classRows){
    const name=row.名前?.trim();
    if(name)classes.set(name,classes.has(name)?null:row);
  }
  const roots=new Set(bases.map(row=>row.name));
  const usable=(row,tier)=>Number(row?.Tire)===tier&&Number(row?.HP)>0;
  const candidates=[];
  for(const [name,row] of classes){
    const resultTier=Number(row?.Tire);
    if(resultTier<2||resultTier>4||!Number.isInteger(resultTier)||recipeNames.has(name))continue;
    let current=row;
    const members=[];
    for(let tier=resultTier;tier>=1;tier--){
      if(!usable(current,tier))break;
      members.unshift({name:current.名前.trim(),tier});
      current=classes.get(parseV39ClassCondition(current.条件クラス)?.token);
    }
    if(members.length!==resultTier||!roots.has(members[0].name))continue;
    candidates.push({name,resultTier,group:"spirits",race:members[0].name,className:name,members});
  }
  return candidates;
}

// Reuse approved base pools, not the legacy weights or advanced roster lists.
export function getV39GachaTierTicketLineup(){
  const recipeRows=getGameDataRows("モンスター合成"),classRows=getGameDataRows("クラス");
  const directSpeciesRows=classRows.filter(row=>row.種類==="粘体"&&Number(row.Tire)>=2&&
    row.名前!=="ジャイアントウーズ"&&row.名前!=="タイタンウーズ");
  const snapshot=buildV39GachaFusionPreview({
    recipeRows,enemyRows:getGameDataRows("出現敵"),classRows,
    summonRows:getGameDataRows("召喚モンスターリスト"),directSpeciesRows
  });
  const candidates=[...snapshot.candidates.filter(row=>!["ジャイアントウーズ","タイタンウーズ"].includes(row.name))];
  for(const [box,legacy] of legacyBaseBoxes){
    const configBox=config.drawBoxes.find(row=>row.id===legacy);
    // Query only the existing base route: advancedRate is not part of the base pool.
    for(const base of getV39GachaTierOneBaseCandidates({...configBox,advancedRate:0})){
      if(/ゴーレム|^(ショゴスタイプ|ショゴス|ニョグタ|ウボ・サスラ)$/.test(base.name))continue;
      candidates.push({name:base.name,box,resultTier:1,base});
    }
  }
  // Keep the base devil's existing job/equipment path, but use its class Tier
  // (not the legacy catalog's level-based rarity). Do not widen the standard pool.
  const devilBase={classDraw:{names:["デヴィル"],ratesByTier:{1:100},withJobs:true}};
  for(const base of getV39GachaTierOneBaseCandidates(devilBase))
    candidates.push({name:base.name,box:"demons",resultTier:1,base});
  candidates.push(...spiritEvolutions(classRows,candidates.filter(row=>row.box==="spirits"),
    new Set(recipeRows.map(row=>row.合成結果?.trim()))));
  return {...snapshot,candidates};
}

function prepareCandidate(candidate,levels,{tier,totalLevel}){
  const {name,race,className,base}=candidate;
  if(name==="ドレイク"||name==="ワイバーン")return null;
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

export function getV39GachaTierTicketBox(lineup,group,tier){
  const ticketCost=costByTier.get(tier);
  if(!ticketCost)return null;
  // When both routes identify the same species in a Tier 1 box, keep the established base route.
  const baseNames=new Set(lineup.candidates.filter(row=>row.box===group&&row.resultTier===tier).map(row=>row.name));
  const candidates=lineup.candidates.filter(row=>row.base||row.resultTier!==tier||!baseNames.has(row.name));
  const bands=projectV39GachaFusionBands({candidates},group,tier,{prepare:prepareCandidate});
  return bands?{...bands,ticketCost}:null;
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
