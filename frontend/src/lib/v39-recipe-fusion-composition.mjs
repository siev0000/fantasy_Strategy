import {autoV39RecipeFusionAllocation,selectV39RecipeFusionInheritance} from './v39-recipe-fusion-allocation.mjs';
import {動物属性クラス対応} from './animal-artwork-config.js';
import {INSECT_EVOLUTION_CLASSES} from './insect-artwork-config.js';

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
