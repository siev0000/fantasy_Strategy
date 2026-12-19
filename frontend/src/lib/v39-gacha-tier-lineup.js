import {resolveV39EnemyResultComposition} from "./v39-enemy-class-composition.js";

const RULES=Object.freeze({
  1:{normal:95,hit:5,level:10,hitLevel:11},
  2:{normal:95,hit:5,level:15,hitLevel:21},
  3:{normal:97,hit:3,level:25,hitLevel:31}
});
// These switches control dedicated ticket boxes only, never candidate eligibility
// or which Tier can appear as the next-Tier prize in another box.
const enabledBoxes=Object.freeze({
  standard:Object.freeze({1:true,2:false,3:false}),
  animals:Object.freeze({1:true,2:true,3:false}),
  insects:Object.freeze({1:true,2:true,3:false}),
  mythic:Object.freeze({1:false,2:true,3:true}),
  spirits:Object.freeze({1:true,2:true,3:true}),
  angels:Object.freeze({1:true,2:true,3:true}),
  demons:Object.freeze({1:true,2:true,3:true}),
  slimes:Object.freeze({1:false,2:true,3:true}),
  undead:Object.freeze({1:true,2:true,3:true}),
  demihumans:Object.freeze({1:true,2:true,3:true})
});

export function getV39GachaEnabledBoxTiers(group,boxes=enabledBoxes){
  const options=Object.hasOwn(boxes,group)?boxes[group]:null;
  return options?[1,2,3].filter(tier=>options[tier]===true):[];
}

const text=value=>String(value??"").trim().normalize("NFC");
const speciesGroups=new Map([["動物","animals"],["蟲","insects"],["粘体","slimes"],["亜人","demihumans"]]);
const catalogGroups=new Map([["アンデッド","undead"],["デヴィル","demons"],["セレスチャル","angels"],["エレメンタル","spirits"]]);
const mythicMarkers=new Set(["マジックビースト","マジックインセクト","ホーリービースト","ホーリーインセクト","ミシカルビースト","ディヴァインビースト"]);
const fusionOnly=new Set(["ショゴスタイプ","ショゴス","ニョグタ","ウボ・サスラ"]);
const standardSlimeRate=5; // Absolute percent per paid draw, not a weight within the normal band.
function add(map,key,row){
  if(!key)return;
  const rows=map.get(key)??[];
  rows.push(row);
  map.set(key,rows);
}

export function buildV39GachaFusionPreview({recipeRows=[],enemyRows=[],classRows=[],summonRows=[],directSpeciesRows=[]}={}){
  const recipes=new Map(),classes=new Map(),enemies=new Map(),families=new Map();
  for(const row of recipeRows)add(recipes,text(row.合成結果),row);
  // Established direct species can also come from the class table. Recipe
  // entries, including conflicting or incomplete ones, are never overridden.
  for(const row of directSpeciesRows)if(!recipes.has(text(row.名前)))
    add(recipes,text(row.名前),{Tier:row.Tire});
  for(const row of classRows)add(classes,text(row.名前),row);
  for(const row of enemyRows)add(enemies,text(row.種族名),row);
  for(const row of summonRows)add(families,text(row.名称),catalogGroups.get(text(row.分類)));
  const candidates=[],held=[];
  const hold=(name,reason,detail=[])=>held.push({name,reason,detail});
  for(const [name,rows] of recipes){
    if(fusionOnly.has(name)||/ゴーレム/.test(name)){hold(name,"excluded");continue;}
    // Recipe status governs fusion, not gacha eligibility; require exported unit data and a valid composition below.
    const tiers=[...new Set(rows.map(row=>Number(row.Tier)))];
    if(tiers.length!==1||!Number.isInteger(tiers[0])||tiers[0]<1||tiers[0]>4){hold(name,"result-tier-unresolved");continue;}
    const resultTier=tiers[0];
    const enemyMatches=enemies.get(name)??[];
    // Keep the shared result-composition rules and ignore wild encounter Lv/ranges.
    const composition=resolveV39EnemyResultComposition(name,enemyMatches,classRows);
    if(!composition.ok){hold(name,composition.reason,composition.detail);continue;}
    const race=classes.get(composition.race)?.[0];
    if(/ゴーレム/.test(composition.race)||text(race?.種類)==="傀儡"){hold(name,"excluded");continue;}
    const members=composition.classNames.map(className=>{
      const row=classes.get(className)?.[0];
      return {name:className,tier:Number(row?.Tire),hp:Number(row?.HP)};
    });
    if(members.some(row=>!Number.isFinite(row.hp)||row.hp<=0||!Number.isInteger(row.tier)||row.tier<1)){
      hold(name,"class-not-usable");continue;
    }
    if(Math.max(...members.map(row=>row.tier))!==resultTier){hold(name,"class-tier-mismatch");continue;}
    const missing=Array.from({length:resultTier},(_,i)=>i+1).filter(tier=>!members.some(row=>row.tier===tier));
    if(missing.length){hold(name,"missing-lower-tier",missing);continue;}
    const familyNames=families.get(name)??[];
    const baseFamilies=familyNames.length?[]:(families.get(composition.race)??[]).filter(family=>family==="undead"||family==="spirits");
    const explicitFamily=[...new Set([...familyNames,...baseFamilies].filter(Boolean))];
    const group=members.some(row=>mythicMarkers.has(row.name))
      ?"mythic":explicitFamily.length===1?explicitFamily[0]:explicitFamily.length===0?speciesGroups.get(text(race?.種類)):null;
    if(!group){hold(name,"family-unresolved");continue;}
    candidates.push({name,resultTier,group,race:composition.race,className:composition.className,members});
  }
  return {candidates,held};
}

function assignLevels(candidate,totalLevel){
  const levels=[];
  for(let tier=1;tier<=candidate.resultTier;tier++){
    const members=candidate.members.filter(row=>row.tier===tier);
    const budget=tier===candidate.resultTier?totalLevel-10*(tier-1):10;
    // The order for assigning a remainder (including Lv0) is still undecided.
    if(!members.length||budget<0||budget%members.length!==0)return null;
    for(const {name} of members)levels.push({name,level:budget/members.length});
  }
  return levels;
}

function makeBand(candidates,{tier,totalLevel,prepare}){
  const eligible=[],held=[];
  for(const candidate of candidates.filter(row=>row.resultTier===tier)){
    const levels=candidate.base?[]:assignLevels(candidate,totalLevel);
    if(!levels){held.push({name:candidate.name,reason:"allocation-order-unresolved"});continue;}
    const projected=prepare?prepare(candidate,levels,{tier,totalLevel}):{name:candidate.name,levels};
    if(!projected){held.push({name:candidate.name,reason:"unit-not-usable"});continue;}
    eligible.push(projected);
  }
  return {tier,totalLevel,candidates:eligible,held,status:eligible.length?"ready":"empty"};
}

export function projectV39GachaFusionBands(snapshot,group,tier,{prepare,boxes}={}){
  if(!Number.isInteger(tier))return null;
  const rule=RULES[tier];
  if(!rule||!getV39GachaEnabledBoxTiers(group,boxes).includes(tier))return null;
  const pool=snapshot.candidates.filter(row=>row.box?row.box===group:group==="standard"||row.group===group);
  const normal=makeBand(pool,{tier,totalLevel:rule.level,prepare});
  // Both bands use the same eligible family pool; the next Tier alone selects the bonus.
  const hit=makeBand(pool,{tier:tier+1,totalLevel:rule.hitLevel,prepare});
  const fixedSlime=group==="standard"&&tier===1?normal.candidates.find(row=>row.name==="スライム"):null;
  const status=normal.status==="empty"?"normal-empty"
    :fixedSlime&&normal.candidates.length===1?"distribution-unavailable"
    :hit.status==="empty"?"normal-only":"normal-and-hit";
  function effective(band,probability,fixed=null){
    const others=band.candidates.filter(row=>row!==fixed);
    const fixedProbability=fixed&&probability>0?standardSlimeRate:null;
    const perCandidateProbability=others.length&&probability!==null
      ?(probability-(fixedProbability??0))/others.length:null;
    const candidates=[
      ...(fixed?[{...fixed,probability:fixedProbability??probability}]:[]),
      ...others.map(row=>({...row,probability:perCandidateProbability}))
    ];
    return {...band,candidates,probability,perCandidateProbability,fixedProbability};
  }
  const rates=status==="normal-empty"?[0,0]:status==="normal-only"?[100,0]
    :status==="normal-and-hit"?[rule.normal,rule.hit]:[null,null];
  return {status,normal:effective(normal,rates[0],fixedSlime),hit:effective(hit,rates[1])};
}

export function pickV39GachaFusionPreviewCandidate(bands,roll){
  if(!bands||!Number.isFinite(roll)||roll<0||roll>=1||
    !["normal-only","normal-and-hit"].includes(bands.status))return null;
  const percent=roll*100;
  const isNormal=percent<bands.normal.probability;
  const band=isNormal?bands.normal:bands.hit;
  if(!band.candidates.length||!(band.probability>0))return null;
  let offset=isNormal?percent:percent-bands.normal.probability;
  let last=null;
  for(const candidate of band.candidates){
    if(!(candidate.probability>0))continue;
    last=candidate;
    if(offset<candidate.probability)return {candidate,band:isNormal?"normal":"hit"};
    offset-=candidate.probability;
  }
  // Guard against accumulation rounding at a band's upper edge.
  return last?{candidate:last,band:isNormal?"normal":"hit"}:null;
}
