import gachaRecipes from '../../../config/v39-gacha-fusion-recipes.json';
import {resolveV39GachaDefeatReward,resolveV39UnitExpDisplay,resolveV39UnitExpNeed,resolveV39UnitLevelCap,resolveV39UnitRaceCategory,resolveV39UnitTotalExpForLevel,V39_UNIT_LEVEL_CAP} from './v39-unit-experience.js';
import {resolveV39RaceDefinition} from './v39-race-definitions.js';
import {getGameDataRows} from './game-data-registry.js';
import {resolveV39AnimalMutationArtworkReference,動物属性クラス対応,動物派生画像属性,
  getEvolutionParts,BODY_EVOLUTION_CLASSES,getAnimalUndeadClasses as undeadMutationsFor} from './animal-artwork-config.js';
import {hasV39MonsterSheetFrame,resolveMonsterSheetArtwork} from './monster-sheet-artwork.js';
import {canV39SpeciesBecomeUndead} from './v39-undead-species-rules.js';
import {V39_CLASS_PROGRESSION_BALANCE} from './v39-gameplay-balance.js';
import {applyV39DerivedCharacterData} from '../v39/unit/v39-character-derived-rules.js';
import {collectV39FusionAptitudes} from './v39-fusion-aptitudes.js';
import {parseV39ClassCondition} from './v39-class-rules.js';
import {isV39OrdinaryAnimal,resolveV39AnimalFusionClassCap} from './v39-animal-army-profile.js';
import {allocateV39ResolvedRecipeFusion,resolveV39RecipeFusionPlan} from './v39-recipe-fusion-composition.mjs';

const text=value=>String(value??'').trim();
const fail=reason=>({ok:false,reason});
const spiritMutations = {
  フレイムエレメンタル:'フレイムアニマル',
  フロストエレメンタル:'フロストアニマル',
  ウォーターエレメンタル:'シーアニマル',
  エアエレメンタル:'ウィンドアニマル',
  アースエレメンタル:'ストーンアニマル'
};
const aptitudeMutations = {
  FIRE:'フレイムアニマル',
  ICE:'フロストアニマル',
  WATER:'シーアニマル',
  WIND:'ウィンドアニマル',
  EARTH:'ストーンアニマル',
  THUNDER:'スパークアニマル',
  POISON:'ポイズンアニマル'
};
const poisonRecipe=gachaRecipes.recipes.find(({id,status})=>id==='animal-poison'&&status==='confirmed');
const poisonMaterial=poisonRecipe?.materials.find(({type,count})=>type==='class'&&count===1);
const speciesClass=unit=>resolveV39RaceDefinition(unit.race)?.className||unit.race;
function matchesEvolutionPart(material,part){
  if(part==='感知'||part==='機動力'||part==='毛皮'){
    if(!['動物','蟲','動物/蟲'].includes(material?.種類))return false;
    if(part==='毛皮')return Number(material.装甲)>=50;
    return part==='感知'?Number(material.索敵)>=100:Number(material.脚数)>=4;
  }
  return Number(material?.[part])>0;
}
function canShowFusionVariant(race,className){
  return !!resolveV39AnimalMutationArtworkReference({race,className},hasV39MonsterSheetFrame);
}

const attributeAnimalClasses=new Set([...Object.keys(動物属性クラス対応),'フォレストアニマル']);
// A native angel or soul on a different species must never become a replaceable class.
const mutationClassesByRace=new Map();
function animalMutationClasses(race){
  if(mutationClassesByRace.has(race))return mutationClassesByRace.get(race);
  const classes=new Set([...attributeAnimalClasses,...undeadMutationsFor(race)]);
  for(const name of Object.keys(動物派生画像属性)){
    if(!classes.has(name)&&canShowFusionVariant(race,name))classes.add(name);
  }
  mutationClassesByRace.set(race,classes);
  return classes;
}
const bodyEvolutionClasses=new Set(Object.values(BODY_EVOLUTION_CLASSES));
const ownedVariantClasses=(levels,classes)=>Object.keys(levels).filter(name=>levels[name]>0&&classes.has(name));
export const isV39FusionVariantClass=name=>attributeAnimalClasses.has(name)||bodyEvolutionClasses.has(name);

export const isV39SizeFormFusionId=id=>id.startsWith('size-form:');
export function resolveV39FusionTotalLevelCap(unit){
  if(isV39OrdinaryAnimal(unit))return V39_UNIT_LEVEL_CAP;
  return unit.fusionGrowth?.gachaLevelCap??resolveV39UnitLevelCap(unit);
}
function animalOutcomeCapacity(levels,outcome){
  return resolveV39AnimalFusionClassCap(outcome.className)-(levels[outcome.className]??0)-(levels[outcome.previous]??0);
}
function animalBaseGrowthOrder(race,levels){
  const mutations=ownedVariantClasses(levels,animalMutationClasses(race));
  const raceCap=resolveV39AnimalFusionClassCap(race);
  if(mutations.length!==1)return [[race,raceCap]];
  const [mutation]=mutations;
  return [[race,V39_CLASS_PROGRESSION_BALANCE.classLevelLimit],[mutation,resolveV39AnimalFusionClassCap(mutation)],[race,raceCap]];
}
function animalBaseGrowthCapacity(race,levels){
  const growth=animalBaseGrowthOrder(race,levels);
  return [...new Map(growth)].reduce((sum,[name,cap])=>sum+Math.max(0,cap-(levels[name]??0)),0);
}
const giantForm='ジャイアントフォーム';
const titanForm='タイタンフォーム';
const giantOoze='ジャイアントウーズ';
const titanOoze='タイタンウーズ';
const sizeFormClasses=[giantForm,titanForm,giantOoze,titanOoze,'ジャイアントインセクト','ラージビースト'];
const isGiantSpecies=unit=>['巨人','ジャイアント'].includes(text(unit.derivedCharacter?.race||unit.race));
const isLargeFusionMaterial=unit=>Number(unit.status?.SIZ??unit.derivedCharacter?.status?.SIZ??unit.SIZ)>=500;
const canSupplyGiantForm=unit=>isGiantSpecies(unit)||isLargeFusionMaterial(unit);

export function getV39SizeFormFusionOutcomes(main,sub){
  if(!sub||main.id===sub.id||main.level>=V39_UNIT_LEVEL_CAP)return [];
  const levels=collectV39FusionClassLevels(main);
  if(!levels)return [];
  const classes=getGameDataRows('クラス');
  const slime=classes.some(row=>row.名前===speciesClass(main)&&row.種類==='粘体');
  const [giant,titan]=slime?[giantOoze,titanOoze]:[giantForm,titanForm];
  const sizeClassRenames=slime?[[giantForm,giantOoze],[titanForm,titanOoze]]
    .filter(([oldName,newName])=>levels[oldName]>0&&!levels[newName]&&main.className!==oldName):[];
  for(const [oldName,newName] of sizeClassRenames)levels[newName]=levels[oldName];
  const limit=V39_CLASS_PROGRESSION_BALANCE.classLevelLimit;
  const className=(levels[giant]??0)<limit?giant:titan;
  if(className===giant&&!canSupplyGiantForm(sub))return [];
  const classRow=classes.find(row=>row.名前===className);
  if(!classRow||(levels[className]??0)>=limit)return [];
  if(className===titan){
    const prerequisite=parseV39ClassCondition(classRow.条件クラス);
    const materialLevels=collectV39FusionClassLevels(sub);
    if(!prerequisite||(levels[prerequisite.token]??0)<prerequisite.required
      ||(!isLargeFusionMaterial(sub)&&!sizeFormClasses.some(name=>materialLevels?.[name]>0)))return [];
  }
  return [{id:`size-form:${className}`,className,sizeForm:true,sizeClassRenames,
    label:`${className}${levels[className]?'を強化':'を取得'}`}];
}

function animalMutationChange(race,levels,incoming,id,label){
  if(!canShowFusionVariant(race,incoming))return null;
  const owned=ownedVariantClasses(levels,animalMutationClasses(race));
  if(!owned.length)return {id,label,className:incoming};
  if(owned.length!==1||owned[0]===incoming)return null;
  const [previous]=owned;
  return {id:'replace:'+previous+':'+incoming,label:previous+'から'+incoming+'へ変更',className:incoming,previous};
}

function attributeOutcomes(race,levels,incoming) {
  const undeadMutations=undeadMutationsFor(race);
  const outcomes=ownedVariantClasses(levels,animalMutationClasses(race))
    .filter(name=>!undeadMutations.includes(name)&&canShowFusionVariant(race,name))
    .map(name=>({id:'keep:'+name,label:name+'を維持・強化',className:name}));
  const change=animalMutationChange(race,levels,incoming,'add:'+incoming,incoming+'を取得');
  if(change)outcomes.push(change);
  return outcomes;
}

export const threeMaterialAnimalRecipes=gachaRecipes.recipes.filter(({group,status,materials,result,pending})=>
  group==='animalMutation'&&status==='confirmed'&&!pending?.length&&result.type==='animalMutation'
  &&materials.length===3&&materials[0].role==='main'&&materials[0].type==='animalArtworkVariant'
  &&materials[0].attribute===result.attribute&&materials[0].count===1
  &&materials.slice(1).every(row=>row.type==='class'&&row.count===1));

export function getV39AnimalFusionVariants(){
  const classes=getGameDataRows('クラス');
  const recipes=poisonMaterial?[...threeMaterialAnimalRecipes,poisonRecipe]:threeMaterialAnimalRecipes;
  return recipes.flatMap(recipe=>{
    const species=classes.map(row=>row.名前).filter(name=>canShowFusionVariant(name,recipe.result.name));
    return species.length?[{...recipe,species}]:[];
  });
}

export function getV39GachaThreeMaterialOutcomes(main,recipe) {
  const race=speciesClass(main),incoming=recipe.result.name;
  const levels=collectV39FusionClassLevels(main);
  const classes=getGameDataRows('クラス');
  if(!levels||main.level>=resolveV39FusionTotalLevelCap(main)
    ||!classes.some(row=>row.名前===incoming)||!canShowFusionVariant(race,incoming))return [];
  return attributeOutcomes(race,levels,incoming)
    .filter(outcome=>!isV39OrdinaryAnimal(main)||animalOutcomeCapacity(levels,outcome)>0)
    .map(outcome=>({...outcome,id:recipe.id+':'+outcome.id}));
}

export function getV39GachaFusionOutcomes(main,sub,{useMaterialAptitudes=false}={}){
  const race=speciesClass(main);
  const levels=collectV39FusionClassLevels(main);
  if(!race||!levels)return [];
  const outcomes=[{id:'base',label:'基礎種族を強化',className:race}];
  if(main.level>=resolveV39FusionTotalLevelCap(main))return outcomes;

  const classRows=getGameDataRows('クラス');
  const registered=new Set(classRows.map(row=>row.名前));
  const subRace=speciesClass(sub);
  const undeadMutations=undeadMutationsFor(race);
  const bodyParts=getEvolutionParts(race);
  if(bodyParts.length&&!undeadMutations.some(name=>levels[name]>0)){
    const material=classRows.find(row=>row.名前===subRace);
    const owned=ownedVariantClasses(levels,bodyEvolutionClasses);
    for(const part of new Set(bodyParts)){
      const className=BODY_EVOLUTION_CLASSES[part];
      if(!registered.has(className)||!matchesEvolutionPart(material,part)||!canShowFusionVariant(race,className))continue;
      if(!owned.length||owned.includes(className)){
        outcomes.push({id:`body:${className}`,label:`${part}を強化`,className});
      }else if(owned.length===1){
        const [previous]=owned;
        const oldPart=Object.keys(BODY_EVOLUTION_CLASSES).find(name=>BODY_EVOLUTION_CLASSES[name]===previous);
        outcomes.push({id:`body:replace:${previous}:${className}`,label:`${oldPart}から${part}へ変更`,className,previous});
      }
    }
  }
  const poisonClass=poisonRecipe?.result.name;
  const poisonMatches=poisonMaterial?.name===subRace&&canShowFusionVariant(race,poisonClass);
  const incoming=spiritMutations[subRace]||(poisonMatches?poisonClass:null);
  const attributes=new Set(incoming?[incoming]:[]);
  const materialLevels=collectV39FusionClassLevels(sub)||{};
  // 王は属性・部位の置換対象に含めない。
  const king='モンスターキング';
  const hasMaterialClass=name=>name===subRace||name===sub.className||materialLevels[name]>0;
  if(registered.has(king)&&[king,'アークデヴィル','アークエンジェル'].some(hasMaterialClass)
    &&canShowFusionVariant(race,king)){
    outcomes.push({id:'king:'+king,className:king,label:king+(levels[king]?'を強化':'を取得')});
  }
  for(const name of Object.keys(動物派生画像属性)){
    if(hasMaterialClass(name))attributes.add(name);
  }
  if(useMaterialAptitudes){
    const classes=Object.entries(materialLevels).filter(([,level])=>level>0).map(([name])=>name);
    for(const id of collectV39FusionAptitudes(classes,sub.fusionGrowth?.recipeName)){
      const attribute=aptitudeMutations[id];
      if(attribute)attributes.add(attribute);
    }
  }
  const variants=new Map();
  for(const attribute of attributes){
    if(!registered.has(attribute)||!canShowFusionVariant(race,attribute))continue;
    for(const outcome of attributeOutcomes(race,levels,attribute))variants.set(outcome.id,outcome);
  }
  outcomes.push(...variants.values());
  const specialFusion=[main.fusionGrowth?.recipeName,main.strongFusionResultName]
    .map(text).some(name=>name&&name!==race&&name!==text(main.race));
  for(const mutation of undeadMutations){
    if(specialFusion||!registered.has(mutation))continue;
    if(mutation!==subRace&&!(mutation==='ヴァンパイア'&&materialLevels[mutation]>0))continue;
    const id='undead:'+mutation;
    if(levels[mutation]>0){
      if(canShowFusionVariant(race,mutation))outcomes.push({id,label:mutation+'を強化',className:mutation});
    }else{
      const alreadyMutated=undeadMutations.some(name=>levels[name]>0);
      const eligible=canV39SpeciesBecomeUndead(alreadyMutated?{race}:main,mutation);
      const change=eligible&&animalMutationChange(race,levels,mutation,id,mutation+'化');
      if(change)outcomes.push(change);
    }
  }
  if(!isV39OrdinaryAnimal(main))return outcomes;
  return outcomes.filter(outcome=>(outcome.id==='base'
    ?animalBaseGrowthCapacity(race,levels):animalOutcomeCapacity(levels,outcome))>0);
}

export function getV39GachaFusionAppearanceClasses(main,outcome){
  if(!outcome||outcome.replaceBaseClass||outcome.sizeForm)return [];
  const race=speciesClass(main);
  const undeadMutations=undeadMutationsFor(race);
  const levels=collectV39FusionClassLevels(main);
  if(undeadMutations.includes(outcome.className)||undeadMutations.some(name=>name!==outcome.previous&&levels[name]>0))return [];
  return [...new Set([outcome.className,...Object.keys(levels).filter(name=>levels[name]>0)])]
    .filter(name=>name!==outcome.previous
      &&(name==='モンスターキング'||動物派生画像属性[name]||getEvolutionParts(race).some(part=>BODY_EVOLUTION_CLASSES[part]===name))
      &&canShowFusionVariant(race,name));
}

export const V39_GACHA_FUSION_LEVEL_GAIN=2;
const experienceFusionRate=0.5;

// Only active classes can receive levels. Former species and Lv0 entries stay fixed.
function distributeFusionLevels(levels,race,priorSpecies=[],gain=0){
  const {classLevelLimit:cap,baseExpOverflowLimit}=V39_CLASS_PROGRESSION_BALANCE;
  const active=Object.keys(levels).filter(name=>levels[name]>0&&!priorSpecies?.includes(name));
  if(!active.includes(race))return null;
  const next={...levels};
  let pool=gain;
  for(const name of active){
    const excess=Math.max(0,next[name]-cap);
    next[name]-=excess;
    pool+=excess;
  }
  const baseGain=Math.min(pool,cap-next[race]);
  next[race]+=baseGain;
  pool-=baseGain;
  while(pool>0){
    const open=active.filter(name=>next[name]<cap);
    if(!open.length)break;
    const share=Math.max(1,Math.floor(pool/open.length));
    for(const name of open){
      const added=Math.min(pool,share,cap-next[name]);
      next[name]+=added;
      pool-=added;
    }
  }
  if(pool>(gain>0?0:baseExpOverflowLimit))return null;
  next[race]+=pool;
  return next;
}

export function redistributeV39SavedFusionLevels(unit){
  const growth=unit.fusionGrowth,levels=growth?.levelsByClass;
  if(!levels||unit.reincarnationGrowthStart||unit.summon)return unit;
  const values=Object.values(levels);
  if(!values.some(lv=>lv>V39_CLASS_PROGRESSION_BALANCE.classLevelLimit)
    ||!values.every(lv=>Number.isSafeInteger(lv)&&lv>=0)
    ||values.reduce((sum,lv)=>sum+lv,0)!==unit.level)return unit;
  const race=speciesClass(unit);
  const next=distributeFusionLevels(levels,race,growth.priorSpecies);
  if(!next||Object.keys(next).every(name=>levels[name]===next[name]))return unit;
  return {...unit,fusionGrowth:{...growth,levelsByClass:next},
    prerequisiteClassLevels:Object.fromEntries(Object.entries(next).filter(([name])=>name!==race&&name!==unit.className))};
}

export function experienceFusionProgress(unit){
  const levels=collectV39FusionClassLevels(unit);
  const room=levels?experienceFusionCapacity(levels,speciesClass(unit),unit.fusionGrowth?.priorSpecies):0;
  const category=resolveV39UnitRaceCategory(unit);
  const exp=unit.fusionGrowth?.baseExp??resolveV39UnitExpDisplay(unit).exp;
  const need=room>0&&unit.level<resolveV39FusionTotalLevelCap(unit)?resolveV39UnitExpNeed(unit.level,category):0;
  return {level:unit.level,exp,need,total:resolveV39UnitTotalExpForLevel(unit.level,category)+exp};
}

function experienceFusionCapacity(levels,race,priorSpecies){
  if(!levels[race]||priorSpecies?.includes(race))return 0;
  const cap=V39_CLASS_PROGRESSION_BALANCE.classLevelLimit;
  return Object.entries(levels).reduce((room,[name,level])=>
    level>0&&!priorSpecies?.includes(name)?room+cap-level:room,0);
}

// The evolved species takes over the portrait and future growth, not the previous species' earned levels.
export function evolveV39SpeciesLevels(levels,previous,incoming,totalLevel,priorSpecies=[]){
  const next={...levels};
  if(!next[previous]||previous===incoming)return null;
  next[previous]=Math.min(next[previous],V39_CLASS_PROGRESSION_BALANCE.classLevelLimit);
  const others=Object.entries(next).reduce((sum,[name,level])=>sum+(name===incoming?0:level),0);
  next[incoming]=totalLevel-others;
  if(next[incoming]<1)return null;
  return {levelsByClass:next,priorSpecies:[...new Set([...priorSpecies,previous])].filter(name=>name!==incoming)};
}

export function applyV39GachaFusionOutcome(main,subs,outcome,appearanceClass,{targetLevel,requireArtwork=true}={}){
  const race=speciesClass(main);
  const levels=collectV39FusionClassLevels(main);
  if(!levels)return null;
  const sizeClassRenames=outcome.sizeClassRenames??[];
  for(const [oldName,newName] of sizeClassRenames){
    levels[newName]=levels[oldName];
    delete levels[oldName];
  }
  const family=bodyEvolutionClasses.has(outcome.className)?bodyEvolutionClasses:animalMutationClasses(race);
  if(family.has(outcome.className)){
    if(outcome.previous&&(!family.has(outcome.previous)||!(levels[outcome.previous]>0)))return null;
    if(!(levels[outcome.className]>0)&&ownedVariantClasses(levels,family).some(name=>name!==outcome.previous))return null;
  }
  const initialBaseLevel=main.fusionGrowth?.baseLevel??(main.raceOnly?levels[race]:main.level);
  const animalGrowth=isV39OrdinaryAnimal(main);
  const gachaLevelCap=outcome.sizeForm?V39_UNIT_LEVEL_CAP:resolveV39FusionTotalLevelCap(main);
  const experienceOnly=outcome.id==='base';
  const animalGrowthOrder=animalGrowth?animalBaseGrowthOrder(race,levels):[];
  const existingMutation=animalGrowthOrder[1]?.[0];
  const growsAnimalMutation=existingMutation===outcome.className&&!outcome.previous&&!outcome.replaceBaseClass;
  const capacity=experienceOnly?experienceFusionCapacity(levels,race,main.fusionGrowth?.priorSpecies)
    :outcome.sizeForm?V39_CLASS_PROGRESSION_BALANCE.classLevelLimit-(levels[outcome.className]??0)
    :growsAnimalMutation?animalBaseGrowthCapacity(race,levels)
    :animalGrowth&&!outcome.replaceBaseClass?animalOutcomeCapacity(levels,outcome):Infinity;
  const acquiresClass=outcome.className!==race&&!(levels[outcome.className]>0);
  const transfersAnimalLevels=animalGrowth&&acquiresClass&&!outcome.sizeForm&&!outcome.previous&&!outcome.replaceBaseClass;
  const transferThreshold=V39_CLASS_PROGRESSION_BALANCE.classLevelLimit;
  const animalSurplus=transfersAnimalLevels
    ?Object.values(levels).reduce((sum,current)=>sum+Math.max(0,current-transferThreshold),0):0;
  const category=resolveV39UnitRaceCategory(main);
  let baseExp=main.fusionGrowth?.baseExp??resolveV39UnitExpDisplay(main).exp;
  let target=targetLevel;
  if(experienceOnly){
    const limit=Math.min(gachaLevelCap,main.level+capacity);
    if(main.level>=limit)return main;
    const gained=subs.reduce((sum,sub)=>sum+Math.floor(resolveV39GachaDefeatReward(sub).exp*experienceFusionRate),0);
    if(!gained)return main;
    baseExp+=gained;
    target=main.level;
    while(target<limit){
      const need=resolveV39UnitExpNeed(target,category);
      if(baseExp<need)break;
      baseExp-=need;
      target++;
    }
    if(target===limit)baseExp=0;
  }else{
    target??=Math.max(main.level,...subs.map(unit=>unit.level))+V39_GACHA_FUSION_LEVEL_GAIN*subs.length;
  }
  const requestedLevel=animalSurplus>0?main.level+1:outcome.sizeForm?Math.max(main.level+1,target):target;
  const level=Math.min(gachaLevelCap,main.level+capacity,requestedLevel);
  const increase=level-main.level;
  if(increase<=0&&!experienceOnly)return main;
  if(outcome.replaceBaseClass){
    const className=outcome.className;
    const evolution=evolveV39SpeciesLevels(levels,race,className,level,main.fusionGrowth?.priorSpecies);
    if(!evolution)return null;
    const baseLevel=initialBaseLevel+increase;
    const baseExp=main.fusionGrowth?.baseExp??resolveV39UnitExpDisplay(main).exp;
    const category=resolveV39UnitRaceCategory({race:className,className,raceOnly:true});
    const totalExp=resolveV39UnitTotalExpForLevel(level,category)+baseExp;
    const {gachaAppearance,...previousGrowth}=main.fusionGrowth??{};
    const next=applyV39DerivedCharacterData({...main,name:className,race:className,className,level,exp:baseExp,totalExp,
      ...(targetLevel===undefined?{}:{画像ファイル:undefined,画像番号:undefined,imageFile:undefined,imageIndex:undefined,sheetFile:undefined,sheetNumber:undefined,画像シート:undefined}),
      fusionAppearanceClass:'',strongAnimalClassName:'',strongAnimalClassLevel:0,
      prerequisiteClassLevels:Object.fromEntries(Object.entries(evolution.levelsByClass).filter(([name])=>name!==className)),
      fusionGrowth:{...previousGrowth,...evolution,recipeName:className,gachaLevelCap,baseLevel,baseExp,classExp:{...previousGrowth.classExp},
        baseNeed:resolveV39UnitExpNeed(baseLevel,category)}});
    if(requireArtwork&&!resolveMonsterSheetArtwork(next)?.src)return null;
    const hp=Math.max(1,Math.floor(next.maxHp*(main.hp??main.currentHp)/Math.max(1,main.maxHp)));
    return {...next,hp,currentHp:hp,status:{...next.status,exp:baseExp,totalExp}};
  }
  const moved=outcome.previous?levels[outcome.previous]:0;
  if(outcome.previous)delete levels[outcome.previous];
  let transferred=0,baseTransferred=0;
  if(animalSurplus>0||acquiresClass&&!outcome.sizeForm&&!animalGrowth){
    const transferCapacity=capacity-increase;
    for(const [name,current] of Object.entries(levels)){
      if(!animalGrowth&&name===race&&main.className!==race)continue;
      const excess=Math.min(Math.max(0,current-transferThreshold),transferCapacity-transferred);
      levels[name]-=excess;
      transferred+=excess;
      if(name===race||!animalGrowth&&name===main.className)baseTransferred+=excess;
    }
  }
  if(experienceOnly){
    const next=distributeFusionLevels(levels,race,main.fusionGrowth?.priorSpecies,increase);
    if(!next)return null;
    Object.assign(levels,next);
  }else if(growsAnimalMutation){
    const growth=animalGrowthOrder.slice(1);
    if(existingMutation){
      const [[,firstCap],[mutation,mutationCap]]=animalGrowthOrder;
      const excess=Math.min(Math.max(0,levels[race]-firstCap),Math.max(0,mutationCap-levels[mutation]));
      levels[race]-=excess;
      levels[mutation]+=excess;
    }
    let remaining=increase;
    for(const [name,cap] of growth){
      const current=levels[name]??0;
      const gained=Math.min(remaining,Math.max(0,cap-current));
      levels[name]=current+gained;
      remaining-=gained;
    }
  }else levels[outcome.className]=(levels[outcome.className]||0)+moved+transferred+increase;
  if(Object.values(levels).reduce((total,current)=>total+current,0)!==level)return null;
  const baseLevel=experienceOnly?level:animalGrowth?levels[race]:initialBaseLevel-baseTransferred+(outcome.className===race?increase:0);
  const classExp={...main.fusionGrowth?.classExp};
  for(const [oldName,newName] of sizeClassRenames){
    if(!Object.hasOwn(classExp,oldName))continue;
    classExp[newName]=classExp[oldName];
    delete classExp[oldName];
  }
  if(outcome.previous&&Object.hasOwn(classExp,outcome.previous)){
    classExp[outcome.className]=(classExp[outcome.className]||0)+classExp[outcome.previous];
    delete classExp[outcome.previous];
  }
  if(outcome.className!==race)classExp[outcome.className]??=0;
  const totalExp=resolveV39UnitTotalExpForLevel(level,category)+baseExp;
  const sizeAppearance=outcome.sizeForm&&canShowFusionVariant(race,outcome.className)?outcome.className:'';
  const selectedAppearance=outcome.sizeForm||outcome.id==='base'?sizeAppearance||main.fusionGrowth?.gachaAppearance:
    appearanceClass||(undeadMutationsFor(race).includes(outcome.className)?outcome.className:undefined);
  const next=applyV39DerivedCharacterData({...main,level,exp:baseExp,totalExp,
    strongAnimalClassName:'',strongAnimalClassLevel:0,
    fusionAppearanceClass:outcome.sizeForm?main.fusionAppearanceClass:
      appearanceClass||(main.fusionAppearanceClass===outcome.previous?'':main.fusionAppearanceClass),
    fusionGrowth:{...main.fusionGrowth,levelsByClass:levels,gachaLevelCap,baseLevel,baseExp,
      gachaAppearance:selectedAppearance,
      baseNeed:resolveV39UnitExpNeed(baseLevel,category),classExp},
    prerequisiteClassLevels:Object.fromEntries(Object.entries(levels).filter(([name])=>name!==race&&name!==main.className))});
  const hp=Math.max(1,Math.floor(next.maxHp*(main.hp??main.currentHp)/Math.max(1,main.maxHp)));
  return {...next,hp,currentHp:hp,status:{...next.status,exp:baseExp,totalExp}};
}

export function collectV39FusionClassLevels(unit){
  const derived=unit?.derivedCharacter;
  if(!derived?.ok)return null;
  // Older saves may have the fusion allocation without a matching derived prerequisite list.
  const savedLevels=unit.fusionGrowth?.levelsByClass;
  if(savedLevels){
    const entries=Object.entries(savedLevels);
    if(entries.every(([name,level])=>text(name)&&Number.isSafeInteger(level)&&level>=0)
      &&entries.reduce((sum,[,level])=>sum+level,0)===unit.level)return {...savedLevels};
  }
  const levels={};
  const add=(name,value)=>{if(text(name)&&Number.isFinite(Number(value))&&Number(value)>=0)levels[text(name)]=(levels[text(name)]||0)+Math.floor(Number(value));};
  const race=derived.race||unit.race;
  add(resolveV39RaceDefinition(race)?.className||race,derived.raceLevels);
  add(derived.className||unit.className,derived.classLevels);
  for(const [name,value] of Object.entries(derived.prerequisiteClassLevels||{}))add(name,value);
  if(derived.strongAnimalClassName)add(derived.strongAnimalClassName,derived.strongAnimalClassLevel);
  return levels;
}

function fractionalProgress(value,category){
  const level=Math.floor(value),fraction=Math.max(0,Math.round((value-level)*1e12)/1e12);
  const need=resolveV39UnitExpNeed(level,category);
  return {level,fraction,exp:fraction*need,need};
}

// Reserve required classes, then apportion the remaining integer budget once.
function inheritedLevels(weights,required,budget){
  const rows=Object.entries(weights).filter(([name,weight])=>weight>0||required.has(name)).map(([name,weight],index)=>({name,weight,index,level:required.has(name)?1:0}));
  for(const name of required)if(!rows.some(row=>row.name===name))return fail(`素材に必要クラスがありません: ${name}`);
  let remaining=budget-rows.reduce((sum,row)=>sum+row.level,0);
  if(remaining<0)return fail('完成Lvでは、条件・獲得クラスをすべてLv1以上で保持できません');
  const total=rows.reduce((sum,row)=>sum+row.weight,0);
  if(remaining&&!total)return fail('素材の種族・クラスLvを取得できません');
  for(const row of rows){const share=remaining?remaining*row.weight/total:0;row.level+=Math.floor(share);row.remainder=share-Math.floor(share);}
  const extra=budget-rows.reduce((sum,row)=>sum+row.level,0);
  const ranked=[...rows].sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
  for(let i=0;i<extra;i++)ranked[i].level++;
  return {ok:true,levels:Object.fromEntries(rows.filter(row=>row.level>0).map(row=>[row.name,row.level]))};
}

export function calculateV39MonsterFusionGrowth({materials=[],requiredClasses=[],acquiredClasses=[],levelCap=120,gachaLevelGain=null,catalogLevels=null,evolutionSpecies=null,retainMainClassLevels=false,recipeAllocation=null}={}){
  if(materials.length<2)return fail('合体には異なる素材ユニットが2体以上必要です');
  const ids=materials.map(unit=>text(unit.id));
  if(ids.some(id=>!id)||new Set(ids).size!==ids.length)return fail('同じ素材ユニットを重複して使用できません');
  if(materials.some(unit=>!Number.isSafeInteger(unit.level)||unit.level<1))return fail('素材Lvが不正です');
  const required=new Set(requiredClasses.map(text).filter(Boolean));
  const acquired=[...new Set(acquiredClasses.map(text).filter(Boolean))];
  const materialLevels={};
  const canInheritGiantForm=materials.slice(1).some(canSupplyGiantForm);
  for(const [index,unit] of materials.entries()){
    const levels=collectV39FusionClassLevels(unit);
    if(!levels)return fail(`種族・クラスLvを取得できません: ${unit.name||unit.id}`);
    for(const [name,value] of Object.entries(levels)){
      if(name===giantForm&&index>0&&!canInheritGiantForm)continue;
      if(value>0)materialLevels[name]=(materialLevels[name]??0)+value;
    }
  }
  const sourceLevel=materials.reduce((sum,unit)=>sum+unit.level,0);
  if(!Number.isSafeInteger(sourceLevel))return fail('素材Lvの合計が大きすぎます');
  for(const name of required)if(!(materialLevels[name]>0))return fail(`素材に必要クラスがありません: ${name}`);
  const highestLevel=Math.max(...materials.map(unit=>unit.level));
  const addedValue=gachaLevelGain===null?(sourceLevel-highestLevel)/5:gachaLevelGain*(materials.length-1);
  const catalogEntries=Object.entries(catalogLevels||{});
  const catalogTotal=catalogEntries.reduce((sum,[,lv])=>sum+lv,0);
  const rawLevel=highestLevel+addedValue;
  const targetValue=gachaLevelGain===null&&recipeAllocation===null?rawLevel:Math.min(levelCap,rawLevel);
  if(targetValue>levelCap)return fail(`合体後のLvが上限${levelCap}を超えます`);
  if(recipeAllocation!==null){
    if(evolutionSpecies||retainMainClassLevels||catalogLevels)return fail('新規レシピ配分と既存進化・カタログ配分を同時に指定できません');
    const classRows=getGameDataRows('クラス');
    let plan=recipeAllocation;
    if(recipeAllocation.auto===true||recipeAllocation.trial===true){
      const composition=recipeAllocation.composition;
      plan=resolveV39RecipeFusionPlan({
        composition,classRows,totalLevel:Math.floor(targetValue),requiredBonusNames:acquired,
        classCap:(name,row)=>['動物','蟲','動物/蟲'].includes(row.種類)
          ?resolveV39AnimalFusionClassCap(name):V39_CLASS_PROGRESSION_BALANCE.classLevelLimit
      });
      if(!plan.ok)return fail('出現敵の構成・クラス条件を確認してください: '+plan.reason+(plan.detail?.length?' / '+plan.detail.join('、'):''));
    }
    const names=plan.composition?.classNames;
    if(!Array.isArray(names)||!names.length||names.some(name=>!Number.isSafeInteger(plan.boundsByClass?.[name]?.max)))return fail('合成先のクラスLv上限を確認できません');
    const recipeCap=Math.min(levelCap,names.reduce((sum,name)=>sum+plan.boundsByClass[name].max,0));
    const cappedLevel=Math.min(targetValue,recipeCap);
    const result=allocateV39ResolvedRecipeFusion({
      ...plan,selectedNames:[],materialLevels:{},classRows,totalLevel:Math.floor(cappedLevel),requiredBonusNames:acquired
    });
    if(!result.ok)return fail('結果構成・配分を確定できません: '+result.reason);
    const levelsByClass=result.levelsByClass;
    const acquiredPool=acquired.reduce((sum,name)=>sum+levelsByClass[name],0);
    const baseValue=cappedLevel-acquiredPool;
    const baseProgress=fractionalProgress(baseValue,resolveV39UnitRaceCategory({race:result.race}));
    const acquiredProgress=Object.fromEntries(acquired.map(name=>[name,{
      ...fractionalProgress(levelsByClass[name],resolveV39UnitRaceCategory({race:name})),finalLevel:levelsByClass[name]
    }]));
    return {ok:true,sourceLevel,highestLevel,targetValue:cappedLevel,rawLevel,recipeCap,baseValue,baseProgress,
      baseLevels:Object.fromEntries(Object.entries(levelsByClass).filter(([name])=>!acquired.includes(name))),
      acquiredProgress,acquiredPool,levelsByClass,level:result.totalLevel,requiredClasses:[...required],
      race:result.race,className:result.className,inheritedClassNames:result.inheritedClassNames,
      recipeAllocation:true,minimumLevel:result.minimum,boundsByClass:plan.boundsByClass};
  }
  if(evolutionSpecies){
    const main=materials[0],level=Math.floor(targetValue);
    const evolution=evolveV39SpeciesLevels(collectV39FusionClassLevels(main),speciesClass(main),evolutionSpecies,level,main.fusionGrowth?.priorSpecies);
    if(!evolution)return fail('進化先に配分できるLvがありません');
    const baseProgress=fractionalProgress(targetValue,resolveV39UnitRaceCategory({race:evolutionSpecies}));
    return {ok:true,sourceLevel,highestLevel,targetValue,baseValue:targetValue,baseProgress,
      baseLevels:{...evolution.levelsByClass},acquiredProgress:{},acquiredPool:0,...evolution,level,requiredClasses:[...required]};
  }
  let preserved=null;
  if(!catalogTotal&&!retainMainClassLevels){
    const budget=Math.floor(targetValue);
    const newClasses=new Set(acquired.filter(name=>!(materialLevels[name]>0)));
    const requiredMaterials=new Set([...required,...acquired.filter(name=>materialLevels[name]>0)]);
    const mainSpecies=speciesClass(materials[0]);
    if(materialLevels[mainSpecies]>0)requiredMaterials.add(mainSpecies);
    if(budget<requiredMaterials.size+newClasses.size)return fail('完成Lvでは、条件・獲得クラスをすべてLv1以上で保持できません');
    const bonusBudget=acquired.length
      ? Math.min(budget-requiredMaterials.size,Math.max(budget-highestLevel,newClasses.size)):0;
    const bonuses=inheritedLevels(Object.fromEntries(acquired.map(name=>[name,1])),newClasses,bonusBudget);
    if(!bonuses.ok)return bonuses;
    const materialBudget=budget-bonusBudget;
    const materialTotal=Object.values(materialLevels).reduce((sum,level)=>sum+level,0);
    const weights=Object.fromEntries(Object.entries(materialLevels).map(([name,level])=>
      [name,Math.max(0,materialBudget*level/materialTotal-(requiredMaterials.has(name)?1:0))]));
    const allocation=inheritedLevels(weights,requiredMaterials,materialBudget);
    if(!allocation.ok)return allocation;
    const levels=allocation.levels;
    for(const [name,level] of Object.entries(bonuses.levels))levels[name]=(levels[name]??0)+level;
    preserved={ok:true,levels};
  }else if(retainMainClassLevels){
    const [addedClass]=acquired;
    const levels=collectV39FusionClassLevels(materials[0]);
    const held=Object.values(levels).reduce((sum,value)=>sum+value,0);
    const current=levels[addedClass]??0;
    const increase=Math.min(Math.floor(targetValue)-held,V39_CLASS_PROGRESSION_BALANCE.classLevelLimit-current);
    if(!addedClass||acquired.length!==1||increase<1)return fail('新しいクラスに配分できるLvがありません');
    preserved={ok:true,levels:{...levels,[addedClass]:current+increase}};
  }
  const base=preserved??inheritedLevels(
    Object.fromEntries(catalogEntries.map(([name,lv])=>[name,Math.max(0,lv*targetValue/catalogTotal-1)])),
    new Set(Object.keys(catalogLevels)),targetValue
  );
  if(!base.ok)return base;
  const levelsByClass={...base.levels};
  const acquiredPool=acquired.reduce((sum,name)=>sum+levelsByClass[name],0);
  const baseValue=(preserved?Object.values(levelsByClass).reduce((sum,value)=>sum+value,0)+(targetValue%1):targetValue)-acquiredPool;
  const baseProgress=fractionalProgress(baseValue,resolveV39UnitRaceCategory(materials[0]));
  const acquiredProgress=Object.fromEntries(acquired.map(name=>[name,{
    ...fractionalProgress(levelsByClass[name],resolveV39UnitRaceCategory({race:name})),finalLevel:levelsByClass[name]
  }]));
  const level=Object.values(levelsByClass).reduce((sum,value)=>sum+value,0);
  if(level>levelCap)return fail(`合体後のLvが上限${levelCap}を超えます`);
  return {ok:true,sourceLevel,highestLevel,targetValue,baseValue,baseProgress,
    baseLevels:Object.fromEntries(Object.entries(levelsByClass).filter(([name])=>!acquired.includes(name))),acquiredProgress,
    acquiredPool,levelsByClass,level,requiredClasses:[...required]};
}
