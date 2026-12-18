import {resolveV39EnemyResultComposition} from "./v39-enemy-class-composition.js";

const RULES=Object.freeze({
  1:{normal:95,hit:5,level:10,hitLevel:11},
  2:{normal:95,hit:5,level:15,hitLevel:21},
  3:{normal:97,hit:3,level:25,hitLevel:31}
});
const text=value=>String(value??"").trim().normalize("NFC");
const speciesGroups=new Map([["動物","animals"],["蟲","insects"],["粘体","slimes"],["亜人","demihumans"]]);
const catalogGroups=new Map([["アンデッド","undead"],["デヴィル","demons"],["セレスチャル","angels"],["エレメンタル","spirits"]]);
const mythicMarkers=new Set(["マジックビースト","マジックインセクト","ホーリービースト","ホーリーインセクト","ミシカルビースト","ディヴァインビースト"]);
// Documented exceptions, not a hand-maintained lineup.
const mythicExceptions=new Set(["インペリアルマンモス","フェニックス"]);
const fusionOnly=new Set(["ショゴスタイプ","ショゴス","ニョグタ","ウボ・サスラ"]);
const scopePending=(group,tier)=>group==="standard"||((group==="animals"||group==="insects")&&tier===2);

function add(map,key,row){
  if(!key)return;
  const rows=map.get(key)??[];
  rows.push(row);
  map.set(key,rows);
}

export function buildV39GachaFusionPreview({recipeRows=[],enemyRows=[],classRows=[],summonRows=[]}={}){
  const recipes=new Map(),classes=new Map(),enemies=new Map(),families=new Map();
  for(const row of recipeRows)add(recipes,text(row.合成結果),row);
  for(const row of classRows)add(classes,text(row.名前),row);
  for(const row of enemyRows)add(enemies,text(row.種族名),row);
  for(const row of summonRows)add(families,text(row.名称),catalogGroups.get(text(row.分類)));
  const candidates=[],held=[];
  const hold=(name,reason,detail=[])=>held.push({name,reason,detail});
  for(const [name,rows] of recipes){
    if(fusionOnly.has(name)||/ゴーレム/.test(name)){hold(name,"excluded");continue;}
    if(!rows.some(row=>text(row.状態)==="確定")){hold(name,"recipe-not-confirmed");continue;}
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
    const group=mythicExceptions.has(name)||members.some(row=>mythicMarkers.has(row.name))
      ?"mythic":explicitFamily.length===1?explicitFamily[0]:explicitFamily.length===0?speciesGroups.get(text(race?.種類)):null;
    if(!group){hold(name,"family-unresolved");continue;}
    candidates.push({name,resultTier,group,race:composition.race,members});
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

function makeBand(candidates,{probability,tier,totalLevel,pending}){
  if(pending)return {probability,tier,totalLevel,candidates:[],held:[],status:"scope-pending"};
  const eligible=[],held=[];
  for(const candidate of candidates.filter(row=>row.resultTier===tier)){
    const levels=assignLevels(candidate,totalLevel);
    if(!levels){held.push({name:candidate.name,reason:"allocation-order-unresolved"});continue;}
    eligible.push({name:candidate.name,levels});
  }
  const perCandidateProbability=eligible.length?probability/eligible.length:null;
  return {probability,tier,totalLevel,candidates:eligible,held,perCandidateProbability,status:eligible.length?"ready":"empty"};
}

export function projectV39GachaFusionBands(snapshot,group,tier){
  if(!Number.isInteger(tier))return null;
  const rule=RULES[tier];
  if(!rule)return null;
  const pool=snapshot.candidates.filter(row=>group==="standard"||row.group===group);
  const normal=makeBand(pool,{probability:rule.normal,tier,totalLevel:rule.level});
  const hit=makeBand(pool,{probability:rule.hit,tier:tier+1,totalLevel:rule.hitLevel,pending:scopePending(group,tier)});
  // This is a partial (fusion-only) analysis, not a complete live summon pool.
  return {normal,hit};
}
