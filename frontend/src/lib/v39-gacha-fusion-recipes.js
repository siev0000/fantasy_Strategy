import aptitudeConfig from '../../../config/v39-gacha-fusion-aptitudes.json';
import targetConfig from '../../../config/v39-gacha-fusion-targets.json';
import {getV39GachaDisallowedJobs} from './v39-gacha-job-rules.js';
import {resolveV39SummonCatalogComposition} from './v39-summon-rules.js';
import {collectV39FusionClassLevels,getV39AnimalFusionVariants} from './v39-monster-fusion-growth.js';
import {resolveV39RaceDefinition} from './v39-race-definitions.js';
import config from '../../../config/v39-gacha-fusion-recipes.json';
import {getGameDataRows} from './game-data-registry.js';
import {collectV39FusionAptitudes} from './v39-fusion-aptitudes.js';

const normalSlimeRecipeIds=new Set(targetConfig.normalSlimeEvolutionRecipeIds);
const classRowsByName=new Map(getGameDataRows('クラス').map(row=>[row.名前,row]));

function materialLabel({type,name,operator,value,count,attribute}){
  if(type==='animalArtworkVariant')return `${attribute}の派生画像がある動物 ×${count}`;
  if(type==='baseStat')return `基礎${name} ${operator} ${value} ×${count}`;
  return `${name} ×${count}`;
}

export function hasV39GachaFusionReplacement(resultName){
  return config.recipes.some(({status,result})=>status==='confirmed'
    &&result.name===resultName&&(result.type==='fusionRecipe'
      || resultName==='ワイバーン'&&result.type==='class'));
}

export const gachaClassReplacementRecipes=config.recipes.filter(({group,status,pending,materials,result})=>
  group==='dragon'&&status==='confirmed'&&!pending?.length&&result.type==='class'
  &&[2,3].includes(materials.length)&&materials.every(row=>row.count===1)
  &&materials[0].type==='class'
  &&materials.slice(1).every(row=>row.type==='class'||row.type==='baseStat'&&row.operator==='>'));

export const gachaAdaptiveSlimeRecipe=config.recipes.find(({id,status,pending})=>
  id==='slime-adaptive'&&status==='confirmed'&&!pending?.length);

function getGachaSummonComposition(catalog,result){
  const composition=catalog&&resolveV39SummonCatalogComposition(catalog);
  const className=result.classOverride;
  if(!composition||!className||className===composition.className)return composition;
  if(composition.className===composition.race||Object.hasOwn(composition.levels,className)
    ||!getGameDataRows('クラス').some(row=>row.名前===className))return null;
  const levels=Object.fromEntries(Object.entries(composition.levels)
    .map(([name,level])=>[name===composition.className?className:name,level]));
  return {...composition,className,levels};
}

export function getV39GachaDedicatedRecipes(sheetRows){
  const summonRows=new Map(getGameDataRows('召喚モンスターリスト').map(row=>[row.名称,row]));
  return config.recipes.flatMap(({id,status,pending,result,materials})=>{
    if(status!=='confirmed'||pending?.length||materials.some(row=>row.type!=='class'))return [];
    const recipe={id:`gacha:${id}`,合成結果:result.name,requirements:materials,bonuses:[],acquiredSkills:[]};
    if(result.type==='fusionRecipe'){
      const source=sheetRows.find(row=>row.合成結果===result.name);
      return source?[{...source,...recipe,獲得スキル:source.獲得スキル}]:[];
    }
    if(result.type!=='summonCatalog')return [];
    const catalog=summonRows.get(result.name);
    const composition=getGachaSummonComposition(catalog,result);
    if(!composition||getV39GachaDisallowedJobs(composition.race,composition.levels).length)return [];
    return [{...recipe,catalog,composition}];
  });
}

// The two additional catalogs select results only. Actual recipes supply the
// material slots, level limits and availability, including sheet migrations.
export const gachaAdditionalResultNames=new Set([...targetConfig.recipes,...config.recipes]
  .filter(row=>row.status==='confirmed').map(row=>row.result.name));

export function getV39GachaEvolutionGuides(recipes){
  const direct=new Set(recipes.map(row=>row.合成結果));
  return [...gachaClassReplacementRecipes,...getV39AnimalFusionVariants()].flatMap(recipe=>{
    const name=recipe.result.name;
    if(direct.has(name)||!classRowsByName.has(name))return [];
    return [{...recipe,materialLabels:recipe.materials.map(materialLabel)}];
  });
}

function describeTargetCondition(condition, classes, fusionResults) {
  if(!condition||typeof condition!=='object')return null;
  if(condition.all||condition.any){
    const branches=condition.all??condition.any;
    if(!Array.isArray(branches)||!branches.length||condition.all&&condition.any)return null;
    const children=branches.map(branch=>describeTargetCondition(branch,classes,fusionResults));
    if(children.some(child=>!child))return null;
    const joiner=condition.all?'＋':' または ';
    return children.length===1?children[0]:`（${children.join(joiner)}）`;
  }
  const {type,name}=condition;
  if(type==='aptitude'&&Object.hasOwn(aptitudeConfig.aptitudeDefinitions,name))return aptitudeConfig.aptitudeDefinitions[name].name;
  if(type==='species'&&(classes.has(name)||resolveV39RaceDefinition(name)))return `種族 ${name}`;
  if(type==='class'&&classes.has(name))return name;
  if(type==='fusionResult'&&fusionResults.has(name))return `合成結果 ${name}`;
  // Tier needs a rule for choosing the relevant class when a unit has several.
  return null;
}

function matchesTargetCondition(unit,condition) {
  if(condition.all)return condition.all.every(item=>matchesTargetCondition(unit,item));
  if(condition.any)return condition.any.some(item=>matchesTargetCondition(unit,item));
  if(condition.type==='class')return unit.classes.has(condition.name);
  if(condition.type==='species')return unit.species.has(condition.name);
  if(condition.type==='fusionResult')return unit.result===condition.name;
  return condition.type==='aptitude'&&(unit.aptitudes.has(condition.name)
    ||condition.name==='GOLEM'&&unit.classTypes?.has('傀儡'));
}

function indexTargetMaterial(unit,classes,fusionResults,normalEvolution=false) {
  const race=resolveV39RaceDefinition(unit.race);
  const species=new Set([unit.race,race?.name,race?.className].filter(Boolean));
  const levels=collectV39FusionClassLevels(unit)||{};
  const ownedClasses=new Set(Object.keys(levels).filter(name=>levels[name]>0&&classes.has(name)));
  const result=fusionResults.has(unit.fusionGrowth?.recipeName)?unit.fusionGrowth.recipeName:'';
  const aptitudes=normalEvolution?collectV39FusionAptitudes(ownedClasses,unit.fusionGrowth?.recipeName)
    :new Set([...species,...ownedClasses,result].flatMap(name=>aptitudeConfig.unitNameAptitudes[name]??[]));
  const classTypes=normalEvolution?new Set([...ownedClasses].flatMap(name=>
    String(classRowsByName.get(name)?.種類??'').split('/').map(type=>type.trim()))):null;
  return {id:unit.id,level:unit.level,species,classes:ownedClasses,result,aptitudes,classTypes};
}

export function getV39GachaBaseClassOutcomes(main,sub) {
  return main?.raceOnly?getBaseClassOutcomes(main,sub,false):[];
}

export function getV39SlimeEvolutionOutcomes(main,sub) {
  return main?.race==='スライム'?getBaseClassOutcomes(main,sub,true):[];
}

function getBaseClassOutcomes(main,sub,normalEvolution) {
  if(!sub||main.id===sub.id||aptitudeConfig.schemaVersion!==2
    ||targetConfig.schemaVersion!==1||targetConfig.scope!=='gacha-only')return [];
  const supported=targetConfig.recipes.filter(recipe=>recipe.execution==='replaceBaseClass'&&recipe.status==='confirmed'
    &&recipe.result.type==='class'&&!recipe.pending?.length&&recipe.materials.length===2&&recipe.materials.every(slot=>slot.count===1)
    &&(!normalEvolution||normalSlimeRecipeIds.has(recipe.id)));
  if(!supported.length)return [];
  const classes=new Set(getGameDataRows('クラス').map(row=>row.名前));
  const fusionResults=new Set(getGameDataRows('モンスター合成').map(row=>row.合成結果));
  const mainMaterial=indexTargetMaterial(main,classes,fusionResults,normalEvolution);
  const subMaterial=indexTargetMaterial(sub,classes,fusionResults,normalEvolution);
  return supported.filter(recipe=>{
    const requiredMain=recipe.materials.find(slot=>slot.role==='main');
    const requiredSub=recipe.materials.find(slot=>slot.role==='sub');
    return classes.has(recipe.result.name)&&recipe.result.name!==main.className
      &&requiredMain&&requiredSub
      &&describeTargetCondition(requiredMain.conditions,classes,fusionResults)&&describeTargetCondition(requiredSub.conditions,classes,fusionResults)
      &&matchesTargetCondition(mainMaterial,requiredMain.conditions)&&matchesTargetCondition(subMaterial,requiredSub.conditions);
  }).map(({id,result})=>({id:`target:${id}`,label:result.name,className:result.name,replaceBaseClass:true}));
}
