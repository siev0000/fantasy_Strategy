import {isV39Undead} from './v39-corpse-types.js';
import {resolveV39UnitBaseBodyType} from './v39-body-types.js';
import {getV39MonsterSkills,getV39UnitMonsterSkills} from './v39-monster-skills.js';
import {getGameDataRows} from './game-data-registry.js';
import {gachaEvolutionKey} from './v39-gacha-fusion-history.js';
import {resolveV39EnemyResultComposition} from './v39-enemy-class-composition.js';
import {V39_GACHA_FUSION_LEVEL_GAIN,applyV39GachaFusionOutcome,calculateV39MonsterFusionGrowth,collectV39FusionClassLevels,getV39GachaFusionAppearanceClasses,getV39GachaFusionOutcomes,getV39GachaThreeMaterialOutcomes,getV39SizeFormFusionOutcomes,isV39SizeFormFusionId,threeMaterialAnimalRecipes,isV39FusionVariantClass,resolveV39FusionTotalLevelCap} from './v39-monster-fusion-growth.js';
import {applyV39DerivedCharacterData} from '../v39/unit/v39-character-derived-rules.js';
import {getHexDistance,getHexOffsetNeighbors} from './hex-grid.js';
import {resolveActionSkillRows} from './v39-combat-engine.js';
import {resolveV39SkillCooldownTurns} from './v39-turn-timing.js';
import defaults from '../../../config/v39-fusion-defaults.json';
import {isV39TestSkillModeEnabled} from './v39-test-skill-rules.js';
import {resolveV39UnitTotalExpForLevel,resolveV39UnitRaceCategory,resolveV39UnitLevelCap,V39_UNIT_LEVEL_CAP} from './v39-unit-experience.js';
import testFixture from '../../../config/v39-fusion-test.json';
import {canUseV39StoredSouls} from './v39-soul-storage.js';
import {canUnitEnterV39Tile} from './v39-terrain-traversal.js';
import {getV39StorageFacilities} from './v39-facility-storage.js';
import {isV39InvalidDataToken,parseV39ClassCondition} from './v39-class-rules.js';
import {describeV39FusionMaterial,isV39ElementalMaterialFamily,matchesV39ElementalMaterialFamily,matchesV39FusionMaterialCategory,parseV39FusionMaterials,resolveV39FusionRequirementNames} from './v39-fusion-material-types.js';
import {collectV39FusionAptitudes} from './v39-fusion-aptitudes.js';
import {resolveV39RaceDefinition} from './v39-race-definitions.js';
import {getV39SummonEquipmentGroups} from './v39-summon-rules.js';
import {applyV39GachaEquipment,resolveV39GachaFusionLoadout,retainV39GachaAccessories,getV39GachaAccessories} from './v39-gacha-equipment.js';
import {getV39GachaDisallowedJobs} from './v39-gacha-job-rules.js';
import {gachaAdaptiveSlimeRecipe,gachaClassReplacementRecipes,getV39GachaBaseClassOutcomes,getV39GachaDedicatedRecipes,getV39SlimeEvolutionOutcomes,hasV39GachaFusionReplacement} from './v39-gacha-fusion-recipes.js';
import {findV39FusionMaterialAssignment,findV39PartialFusionMaterialAssignment,getV39FusionLevelFailure,getV39FusionLevelRequirement} from './v39-fusion-level-requirements.js';

export const V39_GACHA_EXP_FUSION_ID = 'gacha-exp-fusion';
export const V39_GACHA_MUTATION_FUSION_ID = 'gacha-mutation-fusion';
export const V39_EVOLUTION_FUSION_ID = 'evolution-fusion';
const gachaExpFusionRecipe = {id:V39_GACHA_EXP_FUSION_ID,合成結果:'経験値合成'};
const gachaMutationFusionRecipe = {id:V39_GACHA_MUTATION_FUSION_ID,合成結果:'派生進化'};
const speciesEvolutionResults=new Set(defaults.speciesEvolutionResults);
const materialClassRows=new Map(getGameDataRows('クラス').map(row=>[row.名前,row]));

export const v39FusionResultKey=name=>`result:${name}`;
export function hasV39DiscoveredFusion(faction,key){
  return !!key&&((faction?.discoveredFusionKeys||[]).includes(key)
    || [...(faction?.units||[]),...(faction?.facilityStorage||[]).map(entry=>entry.unit)].some(unit=>
      unit?.fusionGrowth?.discoveryKey===key||(unit?.fusionGrowth?.recipeName&&v39FusionResultKey(unit.fusionGrowth.recipeName)===key)));
}

export function matchV39FusionMaterialRequirement(unit,name) {
  const levels=collectV39FusionClassLevels(unit);
  return resolveV39FusionRequirementNames(name).find(candidate=>Number(levels?.[candidate])>0) || '';
}

export function matchV39SharedFusionClasses(recipe,materials){
  return (recipe?.sharedClasses??[]).map(name=>materials.reduce((matched,unit)=>
    matched||(unit?matchV39FusionMaterialRequirement(unit,name):''),''));
}

function fusionSlotRequirement(recipe,index){
  return recipe?.requirements?.flatMap(row=>Array(Math.min(13,row?.count??0)).fill(row))[index];
}

const recipeRows=getGameDataRows('モンスター合成');
const resultNames=new Set(recipeRows.map(row=>row.合成結果));
// Reuse the master lookup across previews of different ingredient combinations.
// Only cache the encounter definition; bonuses belong to individual recipes.
const resultCompositions=new Map();
function recipeBase(name){
  if(!resultCompositions.has(name)){
    resultCompositions.set(name,resolveV39EnemyResultComposition(name,getGameDataRows('出現敵'),getGameDataRows('クラス')));
  }
  return resultCompositions.get(name);
}
const parsedMaterials=new Map(recipeRows.map(row=>[row,parseV39FusionMaterials(row.素材)]));
// A previously hard-coded alternative must not bypass the sheet conditions.
const migratedResults=new Set(recipeRows.filter(row=>parsedMaterials.get(row)
  .some(r=>r?.condition||r?.minClassLevel||r?.minTier)).map(row=>row.合成結果));
const encounterNames=new Map(getGameDataRows('出現敵').filter(row=>row.ID).map(row=>[row.ID,row.種族名]));
function resultIdentity(unit){
  return unit.fusionGrowth?.recipeName||unit.fusionGrowth?.gachaCatalogName||unit.strongFusionResultName
    ||unit.summon?.catalogName||unit.summonGrowth?.catalogName||encounterNames.get(unit.sourceDefinitionId);
}

function isBloodMaterial(unit,base,held){
  if(isV39Undead(unit)||resolveV39UnitBaseBodyType(unit)!=='生体'||base?.素養?.includes('植物'))return false;
  if(['粘体','機械','傀儡'].includes(base?.種類))return false;
  return ['動物','蟲','人族','亜人'].includes(base?.種類)
    ||held.some(name=>name==='デヴィル'||name==='エンジェル');
}

export function isV39CorpseRecipe(recipe){
  return recipe?.合成結果==='ガスト'&&recipe.requirements?.length===1
    &&recipe.requirements[0]?.condition?.kind==='corpse'&&recipe.requirements[0].count===4;
}
function corpseMaterial(unit){
  return !!unit&&!unit.soulStored&&!unit.soulCollected&&!unit.summon
    &&['死亡','死体'].includes(unit.state)&&Number(unit.hp??unit.currentHp??0)<=0;
}

// Return the class keys that actually satisfied this slot. Identity and state
// checks do not create a fictitious class for the growth calculation.
function matchRecipeMaterial(unit,requirement,branch){
  if(!unit||!requirement)return null;
  const {name,category,minLevel,minTier,minClassLevel,elementalFamily,condition}=requirement;
  if(minLevel&&!(Number(unit.level)>=minLevel))return null;
  const levels=collectV39FusionClassLevels(unit)??{};
  const held=Object.keys(levels).filter(key=>levels[key]>0);
  const base=materialClassRows.get(resolveV39RaceDefinition(unit.race)?.className||unit.race);
  const identity=resultIdentity(unit);
  function match(node){
    if(node.kind==='all'){
      const hits=node.terms.map(match);
      return hits.every(Boolean)?hits.flat():null;
    }
    if(node.kind==='any'){
      for(const term of node.terms){
        const hit=match(term);
        if(hit)return hit;
      }
      return null;
    }
    const key=node.name;
    if(node.kind==='corpse')return corpseMaterial(unit)?[]:null;
    if(node.kind==='result'||(node.kind==='class'&&!materialClassRows.has(key)&&resultNames.has(key))){
      return identity===key&&(!unit.name||unit.name===key)?[]:null;
    }
    if(node.kind==='category'&&key==='生物')return isBloodMaterial(unit,base,held)?[]:null;
    for(const candidate of held){
      const row=materialClassRows.get(candidate);
      if(!row||minClassLevel&&levels[candidate]<minClassLevel||minTier&&!(Number(row.Tier??row.Tire)>=minTier))continue;
      if(node.kind==='trait'&&row.素養?.includes(key))return [candidate];
      if(node.kind==='profession'&&String(row.種類??'').split('/').some(kind=>kind.trim()===key))return [candidate];
      if(node.kind==='category'&&matchesV39FusionMaterialCategory(row,key,base))return [candidate];
      if(node.kind==='class'&&(elementalFamily?matchesV39ElementalMaterialFamily(candidate,key)
        :resolveV39FusionRequirementNames(key).includes(candidate)))return [candidate];
    }
    return null;
  }
  return match(branch??condition??{kind:category?'category':'class',name:category??name});
}

function distinctSlots(recipe,materials){
  let offset=0;
  for(const row of recipe.requirements??[]){
    if(!row)return false;
    if(row.distinct){
      const units=materials.slice(offset,offset+row.count).filter(Boolean);
      const options=units.map(unit=>row.condition.terms.flatMap((term,id)=>
        matchRecipeMaterial(unit,row,term)?[{id}]:[]));
      if(!findV39PartialFusionMaterialAssignment(options).every(Boolean))return false;
    }
    offset+=row.count;
  }
  return true;
}
export function checkV39DistinctFusionMaterials(recipe,materials){
  return !recipe?.requirements?.some(row=>row?.distinct)||distinctSlots(recipe,materials);
}

// Only distinct slots need a constrained assignment. Keep ordinary recipes on
// the existing bipartite matcher and try other branches if its first choice repeats.
export function assignV39RecipeMaterials(recipe,candidates,requirement={},partial=false){
  const assign=pool=>partial?findV39PartialFusionMaterialAssignment(pool):findV39FusionMaterialAssignment(pool,requirement);
  const first=assign(candidates);
  if(!first||checkV39DistinctFusionMaterials(recipe,first))return first;
  const pool=candidates.slice(),selected=[];
  let best=partial?Array(pool.length).fill(null):null;
  function visit(index){
    if(index===pool.length){
      const result=assign(pool);
      if(result&&(!best||result.filter(Boolean).length>best.filter(Boolean).length))best=result;
      return best?.every(Boolean);
    }
    if(!fusionSlotRequirement(recipe,index)?.distinct)return visit(index+1);
    for(const unit of candidates[index]){
      if(selected.some(other=>other?.id===unit.id))continue;
      selected[index]=unit;
      pool[index]=[unit];
      if(checkV39DistinctFusionMaterials(recipe,selected)&&visit(index+1))return true;
      selected[index]=null;
    }
    pool[index]=[];
    return partial&&visit(index+1);
  }
  visit(0);
  return best;
}

export function matchesV39FusionRecipeSlot(recipe,unit,index,name){
  if(recipe?.sharedClasses?.length){
    if(index===1)return Boolean(unit);
    const race=resolveV39RaceDefinition(unit?.race)?.className||unit?.race;
    return resolveV39FusionRequirementNames(name).includes(race);
  }
  if(!unit)return false;
  const requirement=fusionSlotRequirement(recipe,index);
  if(requirement?.condition?.kind==='corpse'&&!isV39CorpseRecipe(recipe))return false;
  if(recipe.requirements?.some(row=>row?.minTier&&row.condition?.name==='金属')){
    const levels=collectV39FusionClassLevels(unit)??{};
    const blocked=[recipe.合成結果,...(recipe.合成結果==='アダマンタイトワーム'?['アンダーワールドワーム']:[])];
    if(blocked.some(key=>levels[key]>0||resultIdentity(unit)===key||unit?.race===key))return false;
  }
  if(requirement?.species)return (!requirement.minLevel||Number(unit?.level)>=requirement.minLevel)
    &&resolveV39FusionRequirementNames(requirement.name).includes(unit?.race);
  if(requirement?.aptitude){
    const levels=collectV39FusionClassLevels(unit)??{};
    return collectV39FusionAptitudes(Object.keys(levels).filter(key=>levels[key]>0),unit?.fusionGrowth?.recipeName)
      .has(requirement.aptitude);
  }
  return Boolean(matchRecipeMaterial(unit,requirement??{name}));
}

function sharedClassRequirements(requirements){
  const [main,...classes]=requirements;
  if(requirements.some(row=>row?.condition||row?.minClassLevel||row?.minTier))return [];
  if(main?.count!==1||main.minLevel||isV39FusionVariantClass(main.name)||classes.length<2
    ||classes.some(row=>row?.count!==1||row.minLevel||!isV39FusionVariantClass(row.name)))return [];
  const names=classes.map(row=>row.name);
  return new Set(names).size===names.length?names:[];
}

function fusionDefinitionErrors(recipe,classes){
  const errors=[];
  if(recipe.requirements.some(r=>!r)||!recipe.requirements.length)errors.push('素材書式が不正');
  const slots=recipeSlots(recipe);
  if(slots.length>12||slots.length<2)errors.push('対応する素材数は2〜12体です');
  for(const {name,aptitude,category,condition} of recipe.requirements.filter(Boolean)){
    if(!condition&&!aptitude&&!category&&!resultNames.has(name)&&!resolveV39FusionRequirementNames(name).some(candidate=>classes.has(candidate)))errors.push(`素材クラス未登録: ${name}`);
  }
  return errors;
}

function recipeSlots(recipe){
  if(recipe.sharedClasses?.length)return [recipe.requirements[0].name,'派生クラス'];
  return recipe.requirements.filter(Boolean).flatMap(row=>Array(Math.min(13,row.count)).fill(describeV39FusionMaterial(row)));
}

export function matchesV39FusionRecipeEnemyMaterial(recipe,enemy){
  if(recipe.requirements.some(row=>!row))return false;
  if(recipe.sharedClasses?.length)return matchesV39FusionRecipeSlot(recipe,enemy,0,recipe.requirements[0].name)
    ||matchV39SharedFusionClasses(recipe,[enemy]).some(Boolean);
  return recipeSlots(recipe).some((name,index)=>matchesV39FusionRecipeSlot(recipe,enemy,index,name));
}

export function matchesV39EncounterFusionMaterials(recipe,roster,enemies){
  if(recipe.requirements.some(row=>!row))return false;
  const slots=recipeSlots(recipe);
  if(slots.length<2||slots.length>roster.length+enemies.length)return false;
  const matches=units=>slots.map((name,index)=>units.filter(unit=>matchesV39FusionRecipeSlot(recipe,unit,index,name)));
  const owned=matches(roster),opponents=matches(enemies);
  if(recipe.sharedClasses?.length){
    const matchesPair=(mains,subs)=>mains.some(main=>subs.some(sub=>main.id!==sub.id
      &&matchV39SharedFusionClasses(recipe,[main,sub]).every(Boolean)));
    return matchesPair(owned[0],opponents[1])||matchesPair(opponents[0],owned[1]);
  }
  const combined=slots.map((_,index)=>[...owned[index],...opponents[index]]);
  if(combined.some(candidates=>!candidates.length))return false;
  // Reserve a slot for each side, then let the standard matcher fill distinct material IDs.
  return owned.some((candidates,allySlot)=>candidates.length&&opponents.some((opponentCandidates,enemySlot)=>
    enemySlot!==allySlot&&opponentCandidates.length&&assignV39RecipeMaterials(recipe,combined.map((all,index)=>
      index===allySlot?candidates:index===enemySlot?opponentCandidates:all))));
}

const split=value=>String(value||'').split(/[,、\n]/).map(s=>s.trim()).filter(Boolean);
const alive=u=>Number(u?.hp??u?.currentHp)>0&&!['死亡','死体'].includes(u?.state);
const world=u=>u?.worldId||'surface';
const hasCargo=value=>value&&typeof value==='object'&&Object.values(value).some(v=>typeof v==='number'?v>0:Array.isArray(v)?v.length>0:typeof v==='object'?hasCargo(v):Boolean(v));
export function getV39FusionMaterials(faction){return [...(faction?.units||[]),...(faction?.soulStorage||[]),...(faction?.facilityStorage||[]).map(entry=>({...entry.unit,facilityStored:{tileKey:entry.tileKey,name:entry.facilityName,worldId:entry.worldId}}))];}
export function getV39FusionSkills(unit){
  const rows=resolveActionSkillRows(unit).filter(row=>split(row.効果).includes('合体'));
  if(unit?.fusionTestFixture&&isV39TestSkillModeEnabled())rows.push({名前:'テスト合体',行動:'A',効果:'合体',AP消費:20});
  return rows;
}
// Only share derived data during one synchronous picker render.
const pickerData=new WeakMap();
export function withV39FusionPickerData(state,render){
  if(pickerData.has(state))return render();
  pickerData.set(state,{recipes:getV39FusionRecipes(state),conditions:new Map()});
  try{return render();}
  finally{pickerData.delete(state);}
}

export function getV39FusionRecipes(state){
  const picker=pickerData.get(state);
  if(picker)return picker.recipes;
  const testing=isV39TestSkillModeEnabled()&&state.players?.some(p=>p.factionState?.units?.some(u=>u.fusionTestFixture));
  const sheetRows=recipeRows;
  const rows=sheetRows.filter(row=>row.状態==='確定'||Object.hasOwn(defaults.sheetMaterialRules,row.合成結果)
    ||testing&&['候補','未定'].includes(row.状態));
  const exploration=state.gachaPreparation===true&&(state.gachaExploration===true||state.gachaTestMode===true)&&!testing;
  const existingCount=rows.length;
  if(exploration)rows.push(...sheetRows.filter(row=>row.状態==='候補'&&row.合成結果&&row.素材&&!rows.includes(row)));
  if(testing)rows.push(defaults.testRecipe);
  const available=rows.map((row,index)=>{
    const materialRule=defaults.sheetMaterialRules[row.合成結果];
    const requirements=(parsedMaterials.get(row)??parseV39FusionMaterials(row.素材)).map((requirement,index)=>{
      if(!requirement)return null;
      if(index===0&&defaults.requireEvolutionParentLevel.includes(row.合成結果)){
        const parent=parseV39ClassCondition(materialClassRows.get(row.合成結果)?.条件クラス);
        if(!parent||parent.token!==requirement.name)return null;
        return {...requirement,minClassLevel:Math.max(requirement.minClassLevel??1,parent.required)};
      }
      if(!materialRule)return requirement;
      if(index===0)return {...requirement,species:true};
      return materialRule.elementalFamilies&&isV39ElementalMaterialFamily(requirement.name)
        ?{...requirement,elementalFamily:true}:requirement;
    });
    return {...row,...(materialRule?{状態:'確定',speciesEvolution:true}:{}),
      id:`fusion-${index}`,requirements,sharedClasses:sharedClassRequirements(requirements),
      bonuses:[],acquiredSkills:getV39MonsterSkills(row.合成結果)};
  });
  const specialRecipes=(defaults.specialRecipes??[]).map(row=>({...row,acquiredSkills:getV39MonsterSkills(row.合成結果)}));
  const classRows=exploration?getGameDataRows('クラス'):[];
  const classes=new Set(classRows.map(row=>row.名前));
  const directRecipes=available.filter((row,index)=>{
    if(specialRecipes.some(recipe=>recipe.合成結果===row.合成結果))return false;
    if(!exploration||index<existingCount)return true;
    return !fusionDefinitionErrors(row,classes).length&&!getV39RecipeFusionLevelRequirement(row,classRows).issue;
  });
  if(state.gachaPreparation!==true)return [...directRecipes,...specialRecipes];
  const dedicated=getV39GachaDedicatedRecipes(sheetRows).filter(row=>!migratedResults.has(row.合成結果)).map(row=>({...row,
    bonuses:[],acquiredSkills:getV39MonsterSkills(row.合成結果)
  }));
  return [...directRecipes.filter(row=>(migratedResults.has(row.合成結果)||!hasV39GachaFusionReplacement(row.合成結果))
    &&!dedicated.some(recipe=>recipe.合成結果===row.合成結果)),...dedicated.filter(row=>!specialRecipes.some(recipe=>recipe.合成結果===row.合成結果)),...specialRecipes];
}

export function getV39RecipeFusionLevelRequirement(recipe,classRows=getGameDataRows('クラス')){
  const base=recipeBase(recipe.合成結果);
  const names=base.ok?base.classNames:recipe.composition?Object.keys(recipe.composition.levels):[...recipe.bonuses];
  if(!base.ok&&!recipe.composition&&classRows.some(row=>row.名前===recipe.合成結果))names.push(recipe.合成結果);
  const requirement=getV39FusionLevelRequirement(classRows,names,recipe.Lv,recipe.Tier);
  // The main slot controls material checks and equipment, not the result species.
  const mainSlot=recipe.composition
    ?recipe.requirements.flatMap(row=>Array(Math.min(13,row.count)).fill(row.role)).indexOf('main')
    :0;
  return {...requirement,mainSlot};
}

export function getV39FusionMainClassRequirement(recipe){
  if(recipe?.mainClassRequirement)return recipe.mainClassRequirement;
  const {className,levelsByResult}=defaults.mainClassRequirements;
  const level=levelsByResult[recipe?.合成結果];
  return Number.isInteger(level)?{className,level}:null;
}

export function getV39FusionMainClassFailure(requirement,main){
  if(!requirement)return '';
  const {className,level}=requirement;
  const current=collectV39FusionClassLevels(main)?.[className]??0;
  if(current>=level)return '';
  const message=`メイン素材に${className} Lv${level}以上が必要です`;
  return main?`${message}（現在Lv${current}）`:message;
}

const bypassGachaFusionMinimum=(state,mode)=>mode==='prebattle'&&state.gachaPreparation===true&&state.gachaTestMode===true;

export function getV39PickerRecipeRequirement(state,mode,recipe){
  const requirement=pickerData.get(state)?.conditions.get(recipe)?.requirement??getV39RecipeFusionLevelRequirement(recipe);
  return bypassGachaFusionMinimum(state,mode)?{...requirement,minimum:0}:requirement;
}

export function getV39PickerOutcomeRequirement(state,mode,main,outcome){
  const isNewClass=outcome.replaceBaseClass||!collectV39FusionClassLevels(main)?.[outcome.className];
  const requirement=outcome.levelRequirement??getV39FusionLevelRequirement(getGameDataRows('クラス'),[outcome.className]);
  if(outcome.id==='base'||!isNewClass&&!outcome.levelRequirement)return {tier:requirement.tier,minimum:0,issue:''};
  return bypassGachaFusionMinimum(state,mode)?{...requirement,minimum:0}:requirement;
}

function getOutcomeFusionLevelFailure(state,mode,materials,outcome){
  return getV39FusionLevelFailure(getV39PickerOutcomeRequirement(state,mode,materials[0],outcome),materials);
}
export function resolveV39FusionMaterialRadius(actor){
  return actor?.fusionTestFixture&&isV39TestSkillModeEnabled()?testFixture.materialRadius:defaults.materialRadius;
}
export function isV39FusionTerritoryScope(state,playerId,actor,settings=defaults){
  return settings.territoryWideMaterials===true&&world(actor)==='surface'
    &&Number.isInteger(actor?.x)&&Number.isInteger(actor?.y)
    &&state.territoryOwnerByTile?.[`${actor.x},${actor.y}`]===playerId;
}
export function inspectV39FusionAccess(state,playerId,actorId,mode='skill',skillName=''){
  const player=state.players?.find(p=>p.id===playerId),faction=player?.factionState,actor=faction?.units?.find(u=>u.id===actorId),reasons=[];
  if(mode==='prebattle'&&state.gachaPreparation===true&&playerId===state.activePlayerId&&faction)return {actor,player,faction,cost:0,reasons};
  const runtime=faction?.combatRuntime||{},turn=state.timeline?.turnNumber;
  const skill=getV39FusionSkills(actor).find(row=>!skillName||row.名前===skillName);
  const cost=mode==='skill'?Math.max(0,Number(skill?.AP消費)||0):0;
  if(playerId!==state.activePlayerId||state.timeline?.phase!=='player'||!alive(actor)||world(actor)!==(state.activeWorldId||'surface'))reasons.push('操作中の生存ユニットが必要');
  if(actor?.waitTurnNumber===turn||runtime.pendingActionsByUnitId?.[actorId])reasons.push('待機・行動予約中です');
  if(mode==='skill'){
    if(!skill)reasons.push('効果:合体のスキルが必要');
    if(Number(skill?.HP消費)>0)reasons.push('HP消費付き合体は未対応');
    if(Number(runtime.cooldownsByUnitId?.[actorId]?.[skill?.名前])>turn)reasons.push('使用済みまたはCT中');
    if(Number(actor?.ap??actor?.currentAp)<cost)reasons.push('AP不足');
  }else if(mode==='facility'){
    const available=actor&&world(actor)==='surface'&&[actor,...getHexOffsetNeighbors(actor.x,actor.y)].some(({x,y})=>{
      const key=`${x},${y}`,names=state.facilitiesByTile?.[key];
      return state.territoryOwnerByTile?.[key]===playerId&&Array.isArray(names)&&names.some(name=>defaults.facilityNames.includes(name));
    });
    if(!available)reasons.push('自領の魔術工房・魔獣研究所・魂の保管庫の隣接マスに移動してください');
  }else reasons.push('合体の実行方法が不正');
  return {actor,player,faction,skill,cost,reasons};
}
export function inspectV39FusionMaterial(state,playerId,actor,unit,settings=defaults,mode,{retainedMain=false,corpse=false}={}){
  const faction=state.players?.find(p=>p.id===playerId)?.factionState,reasons=[];
  const prebattle=mode==='prebattle'&&state.gachaPreparation===true;
  if(unit?.facilityStored){
    const entry=faction?.facilityStorage?.find(e=>e.unit?.id===unit.id);
    const facility=getV39StorageFacilities(state,playerId).find(f=>f.tileKey===entry?.tileKey&&f.name===entry?.facilityName&&f.worldId===entry?.worldId);
    if(!entry||!facility||!actor||world(actor)!==facility.worldId||getHexDistance(actor,facility)>1)return ['格納施設上か隣接マスで合成してください'];
    const projected={...entry.unit,x:facility.x,y:facility.y,worldId:facility.worldId};
    return inspectV39FusionMaterial({...state,players:state.players.map(p=>p.id===playerId?{...p,factionState:{...faction,units:[...faction.units,projected]}}:p)},playerId,actor,projected,settings);
  }
  if(unit?.soulStored){
    if(!faction?.soulStorage?.some(s=>s.id===unit.id))return ['自軍の保管された魂が必要'];
    if(!canUseV39StoredSouls(state,playerId,actor))reasons.push('魂の保管庫かその隣接マスで合成してください');
    if(!collectV39FusionClassLevels(unit))reasons.push('魂の種族・クラス情報が不正');
    return reasons;
  }
  const defeatedMaterial=prebattle&&state.gachaExploration===true&&unit?.state==='死亡'&&Number(unit.hp??unit.currentHp)===0;
  if(!unit||!faction?.units?.some(u=>u.id===unit.id)||(!alive(unit)&&!defeatedMaterial&&!(corpse&&corpseMaterial(unit))))return ['自軍の素材ユニットが必要'];
  if(unit.soulCollected||unit.summon)reasons.push('回収済み・召喚中の素材は使用できません');
  if(!retainedMain&&(unit.id===actor?.id||unit.isSovereign||unit.isNamed||(!prebattle&&unit.isMob)||unit.combatProfile?.memberCount>1))reasons.push('素材は実行者以外の無名・単体ユニットのみ');
  const radius=resolveV39FusionMaterialRadius(actor);
  const territoryScope=isV39FusionTerritoryScope(state,playerId,actor,settings);
  if(!prebattle&&(world(unit)!==world(actor)||!Number.isInteger(unit.x)||!Number.isInteger(unit.y)
    ||(territoryScope?state.territoryOwnerByTile?.[`${unit.x},${unit.y}`]!==playerId:getHexDistance(actor,unit)>radius)))
    reasons.push(territoryScope?'同じワールドの自領内にいる素材が必要':`同じワールドの周囲${radius}マス以内が必要`);
  const squads=faction.squads||[];
  if(!retainedMain&&((!prebattle&&unit.equipment?.length)||hasCargo(unit.equipmentInventory)||hasCargo(unit.cargo)||hasCargo(unit.expeditionCargoByType)||hasCargo(unit.toolStockByType)||squads.some(s=>s.unitIds?.includes(unit.id)&&(hasCargo(s.cargo)||hasCargo(s.cargoByUnitId?.[unit.id])))))reasons.push('装備・荷物を先に預けてください');
  if(unit.caveDuty||unit.autoTransport||unit.tradeAssignment||unit.transportAssignment||unit.instructorAssignment||faction.combatRuntime?.pendingActionsByUnitId?.[unit.id])reasons.push('自動任務・行動予約を解除してください');
  if(['recruitInstructorByTile','recruitInstructorTransfers'].some(field=>Object.values(faction[field]||{}).some(row=>row.unitId===unit.id)))reasons.push('教官の指定を解除してください');
  if((faction.combatRuntime?.activeEffectsByUnitId?.[unit.id]||[]).length)reasons.push('効果時間中の素材は使用できません');
  if(faction.units.some(u=>u.summon?.casterId===unit.id))reasons.push('召喚中のユニットは素材にできません');
  if(!collectV39FusionClassLevels(unit))reasons.push('種族・クラス情報が不正');
  return reasons;
}
export function inspectV39MonsterFusion(state,{playerId,actorId,recipeId,materialIds=[],mode='skill',skillName='',outcomeId='',appearanceClass=''}={}){
  if([V39_GACHA_EXP_FUSION_ID,V39_GACHA_MUTATION_FUSION_ID].includes(recipeId)&&mode==='prebattle'&&state.gachaPreparation===true){
    return inspectGachaExpFusion(state,playerId,materialIds,outcomeId,appearanceClass,recipeId===V39_GACHA_EXP_FUSION_ID);
  }
  if(recipeId===V39_EVOLUTION_FUSION_ID){
    return inspectEvolutionFusion(state,{playerId,actorId,mode,skillName,materialIds,outcomeId});
  }
  const access=inspectV39FusionAccess(state,playerId,actorId,mode,skillName),reasons=[...access.reasons];
  const classRows=getGameDataRows('クラス'),classes=new Set(classRows.map(r=>r.名前));
  const recipe=getV39FusionRecipes(state).find(row=>row.id===recipeId);
  if(!recipe){
    return {...access,available:false,reasons:[...reasons,'レシピがありません']};
  }
  reasons.push(...fusionDefinitionErrors(recipe,classes));
  const slots=recipeSlots(recipe);
  const acquiredClasses=recipe.bonuses.filter(name=>classes.has(name));
  const skippedClasses=recipe.bonuses.filter(name=>!classes.has(name));
  const warnings=skippedClasses.length?[`未登録のため付与しません: ${skippedClasses.join('、')}`]:[];
  const allMaterials=getV39FusionMaterials(access.faction);
  const materials=Array.from(materialIds,id=>allMaterials.find(u=>u.id===id));
  const levelRequirement=getV39PickerRecipeRequirement(state,mode,recipe);
  const mainSlot=Math.max(0,levelRequirement.mainSlot);
  if(!isV39CorpseRecipe(recipe)&&state.gachaExploration&&materials[mainSlot]&&!alive(materials[mainSlot]))reasons.push('戦闘不能の個体はサブ素材にのみ使用できます');
  const levelFailure=getV39FusionLevelFailure(levelRequirement,materials);
  if(levelFailure)reasons.push(levelFailure);
  const mainClassRequirement=getV39FusionMainClassRequirement(recipe);
  const mainClassFailure=getV39FusionMainClassFailure(mainClassRequirement,materials[mainSlot]);
  if(mainClassFailure)reasons.push(mainClassFailure);
  const acquiredSkillNames=[...new Set([
    ...recipe.acquiredSkills,
    ...materials.flatMap(unit=>unit?getV39UnitMonsterSkills(unit):[]),
    ...materials.flatMap(unit=>Array.isArray(unit?.fusionGrowth?.acquiredSkillNames)?unit.fusionGrowth.acquiredSkillNames:[])
  ].filter(name=>typeof name==='string'&&!isV39InvalidDataToken(name)).map(name=>name.trim()))];
  const knownSkills=new Set(getGameDataRows('スキル一覧').map(row=>row.名前));
  const unresolvedSkills=acquiredSkillNames.filter(name=>!knownSkills.has(name));
  if(unresolvedSkills.length)warnings.push(`未登録スキル（名前のみ保持・効果なし）: ${unresolvedSkills.join('、')}`);
  if(materialIds.length!==slots.length||materials.some(u=>!u))reasons.push('素材をすべて選択してください');
  if(new Set(materialIds).size!==materialIds.length)reasons.push('同じ素材を重複使用できません');
  materials.forEach((unit,index)=>{
    reasons.push(...inspectV39FusionMaterial(state,playerId,access.actor,unit,defaults,mode,{corpse:isV39CorpseRecipe(recipe)}));
    if(unit&&!matchesV39FusionRecipeSlot(recipe,unit,index,slots[index]))reasons.push(`素材${index+1}に${slots[index]}が必要`);
  });
  if(!checkV39DistinctFusionMaterials(recipe,materials))reasons.push('異種指定の素材は異なる種類を選択してください');
  const sharedMatches=matchV39SharedFusionClasses(recipe,materials);
  const missingClasses=recipe.sharedClasses?.filter((_,index)=>!sharedMatches[index])??[];
  if(missingClasses.length)reasons.push('2体で必要な派生クラス: '+missingClasses.join('、'));
  let origin=materials.find(unit=>unit&&!unit.soulStored&&!unit.facilityStored);
  if(materials.length&&materials.every(unit=>unit?.soulStored||unit?.facilityStored)&&access.actor){
    const map=typeof window!=='undefined'?window.__v39FieldRuntime?.mapData:null;
    const occupied=new Set([...state.players.flatMap(p=>p.factionState.units),...(state.enemies||[]),
      ...(state.neutralVillages||[]).flatMap(v=>v.defenseUnits||[])].filter(u=>alive(u)&&world(u)===world(access.actor)).map(u=>`${u.x},${u.y}`));
    origin=getHexOffsetNeighbors(access.actor.x,access.actor.y).find(tile=>
      !occupied.has(`${tile.x},${tile.y}`)&&map?.grid?.[tile.y]?.[tile.x]
      &&canUnitEnterV39Tile(map,tile.x,tile.y,materials[0]));
    if(!origin)reasons.push('合体結果を配置できる隣接マスがありません');
  }
  if(origin&&[...state.players.flatMap(p=>p.factionState.units),...(state.enemies||[])].some(u=>!materialIds.includes(u.id)&&alive(u)&&world(u)===world(origin)&&u.x===origin.x&&u.y===origin.y))reasons.push('合体後の配置マスが他のユニットと重なっています');
  const gacha=mode==='prebattle'&&state.gachaPreparation===true;
  let growth=null,preview=null;
  if(!reasons.length){
    const requiredClasses=recipe.sharedClasses?.length
      ? [matchV39FusionMaterialRequirement(materials[0],slots[0]),...sharedMatches]
      : materials.flatMap((unit,index)=>matchRecipeMaterial(unit,fusionSlotRequirement(recipe,index))??[]);
    const speciesEvolution=!recipe.composition&&(recipe.speciesEvolution||speciesEvolutionResults.has(recipe.合成結果))&&classes.has(recipe.合成結果);
    // A species evolution transforms its main unit. New recipe units use the
    // encounter identity, independently of the ingredients and encounter Lv.
    const base=!speciesEvolution&&recipe.状態!=='テスト専用'
      ?recipeBase(recipe.合成結果):null;
    if(base&&!base.ok&&!['missing-result','missing-result-composition'].includes(base.reason)){
      return {...access,recipe,slots,materials,levelRequirement,mainClassRequirement,warnings,
        available:false,reasons:['出現敵のクラス構成を確認してください：'+recipe.合成結果
          +(base.reason==='unknown-or-ambiguous-class'?'（未登録または重複：'+base.detail.join('、')+'）':'')]};
    }
    const extraClasses=base?.ok?acquiredClasses.filter(name=>!base.classNames.includes(name)):acquiredClasses;
    const composition=base?.ok?{...base,classNames:[...new Set([...base.classNames,...extraClasses])]}:null;
    const catalog=composition?null:recipe.composition;
    const retainMainClassLevels=!composition&&recipe.retainMainClassLevels;
    growth=calculateV39MonsterFusionGrowth({materials,requiredClasses,acquiredClasses:extraClasses,
      ...(composition?{recipeAllocation:{composition,auto:true}}:{}),
      retainMainClassLevels,
      evolutionSpecies:speciesEvolution?recipe.合成結果:null,
      ...(gacha?{gachaLevelGain:V39_GACHA_FUSION_LEVEL_GAIN,levelCap:catalog||speciesEvolution||retainMainClassLevels
        ?resolveV39UnitLevelCap(catalog||materials[0]):V39_UNIT_LEVEL_CAP}:{}),
      catalogLevels:catalog?.levels});
    if(!growth.ok)reasons.push(growth.reason);
    else {
      for(const name of Object.keys(growth.levelsByClass))if(!classes.has(name))reasons.push(`継承クラス未登録: ${name}`);
      const race=speciesEvolution?recipe.合成結果:growth.race||catalog?.race||materials[0].race;
      const className=speciesEvolution?race:growth.className||catalog?.className||acquiredClasses[0]||materials[0].className;
      const raceClass=resolveV39RaceDefinition(race)?.className||race;
      const levels=growth.levelsByClass;
      if(mode==='prebattle'&&state.gachaPreparation===true){
        const jobs=getV39GachaDisallowedJobs(race,growth.recipeAllocation?Object.fromEntries(Object.entries(levels).filter(([name])=>!base.classNames.includes(name))):levels);
        if(jobs.length)return {...access,recipe,slots,materials,growth,preview:null,warnings,
          reasons:[`合成後の種族の職業適正外: ${jobs.join('、')}`],available:false};
      }
      const main=materials[Math.max(0,levelRequirement?.mainSlot??0)]??materials[0];
      const loadout=gacha?resolveV39GachaFusionLoadout({name:recipe.合成結果,race,className},main,materials,recipe.catalog):
        {equipment:recipe.catalog?getV39SummonEquipmentGroups(
        {catalog:recipe.catalog,spec:{target:recipe.合成結果}}, {className}
      ).map(({items})=>items[0]):[]};
      preview=applyV39DerivedCharacterData({id:'fusion-preview',name:recipe.合成結果,race,className,level:growth.level,
        isNamed:false,isMob:false,unitType:'通常ユニット',state:'生存',...loadout,squadId:'solo',worldId:world(access.actor),
        x:origin.x,y:origin.y,position:[origin.x,origin.y],
        fusionAppearanceClass:Object.keys(levels).find(name=>['デヴィル','エンジェル'].includes(name))||'',
        fusionGrowth:{levelsByClass:{...levels},
          ...(growth.recipeAllocation?{recipeAllocationVersion:1,inheritedClassNames:[...growth.inheritedClassNames]}:{}),
          ...(speciesEvolution?{priorSpecies:growth.priorSpecies}:retainMainClassLevels?{priorSpecies:materials[0].fusionGrowth?.priorSpecies}:{}),
          baseLevel:Math.floor(growth.baseValue),baseExp:growth.baseProgress.exp,baseNeed:growth.baseProgress.need,
          classExp:speciesEvolution?{}:Object.fromEntries(Object.entries(growth.acquiredProgress).map(([name,p])=>[name,p.exp])),
          recipeName:recipe.合成結果,sourceIds:[...materialIds],skippedClasses:[...skippedClasses],acquiredSkillNames:speciesEvolution?[]:growth.recipeAllocation?[...new Set(recipe.acquiredSkills.filter(name=>typeof name==='string'&&!isV39InvalidDataToken(name)).map(name=>name.trim()))]:acquiredSkillNames,
          ...(recipe.catalog?{gachaCatalogName:recipe.catalog.名称}:{})},
        prerequisiteClassLevels:Object.fromEntries(Object.entries(levels).filter(([name])=>name!==race&&name!==raceClass&&name!==className))});
      const exp=growth.baseProgress.exp,totalExp=resolveV39UnitTotalExpForLevel(growth.level,resolveV39UnitRaceCategory(preview))+exp;
      preview={...preview,exp,totalExp,status:{...preview.status,exp,totalExp},hp:preview.maxHp,currentHp:preview.maxHp,ap:0,currentAp:0,maxAp:100};
      if(!preview.derivedCharacter?.ok)reasons.push('結果の能力を生成できません');
    }
  }
  return {...access,recipe,slots,materials,growth,preview,warnings,levelRequirement,mainClassRequirement,
    reasons:[...new Set(reasons)],available:!reasons.length};
}

export function getV39EvolutionFusionOutcomes(state,main,sub,{sizeFormsOnly=false}={}){
  const level=Math.max(main.level,sub.level)+Math.min(main.level,sub.level)*.2;
  const targetLevel=Math.min(resolveV39FusionTotalLevelCap(main),Math.floor(level));
  const sizeForms=getV39SizeFormFusionOutcomes(main,sub).map(outcome=>({...outcome,key:outcome.id,targetLevel:Math.floor(level)}));
  if(sizeFormsOnly||targetLevel<=main.level)return sizeForms;
  const picker=pickerData.get(state);
  let pairs=picker?.pairs;
  if(!pairs){
    const classes=new Set(getGameDataRows('クラス').map(row=>row.名前));
    pairs=[];
    for(const recipe of getV39FusionRecipes(state)){
      if(!speciesEvolutionResults.has(recipe.合成結果)||!classes.has(recipe.合成結果)||recipe.requirements.some(row=>!row))continue;
      const slots=recipe.requirements.flatMap(row=>row&&row.count<=2?Array(row.count).fill(row.name):[null]);
      if(slots.length===2)pairs.push({recipe,slots});
    }
    if(picker)picker.pairs=pairs;
  }
  const species=pairs.filter(({recipe,slots})=>matchesV39FusionRecipeSlot(recipe,main,0,slots[0])&&matchesV39FusionRecipeSlot(recipe,sub,1,slots[1]))
    .map(({recipe})=>({id:v39FusionResultKey(recipe.合成結果),label:recipe.合成結果,className:recipe.合成結果,
    replaceBaseClass:true,levelRequirement:getV39RecipeFusionLevelRequirement(recipe)}));
  const variants=getV39GachaFusionOutcomes(main,sub,{useMaterialAptitudes:true}).filter(outcome=>outcome.id!=='base')
    .map(outcome=>({...outcome,key:`variant:${main.race}:${outcome.className}`}));
  const slime=getV39SlimeEvolutionOutcomes(main,sub).map(outcome=>({...outcome,key:v39FusionResultKey(outcome.className)}));
  const regular=[...new Map([...variants,...species,...slime].map(outcome=>[outcome.id,{...outcome,key:outcome.key||outcome.id,targetLevel}])).values()];
  return [...regular,...sizeForms];
}

function inspectEvolutionFusion(state,{playerId,actorId,mode,skillName,materialIds,outcomeId}){
  const access=inspectV39FusionAccess(state,playerId,actorId,mode,skillName);
  const all=getV39FusionMaterials(access.faction);
  const materials=materialIds.map(id=>all.find(unit=>unit.id===id));
  const [main,sub]=materials;
  const reasons=[];
  if(materials.length!==2||!main||!sub)reasons.push('進化させる個体と素材を選んでください');
  if(main?.soulStored||main?.facilityStored)reasons.push('進化させる個体は地上に配置してください');
  if(main&&main.id===sub?.id)reasons.push('同じユニットは選べません');
  const mainReasons=inspectV39FusionMaterial(state,playerId,access.actor,main,defaults,mode);
  reasons.push(...inspectV39FusionMaterial(state,playerId,access.actor,main,defaults,mode,{retainedMain:true}));
  reasons.push(...inspectV39FusionMaterial(state,playerId,access.actor,sub,defaults,mode));
  const outcomes=reasons.length?[]:getV39EvolutionFusionOutcomes(state,main,sub,{sizeFormsOnly:mainReasons.length>0});
  const outcome=outcomes.find(row=>row.id===outcomeId)||(!outcomeId&&outcomes.length===1?outcomes[0]:null);
  if(!reasons.length&&!outcome)reasons.push(outcomes.length?'進化先を選んでください':'この組み合わせで進化できません');
  const levelFailure=outcome&&getOutcomeFusionLevelFailure(state,mode,materials,outcome);
  if(levelFailure)reasons.push(levelFailure);
  const appearance=outcome&&getV39GachaFusionAppearanceClasses(main,outcome).includes(outcome.className)?outcome.className:'';
  let preview=!reasons.length&&outcome&&applyV39GachaFusionOutcome(main,[sub],outcome,appearance,{targetLevel:outcome.targetLevel,requireArtwork:false});
  if(!reasons.length&&outcome&&!preview?.derivedCharacter?.ok)reasons.push('進化後の能力を計算できません');
  if(preview)preview={...preview,fusionGrowth:{...preview.fusionGrowth,discoveryKey:outcome.key}};
  return {...access,recipe:{id:V39_EVOLUTION_FUSION_ID,合成結果:outcome?.label},slots:['進化対象','素材'],materials,outcomes,outcome,preview,
    discoveryKey:outcome?.key,accessReasons:access.reasons,reasons:[...new Set([...access.reasons,...reasons])],
    available:!access.reasons.length&&!reasons.length};
}

export function getV39AvailableGachaFusionRecipes(state,playerId,roster,{includeLevelBlocked=false}={}){
  if(state.gachaPreparation!==true||state.activePlayerId!==playerId)return [];
  const access=inspectV39FusionAccess(state,playerId,undefined,'prebattle');
  const pool=roster??access.faction?.units??[];
  const regularUnits=pool.filter(unit=>
    !inspectV39FusionMaterial(state,playerId,access.actor,unit,defaults,'prebattle').length);
  const conditions=pickerData.get(state)?.conditions;
  return getV39FusionRecipes(state).flatMap(recipe=>{
    if(recipe.requirements.some(row=>!row))return [];
    const units=isV39CorpseRecipe(recipe)?pool.filter(unit=>corpseMaterial(unit)
      &&!inspectV39FusionMaterial(state,playerId,access.actor,unit,defaults,'prebattle',{corpse:true}).length):regularUnits;
    const cached=conditions?.get(recipe);
    const slots=cached?.slots??recipeSlots(recipe);
    if(slots.length<2||slots.length>units.length||slots.length>12)return [];
    const requirement=cached?.requirement??getV39RecipeFusionLevelRequirement(recipe);
    if(!includeLevelBlocked&&requirement.issue)return [];
    const mainClassRequirement=cached?.mainClassRequirement??getV39FusionMainClassRequirement(recipe);
    const matches=cached?.matches??(conditions&&slots.map(()=>new Map()));
    if(conditions&&!cached)conditions.set(recipe,{slots,requirement,mainClassRequirement,matches});
    const mainSlot=Math.max(0,requirement.mainSlot);
    const candidates=slots.map((name,index)=>units.filter(unit=>{
      const memo=matches?.[index];
      if(memo&&!memo.has(unit))memo.set(unit,matchesV39FusionRecipeSlot(recipe,unit,index,name));
      return (memo?memo.get(unit):matchesV39FusionRecipeSlot(recipe,unit,index,name))
        &&(includeLevelBlocked||index!==mainSlot||!getV39FusionMainClassFailure(mainClassRequirement,unit));
    }));
    const bypass=bypassGachaFusionMinimum(state,'prebattle');
    if(!assignV39RecipeMaterials(recipe,candidates,includeLevelBlocked||bypass?{}:requirement))return [];
    let levelFailure='';
    const materials=[];
    const used=new Set();
    function canFill(index){
      if(index===slots.length){
        if(matchV39SharedFusionClasses(recipe,materials).some(name=>!name))return false;
        const classFailure=getV39FusionMainClassFailure(mainClassRequirement,materials[mainSlot]);
        const failure=classFailure||(bypass?requirement.issue:getV39FusionLevelFailure(requirement,materials));
        if(failure){
          levelFailure=classFailure?getV39FusionMainClassFailure(mainClassRequirement):getV39FusionLevelFailure(requirement);
          return false;
        }
        return inspectV39MonsterFusion(state,{playerId,mode:'prebattle',recipeId:recipe.id,
          materialIds:materials.map(unit=>unit.id)}).available;
      }
      for(const unit of candidates[index]){
        if(used.has(unit.id))continue;
        used.add(unit.id);
        materials.push(unit);
        if(checkV39DistinctFusionMaterials(recipe,materials)&&canFill(index+1))return true;
        materials.pop();
        used.delete(unit.id);
      }
      return false;
    }
    if(canFill(0))return [recipe];
    return includeLevelBlocked&&levelFailure?[{...recipe,levelFailure}]:[];
  });
}

export function getV39GachaFusionRecipeList(state,playerId,knownRecipes=[]){
  const available=getV39AvailableGachaFusionRecipes(state,playerId,undefined,{includeLevelBlocked:true});
  if(!knownRecipes.length)return available;
  const listed=new Set(available.map(recipe=>recipe.id));
  const owned=new Set(knownRecipes);
  const roster=state.players.find(player=>player.id===playerId)?.factionState?.units??[];
  const materials=roster.filter(unit=>!inspectV39FusionMaterial(state,playerId,undefined,unit,defaults,'prebattle').length);
  const known=getV39FusionRecipes(state).filter(recipe=>owned.has(recipe.合成結果)&&!listed.has(recipe.id));
  return [...available,...known.map(recipe=>({...recipe,materialFailure:describeGachaMissingMaterials(recipe,isV39CorpseRecipe(recipe)?roster.filter(corpseMaterial):materials)}))];
}

function describeGachaMissingMaterials(recipe,units){
  if(recipe.requirements.some(row=>!row))return '素材条件を確認';
  const slots=recipeSlots(recipe);
  const candidates=slots.map((name,index)=>units.filter(unit=>matchesV39FusionRecipeSlot(recipe,unit,index,name)));
  if(recipe.sharedClasses?.length){
    const [mains,subs]=candidates;
    if(!mains.length)return `不足：メイン ${slots[0]} ×1`;
    let missing=null;
    for(const main of mains)for(const sub of subs){
      if(main.id===sub.id)continue;
      const shared=matchV39SharedFusionClasses(recipe,[main,sub]);
      const need=recipe.sharedClasses.filter((_,index)=>!shared[index]);
      if(!missing||need.length<missing.length)missing=need;
    }
    if(!missing)return '不足：サブ ×1';
    if(missing.length)return `不足：${missing.join('、')}`;
  }else{
    const assignment=assignV39RecipeMaterials(recipe,candidates,{},true);
    const missing=new Map();
    slots.forEach((name,index)=>{if(!assignment[index])missing.set(name,(missing.get(name)??0)+1);});
    if(missing.size)return '不足：'+[...missing].map(([name,count])=>`${name} ×${count}`).join('、');
  }
  return '素材は所持済み。合成条件を確認';
}

function matchesGachaClassReplacementMaterial(unit,requirement){
  if(requirement.type==='class')return Boolean(matchV39FusionMaterialRequirement(unit,requirement.name));
  const levels=collectV39FusionClassLevels(unit)||{};
  return getGameDataRows('クラス').some(row=>levels[row.名前]>0&&Number(row[requirement.name])>requirement.value);
}

function getGachaClassReplacementOutcome(main,recipe){
  const className=recipe.result.name;
  if(!main.raceOnly||!matchesGachaClassReplacementMaterial(main,recipe.materials[0])
    ||!getGameDataRows('クラス').some(row=>row.名前===className))return null;
  return {id:`class:${className}`,label:className,className,replaceBaseClass:true};
}

function getGachaAdaptiveSlimeMaterials(main,units){
  const [base,attributes]=gachaAdaptiveSlimeRecipe?.materials??[];
  if(!main.raceOnly||main.race!==base?.name)return [];
  return units.filter(unit=>unit.id!==main.id&&attributes?.species.includes(unit.race));
}

export function getV39AvailableGachaMutationTargets(state,playerId,mainId,{includeLevelBlocked=false}={}){
  if(state.gachaPreparation!==true||state.activePlayerId!==playerId)return [];
  const {faction}=inspectV39FusionAccess(state,playerId,undefined,'prebattle');
  const units=(faction?.units||[]).filter(unit=>
    !inspectV39FusionMaterial(state,playerId,undefined,unit,defaults,'prebattle').length);
  const targets=[];
  const mains=(faction?.units||[]).filter(unit=>
    !inspectV39FusionMaterial(state,playerId,undefined,unit,defaults,'prebattle',{retainedMain:true}).length);
  for(const main of mains){
    if(mainId&&main.id!==mainId)continue;
    const outcomes=new Map();
    const standardMain=units.includes(main);
    const subs=units.filter(sub=>main.id!==sub.id);
    for(const sub of standardMain?subs:[]){
      const materialIds=[main.id,sub.id];
      const check=inspectGachaExpFusion(state,playerId,materialIds,'','');
      for(const outcome of check.outcomes){
        if(outcome.id==='base')continue;
        const appearanceClass=getV39GachaFusionAppearanceClasses(main,outcome).includes(outcome.className)?outcome.className:'';
        const result=inspectGachaExpFusion(state,playerId,materialIds,outcome.id,appearanceClass);
        if(!result.available&&!(includeLevelBlocked&&result.levelFailure))continue;
        const existing=outcomes.get(outcome.id);
        if(existing&&!existing.levelFailure&&result.levelFailure)continue;
        if(!existing||existing.levelFailure&&result.available)outcomes.set(outcome.id,{
          ...outcome,appearanceClass,preview:result.preview,levelFailure:result.levelFailure,subIds:[]
        });
        outcomes.get(outcome.id).subIds.push(sub.id);
      }
    }
    for(const sub of subs){
      for(const outcome of getV39SizeFormFusionOutcomes(main,sub)){
        const existing=outcomes.get(outcome.id);
        if(existing){
          existing.subIds.push(sub.id);
          continue;
        }
        const result=inspectGachaExpFusion(state,playerId,[main.id,sub.id],outcome.id,'');
        if(result.available)outcomes.set(outcome.id,{...outcome,appearanceClass:'',preview:result.preview,subIds:[sub.id]});
      }
    }
    for(const recipe of standardMain?threeMaterialAnimalRecipes:[]){
      const options=recipe.materials.slice(1).map(({name})=>units.filter(unit=>
        unit.id!==main.id&&matchV39FusionMaterialRequirement(unit,name)).map(unit=>unit.id));
      const first=options[0].find(id=>options[1].some(other=>other!==id));
      if(!first)continue;
      const second=options[1].find(id=>id!==first);
      for(const outcome of getV39GachaThreeMaterialOutcomes(main,recipe)){
        const appearanceClass=getV39GachaFusionAppearanceClasses(main,outcome).includes(outcome.className)?outcome.className:'';
        const result=inspectGachaExpFusion(state,playerId,[main.id,first,second],outcome.id,appearanceClass);
        if(result.available||includeLevelBlocked&&result.levelFailure)outcomes.set(outcome.id,{...outcome,appearanceClass,preview:result.preview,
          levelFailure:result.levelFailure,subIdsBySlot:options});
      }
    }
    for(const recipe of standardMain?gachaClassReplacementRecipes:[]){
      const outcome=getGachaClassReplacementOutcome(main,recipe);
      if(!outcome)continue;
      const options=recipe.materials.slice(1).map(requirement=>units.filter(unit=>
        unit.id!==main.id&&matchesGachaClassReplacementMaterial(unit,requirement)).map(unit=>unit.id));
      const first=options[0].find(id=>!options[1]||options[1].some(other=>other!==id));
      if(!first)continue;
      const subIds=options[1]?[first,options[1].find(id=>id!==first)]:[first];
      const result=inspectGachaExpFusion(state,playerId,[main.id,...subIds],outcome.id,'');
      if(!result.available&&!(includeLevelBlocked&&result.levelFailure))continue;
      const previous=outcomes.get(outcome.id);
      if(options.length===1&&previous){
        previous.subIds=[...new Set([...previous.subIds,...options[0]])];
      }else{
        outcomes.set(outcome.id,{...outcome,appearanceClass:'',preview:result.preview,levelFailure:result.levelFailure,
          ...(options.length>1?{subIdsBySlot:options}:{subIds:options[0]})});
      }
    }
    const slimes=getGachaAdaptiveSlimeMaterials(main,units);
    const [firstSlime]=slimes;
    const otherSlime=firstSlime&&slimes.find(unit=>unit.race!==firstSlime.race);
    if(otherSlime){
      const id=gachaAdaptiveSlimeRecipe.id;
      const result=inspectGachaExpFusion(state,playerId,[main.id,firstSlime.id,otherSlime.id],id,'');
      if(result.available||includeLevelBlocked&&result.levelFailure){
        const ids=slimes.map(unit=>unit.id);
        outcomes.set(id,{...result.outcome,appearanceClass:'',preview:result.preview,levelFailure:result.levelFailure,
          distinctSubSpecies:true,subIdsBySlot:[ids,ids]});
      }
    }
    if(outcomes.size)targets.push({main,outcomes:[...outcomes.values()]});
  }
  return targets;
}

function inspectGachaExpFusion(state,playerId,materialIds,outcomeId,appearanceClass,experienceOnly=false){
  const access=inspectV39FusionAccess(state,playerId,undefined,'prebattle');
  const animalRecipe=!experienceOnly&&threeMaterialAnimalRecipes.find(recipe=>outcomeId.startsWith(recipe.id+':'));
  const replacementRecipes=experienceOnly?[]:gachaClassReplacementRecipes.filter(recipe=>outcomeId===`class:${recipe.result.name}`);
  const replacementRecipe=replacementRecipes[0];
  const adaptiveRecipe=!experienceOnly&&gachaAdaptiveSlimeRecipe?.id===outcomeId?gachaAdaptiveSlimeRecipe:null;
  const specialRecipe=animalRecipe||replacementRecipe||adaptiveRecipe;
  const slots=experienceOnly?['メイン',...Array.from({length:Math.max(1,materialIds.length-1)},(_,i)=>`サブ${i+1}`)]
    :adaptiveRecipe?['メイン','属性スライム1','属性スライム2']:specialRecipe?['メイン',...specialRecipe.materials.slice(1).map((row,index)=>
    row.type==='baseStat'?`基礎${row.name} > ${row.value}`
      :replacementRecipes.length>1?[...new Set(replacementRecipes.map(recipe=>recipe.materials[index+1].name))].join('・')
      :row.name)]:['メイン','サブ'];
  const reasons=[...access.reasons];
  const materials=Array.from(materialIds,id=>access.faction?.units?.find(unit=>unit.id===id));
  if(materials.length!==slots.length||materials.some(unit=>!unit))reasons.push('各素材枠から1体ずつ選んでください');
  if(new Set(materialIds).size!==materialIds.length)reasons.push('同じユニットは選べません');
  const [main,...subs]=materials;
  const sizeForm=!experienceOnly&&isV39SizeFormFusionId(outcomeId);
  for(const [index,unit] of materials.entries()){
    reasons.push(...inspectV39FusionMaterial(state,playerId,access.actor,unit,defaults,'prebattle',{retainedMain:sizeForm&&index===0}));
  }
  if(!experienceOnly&&!reasons.length&&!specialRecipe&&!sizeForm&&getV39AvailableGachaFusionRecipes(state,playerId,materials).length){
    reasons.push('この組み合わせは通常のレシピで合成できます');
  }
  if(state.gachaExploration&&main&&!alive(main))reasons.push('戦闘不能の個体はサブ素材にのみ使用できます');
  if(!reasons.length&&animalRecipe){
    for(const [index,unit] of subs.entries()){
      if(!matchV39FusionMaterialRequirement(unit,slots[index+1]))reasons.push('必要素材: '+slots[index+1]);
    }
  }
  const matchingReplacementRecipe=!reasons.length&&replacementRecipes.find(recipe=>
    materials.every((unit,index)=>matchesGachaClassReplacementMaterial(unit,recipe.materials[index])));
  if(!reasons.length&&replacementRecipe&&!matchingReplacementRecipe)reasons.push('合体の素材条件を満たしていません');
  if(!reasons.length&&adaptiveRecipe){
    const eligible=getGachaAdaptiveSlimeMaterials(main,subs);
    if(eligible.length!==2||eligible[0].race===eligible[1].race){
      reasons.push('モーフスライムと異なる属性のスライム2体が必要です');
    }
  }
  const outcomes=reasons.length?[]:experienceOnly
    ?getV39GachaFusionOutcomes(main,subs[0]).filter(row=>row.id==='base')
    :adaptiveRecipe
    ?[{id:adaptiveRecipe.id,label:adaptiveRecipe.result.name,className:adaptiveRecipe.result.name,replaceBaseClass:true}]
    :matchingReplacementRecipe
    ?[getGachaClassReplacementOutcome(main,matchingReplacementRecipe)].filter(Boolean)
    :animalRecipe?getV39GachaThreeMaterialOutcomes(main,animalRecipe)
    :sizeForm?getV39SizeFormFusionOutcomes(main,subs[0])
    :[...getV39GachaFusionOutcomes(main,subs[0]).filter(row=>row.id!=='base'),...getV39GachaBaseClassOutcomes(main,subs[0])];
  const outcome=outcomes.find(row=>row.id===outcomeId)||(!outcomeId&&outcomes.length===1?outcomes[0]:null);
  const appearanceClasses=outcome&&!experienceOnly?getV39GachaFusionAppearanceClasses(main,outcome):[];
  const preferredAppearance=outcome?.id.startsWith('body:')?outcome.className:main?.fusionAppearanceClass;
  const defaultAppearance=appearanceClasses.includes(preferredAppearance)?preferredAppearance:appearanceClasses[0];
  if(!reasons.length&&!outcome)reasons.push(experienceOnly?'経験値合成でこの結果にはできません':'合成結果を選んでください');
  const levelFailure=outcome&&getOutcomeFusionLevelFailure(state,'prebattle',materials,outcome);
  if(levelFailure)reasons.push(levelFailure);
  if(appearanceClass&&!appearanceClasses.includes(appearanceClass))reasons.push('この外見は合成結果に対応していません');
  const appearance=appearanceClass||defaultAppearance;
  const result=reasons.length?null:applyV39GachaFusionOutcome(main,subs,outcome,appearance);
  const preview=!result?null:experienceOnly?applyV39GachaEquipment(retainV39GachaAccessories(result,main)):
    applyV39DerivedCharacterData({...result,...resolveV39GachaFusionLoadout(result,main,materials)});
  if(!reasons.length&&!preview?.derivedCharacter?.ok)reasons.push('合成後の能力を計算できません');
  if(preview&&(experienceOnly?result===main:preview.level<=main.level))reasons.push('メインはLv上限です');
  return {...access,recipe:experienceOnly?gachaExpFusionRecipe:gachaMutationFusionRecipe,slots,materials,outcomes,outcome,appearanceClasses,appearance,
    preview,levelFailure,reasons:[...new Set(reasons)],available:!reasons.length};
}

export function executeV39MonsterFusion(state,request){
  const check=inspectV39MonsterFusion(state,request);
  if(!check.available)return {ok:false,reason:check.reasons.join(' / '),state};
  if([V39_GACHA_EXP_FUSION_ID,V39_GACHA_MUTATION_FUSION_ID].includes(check.recipe.id)){
    const [main,...subs]=check.materials;
    const consumed=new Set(subs.map(unit=>unit.id));
    const units=check.faction.units.filter(unit=>!consumed.has(unit.id)).map(unit=>unit.id===main.id?check.preview:unit);
    const next={...check.faction,units,selectedUnitId:main.id,gachaReturnedAccessories:subs.flatMap(getV39GachaAccessories)};
    if(check.recipe.id===V39_GACHA_MUTATION_FUSION_ID){
      const key=gachaEvolutionKey(main,check.outcome);
      if(key)next.discoveredFusionKeys=[...new Set([...(check.faction.discoveredFusionKeys||[]),key])];
    }
    return {ok:true,created:check.preview,state:{...state,players:state.players.map(player=>
      player.id===request.playerId?{...player,factionState:next}:player)}};
  }
  const evolution=check.recipe.id===V39_EVOLUTION_FUSION_ID;
  const ids=new Set(evolution?request.materialIds.slice(1):request.materialIds),faction=check.faction;
  const serial=(Number(faction.fusionSerial)||0)+(evolution?0:1);
  const allIds=new Set([...state.players.flatMap(p=>p.factionState.units),...(state.enemies||[])].map(u=>u.id));
  let id=evolution?check.materials[0].id:`fusion-${request.playerId}-${serial}`;
  if(!evolution)while(allIds.has(id))id+='-new';
  const discoveryKey=check.discoveryKey||v39FusionResultKey(check.recipe.合成結果);
  const created={...check.preview,id};
  if(evolution&&id===request.actorId&&check.cost){
    created.ap=Number(check.actor.ap??check.actor.currentAp)-check.cost;
    created.currentAp=created.ap;
  }
  if(request.mode!=='prebattle')created.fusionGrowth={...created.fusionGrowth,discoveryKey};
  const runtime={...faction.combatRuntime};
  for(const [key,value] of Object.entries(runtime))if(key.endsWith('ByUnitId'))runtime[key]=Object.fromEntries(Object.entries(value||{}).filter(([key])=>!ids.has(key)));
  if((request.mode??'skill')==='skill')runtime.cooldownsByUnitId={...runtime.cooldownsByUnitId,[request.actorId]:{...runtime.cooldownsByUnitId?.[request.actorId],[check.skill.名前]:state.timeline.turnNumber+resolveV39SkillCooldownTurns(check.skill)}};
  const squads=(faction.squads||[]).map(s=>{
    const unitIds=(s.unitIds||[]).filter(id=>!ids.has(id));if(!evolution&&s.id==='solo')unitIds.push(id);
    const next={...s,unitIds};
    for(const field of ['leaderId','movementLeaderId'])if(ids.has(next[field]))next[field]=unitIds[0]||'';
    if(s.cargoByUnitId)next.cargoByUnitId=Object.fromEntries(Object.entries(s.cargoByUnitId).filter(([id])=>!ids.has(id)));
    return next;
  });
  if(!evolution&&!squads.some(s=>s.id==='solo'))squads.push({id:'solo',label:'単独',unitIds:[id]});
  const units=faction.units.filter(u=>!ids.has(u.id)).map(u=>evolution&&u.id===id?created:u.id===request.actorId
    ?{...u,ap:Number(u.ap??u.currentAp)-check.cost,currentAp:Number(u.ap??u.currentAp)-check.cost}:u);
  if(!evolution)units.push(created);
  const discoveredFusionKeys=new Set(faction.discoveredFusionKeys||[]);
  if(request.mode!=='prebattle'){
    for(const unit of check.materials){
      const key=unit.fusionGrowth?.discoveryKey||(unit.fusionGrowth?.recipeName&&v39FusionResultKey(unit.fusionGrowth.recipeName));
      if(key)discoveredFusionKeys.add(key);
    }
  }
  discoveredFusionKeys.add(discoveryKey);
  const main=check.materials[Math.max(0,check.levelRequirement?.mainSlot??0)]??check.materials[0];
  const returned=state.gachaPreparation&&request.mode==='prebattle'?check.materials.filter(u=>u.id!==main.id).flatMap(getV39GachaAccessories):[];
  const next={...faction,units,...(state.gachaPreparation?{gachaReturnedAccessories:returned}:{}),soulStorage:(faction.soulStorage||[]).filter(s=>!ids.has(s.id)),facilityStorage:(faction.facilityStorage||[]).filter(e=>!ids.has(e.unit.id)),squads,combatRuntime:runtime,fusionSerial:serial,selectedUnitId:id,
    discoveredFusionKeys:[...discoveredFusionKeys]};
  return {ok:true,created,state:{...state,players:state.players.map(p=>p.id===request.playerId?{...p,factionState:next}:p)}};
}
