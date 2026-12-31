import assert from 'node:assert/strict';
import {createServer} from "vite";
// Load production rules, including JSON dependencies, without a browser.
const vite=await createServer({root:"frontend",configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
const [rules,fusion,creation]=await Promise.all([
  vite.ssrLoadModule("/src/lib/v39-monster-fusion-growth.js"),
  vite.ssrLoadModule("/src/lib/v39-monster-fusion.js"),
  vite.ssrLoadModule("/src/lib/v39-unit-creation-rules.js")
]).finally(()=>vite.close());
const unit=(id,race,level)=>({id,race,className:race,level,derivedCharacter:{ok:true,race,className:race,raceLevels:Math.ceil(level/2),classLevels:Math.floor(level/2),prerequisiteClassLevels:{}}});
for(const gain of [null,2]){
  const evolution=(level,sub)=>rules.calculateV39MonsterFusionGrowth({
    materials:[unit('main','リザード',level),unit('sub','タイガー',sub)],
    requiredClasses:['リザード','タイガー'],evolutionSpecies:'ティラノサウロス',gachaLevelGain:gain
  });
  const result=evolution(10,10);
  assert.deepEqual(result.levelsByClass,{リザード:10,ティラノサウロス:2});
  assert.deepEqual(result.priorSpecies,['リザード']);
  assert.deepEqual(evolution(12,10).levelsByClass,{リザード:10,ティラノサウロス:4});
  assert.deepEqual(evolution(10,15).levelsByClass,{リザード:10,ティラノサウロス:7});
}
const calculate=(a,b,acquiredClasses=['幻獣'])=>rules.calculateV39MonsterFusionGrowth({materials:[unit('a','ホース',a),unit('b','デヴィル',b)],requiredClasses:['ホース','デヴィル'],acquiredClasses});
let result=calculate(10,10);assert(result.ok);assert.equal(result.sourceLevel,20);
assert.deepEqual(result.levelsByClass,{ホース:5,デヴィル:5,幻獣:2});
result=calculate(10,10,['幻獣','角']);assert(result.ok);assert.equal(result.level,12);assert.equal(result.levelsByClass.幻獣,1);assert.equal(result.levelsByClass.角,1);
result=calculate(6,6);assert(result.ok);assert.equal(result.baseProgress.fraction,.2);assert.equal(result.baseProgress.exp,result.baseProgress.need*.2);assert.equal(result.acquiredProgress.幻獣.exp,0);
result=calculate(30,5);assert(result.ok);assert.equal(result.level,31);
result=calculate(20,10,[]);assert(result.ok);assert.deepEqual(result.levelsByClass,{ホース:15,デヴィル:7});
result=calculate(5,6,['デヴィル']);assert(result.ok);assert.equal(result.acquiredProgress.デヴィル.finalLevel,4);assert.equal(result.acquiredProgress.デヴィル.exp,0);
assert(!calculate(1,1).ok,'new classes cannot inflate the completed level');
assert(!rules.calculateV39MonsterFusionGrowth({materials:[unit('same','ホース',10),unit('same','デヴィル',10)]}).ok);
assert(!rules.calculateV39MonsterFusionGrowth({materials:[unit('a','ホース',10),unit('b','デヴィル',10)],requiredClasses:['未保持']}).ok);
for(let a=1;a<=35;a++)for(let b=1;b<=35;b++){
  const target=Math.max(a,b)+Math.min(a,b)/5;
  result=calculate(a,b,['幻獣','角']);
  if(Math.floor(target)<4){assert(!result.ok);continue;}
  assert(result.ok);
  assert.equal(result.level,Math.floor(target));
  assert.equal(Object.values(result.levelsByClass).reduce((sum,value)=>sum+value,0),result.level);
  assert(result.levelsByClass.ホース>=1&&result.levelsByClass.デヴィル>=1&&result.levelsByClass.幻獣>=1&&result.levelsByClass.角>=1);
  assert.equal(result.acquiredPool,Math.max(2,Math.floor(target)-Math.max(a,b)));
  assert.equal(result.baseProgress.fraction,Math.round((target-Math.floor(target))*1e12)/1e12);
  for(const progress of [result.baseProgress,...Object.values(result.acquiredProgress)])assert(progress.exp>=0&&progress.exp<progress.need);
}
const inputs=[unit('a','ホース',5),unit('b','デヴィル',6)],before=JSON.stringify(inputs);
rules.calculateV39MonsterFusionGrowth({materials:inputs,requiredClasses:['ホース','デヴィル'],acquiredClasses:['角']});assert.equal(JSON.stringify(inputs),before);
const many=rules.calculateV39MonsterFusionGrowth({materials:[unit('a','ホース',20),unit('b','デヴィル',10),unit('c','狼',5)],requiredClasses:['ホース','デヴィル','狼'],acquiredClasses:['角']});
assert(many.ok);assert.equal(many.level,23);assert.deepEqual(many.levelsByClass,{ホース:11,デヴィル:6,狼:3,角:3});
const duplicate=rules.calculateV39MonsterFusionGrowth({materials:[unit('a','タイガー',20),unit('b','タイガー',10)],acquiredClasses:['ミシカルソウル']});
assert.deepEqual(duplicate.levelsByClass,{タイガー:20,ミシカルソウル:2});
assert(!rules.calculateV39MonsterFusionGrowth({materials:[unit('a','ホース',120),unit('b','デヴィル',5)]}).ok);
const chimeraParts=[['タイガー',20],['スネーク',12],['ディア',10]].map(([race,level],index)=>
  creation.buildV39UnitEntity({id:'chimera-'+index,name:race,race,className:race,raceOnly:true,level,
    classGrowthStart:{level,raceLevels:level,classLevels:0},isNamed:false,x:index,y:0,worldId:'surface'}));
const preparation={gachaPreparation:true,gachaExploration:true,activePlayerId:'p',activeWorldId:'surface',
  players:[{id:'p',factionState:{units:chimeraParts}}]};
const chimeraRecipe=fusion.getV39FusionRecipes(preparation).find(recipe=>recipe.合成結果==='キメラ');
assert(chimeraRecipe);
const request={playerId:'p',mode:'prebattle',recipeId:chimeraRecipe.id,materialIds:chimeraParts.map(unit=>unit.id)};
const preview=fusion.inspectV39MonsterFusion(preparation,request);
assert(preview.available,preview.reasons?.join(' / '));
const expected={タイガー:6,スネーク:6,ゴート:6,ミシカルソウル:6};
const normalGrowth=rules.calculateV39MonsterFusionGrowth({materials:chimeraParts,
  requiredClasses:['タイガー','スネーク','ディア'],acquiredClasses:['ミシカルソウル']});
assert.equal(normalGrowth.targetValue,24.4);
assert.equal(normalGrowth.baseProgress.fraction,.4);
assert.deepEqual(normalGrowth.levelsByClass,{タイガー:9,スネーク:6,ディア:5,ミシカルソウル:4});
assert.deepEqual(rules.collectV39FusionClassLevels(preview.preview),expected);
const chimera=fusion.executeV39MonsterFusion(preparation,request);
assert(chimera.ok,chimera.reason);
assert.equal(chimera.created.level,24);
assert.deepEqual(rules.collectV39FusionClassLevels(chimera.created),expected);
const normalUnits=[['ホース',20],['デヴィル',15],['ウルフ',10]].map(([race,level],index)=>
  creation.buildV39UnitEntity({id:'normal-'+index,name:race,race,className:race,raceOnly:true,level,
    classGrowthStart:{level,raceLevels:level,classLevels:0},isNamed:false,x:index,y:0,worldId:'surface'}));
const normalState={activePlayerId:'p',activeWorldId:'surface',timeline:{phase:'player',turnNumber:1},
  territoryOwnerByTile:{'0,0':'p','1,0':'p','2,0':'p'},facilitiesByTile:{'2,0':['魔獣研究所']},
  players:[{id:'p',factionState:{units:normalUnits}}]};
const bicorneRecipe=fusion.getV39FusionRecipes(normalState).find(recipe=>recipe.合成結果==='バイコーン');
assert(bicorneRecipe);
const bicorneRequest={playerId:'p',mode:'facility',recipeId:bicorneRecipe.id,actorId:normalUnits[2].id,
  materialIds:normalUnits.slice(0,2).map(unit=>unit.id)};
const bicornePreview=fusion.inspectV39MonsterFusion(normalState,bicorneRequest);
assert(bicornePreview.available,bicornePreview.reasons?.join(' / '));
const bicorne=fusion.executeV39MonsterFusion(normalState,bicorneRequest);
assert(bicorne.ok,bicorne.reason);
assert.equal(bicorne.created.level,23);
assert.deepEqual(rules.collectV39FusionClassLevels(bicorne.created),
  {ホース:8,マジックソウル:8,'エヴォリューション・ホーン':7});
assert.deepEqual(rules.collectV39FusionClassLevels(bicornePreview.preview),rules.collectV39FusionClassLevels(bicorne.created));
const bear=creation.buildV39UnitEntity({id:'normal-bear',race:'ベア',className:'ベア',raceOnly:true,level:10,isNamed:false,
  x:0,y:0,worldId:'surface'});
const [zombie,skeleton]=['ゾンビ','スケルトン'].map((race,index)=>
  creation.buildV39UnitEntity({id:'undead-'+index,race,className:race,raceOnly:true,level:10,isNamed:false,x:1,y:0,worldId:'surface'}));
const deer=chimeraParts[2];
const specialUnits=[chimera.created,bicorne.created,
  {...deer,fusionGrowth:{recipeName:'白沢',levelsByClass:{ディア:deer.level}}},
  {...deer,strongFusionResultName:'白澤'}];
for(const material of [zombie,skeleton]){
  const outcomeId='undead:'+material.race;
  assert(rules.getV39GachaFusionOutcomes(bear,material).some(row=>row.id===outcomeId));
  for(const special of specialUnits){
    const main={...special,x:0,y:0};
    assert(!rules.getV39GachaFusionOutcomes(main,material).some(row=>row.id===outcomeId));
    assert(!fusion.getV39EvolutionFusionOutcomes(normalState,main,material).some(row=>row.id===outcomeId));
    for(const mode of ['facility','prebattle']){
      const gachaPreparation=mode==='prebattle';
      const state={...normalState,gachaPreparation,players:[{id:'p',factionState:{units:[main,material,normalUnits[2]]}}]};
      const result=fusion.executeV39MonsterFusion(state,{playerId:'p',mode,actorId:normalUnits[2].id,
        recipeId:gachaPreparation?fusion.V39_GACHA_MUTATION_FUSION_ID:fusion.V39_EVOLUTION_FUSION_ID,
        materialIds:[main.id,material.id],outcomeId});
      assert(!result.ok);
    }
  }
}
// The new path is explicit; old recipe and species-evolution tests above stay unchanged.
const resolvedComposition={ok:true,resultName:'キメラ',race:'タイガー',className:'スネーク',classNames:['タイガー','スネーク','ミシカルソウル']};
const recipeAllocation={composition:resolvedComposition,selectedNames:[],boundsByClass:{タイガー:{min:10,max:10},スネーク:{min:1,max:10},ミシカルソウル:{min:1,max:10}}};
const newArgs={materials:chimeraParts,requiredClasses:['タイガー','スネーク','ディア'],acquiredClasses:['ミシカルソウル'],recipeAllocation};
const newGrowth=rules.calculateV39MonsterFusionGrowth(newArgs);
assert(newGrowth.ok,newGrowth.reason);
assert.equal(newGrowth.level,24);
assert.equal(newGrowth.targetValue,24.4);
assert.deepEqual(newGrowth.levelsByClass,{タイガー:10,スネーク:7,ミシカルソウル:7});
assert.equal(newGrowth.baseProgress.fraction,.4);
assert.equal(newGrowth.className,'スネーク');
assert(!Object.hasOwn(newGrowth.levelsByClass,'ディア'));
assert(!rules.calculateV39MonsterFusionGrowth({...newArgs,requiredClasses:['未保持']}).ok);
assert(!rules.calculateV39MonsterFusionGrowth({...newArgs,evolutionSpecies:'ティラノサウロス'}).ok);
const gachaGrowth=rules.calculateV39MonsterFusionGrowth({...newArgs,gachaLevelGain:2});
assert(gachaGrowth.ok&&gachaGrowth.level===24&&gachaGrowth.baseProgress.fraction===0);
console.log('fusion growth: total level, bonus, proportional materials, explicit recipe allocation and special-form restrictions verified');
