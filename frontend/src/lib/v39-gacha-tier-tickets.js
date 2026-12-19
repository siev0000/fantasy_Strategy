import config from "../../../config/v39-gacha-exploration.json";
import {parseV39ClassCondition} from "./v39-class-rules.js";
import {getGameDataRows} from "./game-data-registry.js";
import {parseV39EnemyClassColumn} from "./v39-enemy-class-composition.js";
import {buildV39GachaCandidateUnit} from "./v39-gacha-rules.js";
import {getV39InitialJobClasses} from "./v39-unit-creation-rules.js";
import {canV39GachaRaceUseJob} from "./v39-gacha-job-rules.js";
import {getV39PlayableRaceDefinitions,resolveV39RaceDefinition} from "./v39-race-definitions.js";
import {buildV39GachaFusionPreview,projectV39GachaFusionBands,pickV39GachaFusionPreviewCandidate,resolveV39GachaCandidateGroups} from "./v39-gacha-tier-lineup.js";
import {resolveV39UnitExpNeed,resolveV39UnitRaceCategory} from "./v39-unit-experience.js";

const costByTier=new Map([[1,1],[2,10],[3,30]]);
const familyBoxOnly=new Set(["angels","demons"]);
const className=row=>row?.名前?.trim();
function deriveBaseCandidates(classRows,recipeNames){
  const races=new Map(getV39PlayableRaceDefinitions().map(row=>[row.className,row]));
  const jobs=getV39InitialJobClasses().filter(row=>Number(row.Tire)===1&&Number(row.HP)>0);
  const duplicateNames=new Map();
  for(const row of classRows){
    const name=className(row);
    if(name)duplicateNames.set(name,(duplicateNames.get(name)??0)+1);
  }
  return classRows.flatMap(row=>{
    const name=className(row);
    if(!name||duplicateNames.get(name)!==1||Number(row.Tire)!==1||!(Number(row.HP)>0)
      ||recipeNames.has(name)||parseV39ClassCondition(row.条件クラス)?.token
      ||/ゴーレム|^(ショゴスタイプ|ショゴス|ニョグタ|ウボ・サスラ|ドレイク|ワイバーン)$/.test(name))return [];
    const groups=resolveV39GachaCandidateGroups(row.種類,[name]);
    if(!groups.length||groups.includes("animals"))return [];
    const race=races.get(name);
    const jobChoices=race?jobs.filter(job=>canV39GachaRaceUseJob(name,job.名前)):[];
    const displayName=resolveV39RaceDefinition(name)?.name??name;
    const base=jobChoices.length?{name:displayName,race:race.key,jobChoices}
      :{name:displayName,race:name,className:name,raceOnly:true};
    return [{name:displayName,group:groups[0],groups,resultTier:Number(row.Tire),base,
      sourceClass:name,standard:!groups.some(group=>familyBoxOnly.has(group))}];
  });
}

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

export function getV39GachaTierTicketLineup({enemyRows=getGameDataRows("出現敵")}={}){
  const recipeRows=getGameDataRows("モンスター合成"),classRows=getGameDataRows("クラス");
  const recipeNames=new Set(recipeRows.map(row=>row.合成結果?.trim()).filter(Boolean));
  const directSpeciesRows=classRows.filter(row=>row.種類==="粘体"&&Number(row.Tire)>=2&&
    row.名前!=="ジャイアントウーズ"&&row.名前!=="タイタンウーズ");
  const animalClasses=new Set(classRows.filter(row=>row.種類==="動物").map(className));
  const directEncounterNames=enemyRows.filter(row=>{
    const name=String(row.種族名??"").trim();
    const primary=parseV39EnemyClassColumn(row.種族)[0]?.name;
    return animalClasses.has(primary)&&!/^(ドレイク|ワイバーン)$/.test(name);
  }).map(row=>row.種族名);
  const snapshot=buildV39GachaFusionPreview({
    recipeRows,enemyRows,classRows,directSpeciesRows,directEncounterNames
  });
  const bases=deriveBaseCandidates(classRows,recipeNames);
  const candidates=[
    ...snapshot.candidates.filter(row=>!["ジャイアントウーズ","タイタンウーズ"].includes(row.name)).map(row=>{
      // Ordinary single-class animals retain the original unit construction and progression.
      if(!row.groups.includes("animals")||row.resultTier!==1||row.members.length!==1||row.name!==row.race)return row;
      return {...row,sourceClass:row.race,base:{name:row.name,race:row.race,className:row.race,raceOnly:true}};
    }),
    ...bases,
    ...spiritEvolutions(classRows,bases.filter(row=>row.groups.includes("spirits")).map(row=>({name:row.sourceClass})),recipeNames)
  ];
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

export function getV39GachaTierTicketBox(lineup,group,tier,{includeHit=true}={}){
  const ticketCost=costByTier.get(tier);
  if(!ticketCost)return null;
  // When both routes identify the same species in a Tier 1 box, keep the established base route.
  const baseNames=new Set(lineup.candidates.filter(row=>row.base&&row.resultTier===tier&&
    (group==="standard"?row.standard!==false:row.groups?.includes(group))).map(row=>row.name));
  const candidates=lineup.candidates.filter(row=>row.base||row.resultTier!==tier||!baseNames.has(row.name));
  const bands=projectV39GachaFusionBands({candidates},group,tier,{prepare:prepareCandidate,includeHit});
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
