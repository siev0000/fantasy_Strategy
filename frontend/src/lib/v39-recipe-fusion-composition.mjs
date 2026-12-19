import {autoV39RecipeFusionAllocation,selectV39RecipeFusionInheritance} from './v39-recipe-fusion-allocation.mjs';
import {動物属性クラス対応} from './animal-artwork-config.js';
import {INSECT_EVOLUTION_CLASSES} from './insect-artwork-config.js';
import {isV39ProfessionClassRow,parseV39ClassCondition,splitV39ClassCondition} from './v39-class-rules.js';

const bodies=new Set(Object.values(INSECT_EVOLUTION_CLASSES));
const attributes=new Set([...Object.keys(動物属性クラス対応),'フォレストアニマル',
  'フレイムエレメンタル','フロストエレメンタル','ウォーターエレメンタル','エアエレメンタル',
  'アースエレメンタル','サンダーエレメンタル','ポイズンエレメンタル','プラントエレメンタル',
  'ゾンビ','スケルトン','ゴースト']);
const sizes=new Set(['ジャイアントフォーム','タイタンフォーム','ジャイアントウーズ','タイタンウーズ',
  'ジャイアントインセクト','ラージビースト']);
const basicSizes=new Set(['ジャイアントフォーム','ジャイアントウーズ']);
function group(name){
  if(bodies.has(name))return 'body';
  if(attributes.has(name))return 'attribute-state';
  if(sizes.has(name))return 'size';
  // Higher elemental and size lineages can occupy a basic result's slot,
  // but are not freely selectable as new additional classes.
  if(/^(アーク|グレーター|エルダー)/.test(name)&&attributes.has(name.replace(/^(アーク|グレーター|エルダー)/,'')))return 'attribute-state';
  return '';
}
function allowed(name){return bodies.has(name)||attributes.has(name)||basicSizes.has(name);}
const fail=(reason,detail=[])=>({ok:false,reason,detail});

// Bounds and selected names must be supplied by a trusted recipe resolver,
// not by UI input. Native basic classes are never removed by slot checks.
export function resolveV39RecipeFusionInheritanceCandidates({composition,materialLevels,classRows}={}){
  if(!composition?.ok||!Array.isArray(composition.classNames)||!composition.classNames.length||
    !materialLevels||!Array.isArray(classRows))return fail('invalid-composition');
  const registered=new Set(classRows.map(row=>row.名前));
  const base=new Set(composition.classNames);
  const occupied=new Set(composition.classNames.map(group).filter(Boolean));
  const candidates=[];
  for(const [name,level] of Object.entries(materialLevels)){
    const slot=group(name);
    if(!Number.isSafeInteger(level)||level<=0||base.has(name)||!registered.has(name)||!allowed(name)||!slot||occupied.has(slot))continue;
    // Slime-specific giant form is not a generic body class.
    if(name==='ジャイアントウーズ'&&classRows.find(row=>row.名前===composition.race)?.種類!=='粘体')continue;
    if(name==='ジャイアントフォーム'&&classRows.find(row=>row.名前===composition.race)?.種類==='粘体')continue;
    candidates.push({name,groups:[slot]});
  }
  return {ok:true,baseClasses:composition.classNames.map(name=>({name,groups:[group(name)].filter(Boolean)})),candidates};
}

export function allocateV39ResolvedRecipeFusion({composition,materialLevels,classRows,boundsByClass,selectedNames,totalLevel,requiredBonusNames=[]}={}){
  const resolved=resolveV39RecipeFusionInheritanceCandidates({composition,materialLevels,classRows});
  if(!resolved.ok)return resolved;
  const selection=selectV39RecipeFusionInheritance({...resolved,selectedNames});
  if(!selection.ok)return selection;
  const selectedSet=new Set(selection.classes.map(row=>row.name));
  if(!Array.isArray(requiredBonusNames)||requiredBonusNames.some(name=>!selectedSet.has(name)))return fail('recipe-bonus-composition-mismatch');
  if(!boundsByClass||typeof boundsByClass!=='object'||Array.isArray(boundsByClass))return fail('missing-class-bounds');
  const classes=selection.classes.map(row=>({name:row.name,min:boundsByClass[row.name]?.min,max:boundsByClass[row.name]?.max}));
  // A selected inheritance must actually be acquired; Lv0 belongs only to explicitly
  // permitted native composition entries, never a newly inherited mutation.
  if(classes.some(row=>selectedNames.includes(row.name)&&!(row.min>=1)))return fail('invalid-inherited-minimum');
  const allocated=autoV39RecipeFusionAllocation({totalLevel,classes});
  if(!allocated.ok)return allocated;
  return {...allocated,race:composition.race,className:composition.className,inheritedClassNames:[...selectedNames]};
}

/** Encounter Lv ranges are independent of the level earned by fusion. */
export function resolveV39RecipeFusionPlan({composition,materialLevels,classRows,totalLevel,requiredBonusNames=[],classCap,canUseUndead=()=>false}={}){
  const pool=resolveV39RecipeFusionInheritanceCandidates({composition,materialLevels,classRows});
  if(!pool.ok)return pool;
  const rows=new Map(classRows.map(row=>[row.名前,row]));
  const complete=row=>row&&['HP','攻撃','防御','魔力','精神','速度','命中'].every(key=>typeof row[key]==='number'&&Number.isFinite(row[key]));
  if(typeof classCap!=='function'||!Number.isSafeInteger(totalLevel)||totalLevel<1)return fail('invalid-trial-bounds');
  function bounds(names){
    const out={};
    for(const name of names){
      const row=rows.get(name);
      if(!complete(row))return fail('incomplete-result-class',[name]);
      const max=classCap(name,row);
      if(!Number.isSafeInteger(max)||max<1)return fail('unknown-class-cap',[name]);
      out[name]={min:1,max};
    }
    for(const name of names){
      const row=rows.get(name);
      if(composition.classNames.includes(name)&&isV39ProfessionClassRow(row))continue;
      for(const condition of splitV39ClassCondition(row.条件クラス)){
        const requirement=parseV39ClassCondition(condition);
        if(!requirement||!Object.hasOwn(out,requirement.token))return fail('missing-prerequisite-class',[name,condition]);
        out[requirement.token].min=Math.max(out[requirement.token].min,requirement.required);
      }
      if(Number(row.合計Lv)>totalLevel)return fail('insufficient-class-total-level',[name]);
    }
    if(Object.values(out).some(row=>row.min>row.max))return fail('prerequisite-above-cap');
    return {ok:true,boundsByClass:out};
  }
  const base=composition.classNames;
  if(requiredBonusNames.some(name=>!base.includes(name)))return fail('recipe-bonus-composition-mismatch');
  let selectedNames=[];
  let checked=bounds(base);
  if(!checked.ok)return checked;
  if(Object.values(checked.boundsByClass).reduce((sum,row)=>sum+row.min,0)>totalLevel)return fail('insufficient-level-budget');
  // Stable material/class order wins a conflict; never remove base classes.
  for(const candidate of pool.candidates){
    const name=candidate.name;
    if(['ゾンビ','スケルトン','ゴースト'].includes(name)&&!canUseUndead(name))continue;
    const next=[...selectedNames,name];
    if(!selectV39RecipeFusionInheritance({...pool,selectedNames:next}).ok)continue;
    const proposed=bounds([...base,...next]);
    if(!proposed.ok||Object.values(proposed.boundsByClass).reduce((sum,row)=>sum+row.min,0)>totalLevel)continue;
    selectedNames=next;checked=proposed;
  }
  return {ok:true,composition,selectedNames,boundsByClass:checked.boundsByClass};
}

export {resolveV39RecipeFusionPlan as resolveV39RecipeFusionTrialPlan};
