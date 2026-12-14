import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.window={addEventListener(){},dispatchEvent(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.HTMLElement=class {};
const vite=await createServer({
  configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'
});
try {
  const [rules,enemyModule,save,data,summon]=await Promise.all([
    '/src/lib/v39-gacha-rules.js','/src/v39/ai/v39-enemy-spawn.js','/src/lib/v39-gacha-save.js',
    '/src/lib/game-data-registry.js','/src/lib/v39-summon-rules.js'
  ].map(path=>vite.ssrLoadModule(path)));
  const active=enemyModule.getV39RegisteredEnemyDefinitions();
  const all=new Map(enemyModule.getV39RegisteredEnemyDefinitions({includeExplicit:true})
    .map(row=>[row.definitionId,row]));
  const checkUnit=(unit,expectedId)=>{
    const row=all.get(unit.sourceDefinitionId);
    assert(row,unit.name);
    if(expectedId)assert.equal(unit.sourceDefinitionId,expectedId);
    assert.equal(unit.name,row.name);
    assert.equal(unit.race,row.race);
    assert.equal(unit.className,row.className);
    assert(unit.level>=row.minLevel&&unit.level<=row.maxLevel);
    if(row.composition.entries){
      const levels={...unit.prerequisiteClassLevels,[row.race]:unit.enemyClassGrowthStart.raceLevels};
      if(row.className!==row.race)levels[row.className]=unit.enemyClassGrowthStart.classLevels;
      assert.equal(Object.values(levels).reduce((sum,lv)=>sum+lv,0),unit.level);
      for(const entry of row.composition.entries){
        assert(levels[entry.name]>=(entry.min??1)&&levels[entry.name]<=(entry.max??row.maxLevel));
      }
    }
  };
  let encounteredComposite=false;
  for(const difficulty of rules.V39_GACHA_BATTLE_DIFFICULTIES){
    for(const random of [()=>0,()=>0.5,()=>0.9999]){
      const rounds=rules.buildV39GachaBattleRounds(difficulty.id,random);
      assert.deepEqual(rounds.map(round=>round.length),[2,2,3]);
      for(const [index,unit] of rounds.flat().entries()){
        checkUnit(unit);
        assert(active.some(row=>row.definitionId===unit.sourceDefinitionId));
        const expected=difficulty.minLevel+index+Math.floor(random()*(difficulty.maxLevel-difficulty.minLevel+1));
        assert.equal(unit.level,expected);
        encounteredComposite||=unit.name!==unit.race||unit.className!==unit.race;
      }
      const reward=rules.rollV39GachaStreakReward(difficulty.id,random);
      const progress={units:[],selectedId:'',mixedFusionSpecies:[],pendingReward:reward};
      const restored=save.parseV39GachaSave(save.serializeV39GachaSave(progress));
      assert.deepEqual(restored.pendingReward,reward);
      assert.equal(reward.choices.length,3);
      const choices=rules.getV39GachaClearRewardChoices(0,restored.pendingReward);
      assert.equal(new Set(choices.filter(choice=>choice.available).map(choice=>choice.name)).size,3);
      for(const choice of reward.choices){
        const [unit]=rules.buildV39GachaClearRewardChoice([],choice.id,0,restored.pendingReward);
        checkUnit(unit,choice.sourceDefinitionId);
        assert.equal(unit.gachaRarity,difficulty.rewardRarity);
      }
    }
  }
  assert(encounteredComposite);
  rules.buildV39GachaBattleRounds().flat().forEach(unit=>checkUnit(unit));
  checkUnit(rules.buildV39GachaClearReward([]));
  const legacy={difficultyId:'intermediate',choices:[{id:'streak-1',species:'未登録クラス',level:10,rarity:3}]};
  const [recovered]=rules.buildV39GachaClearRewardChoice([],'streak-1',0,legacy);
  checkUnit(recovered);
  const conditional=rules.buildV39GachaClearRewardChoice([],'chaos',4,legacy);
  assert.equal(conditional.length,2);
  conditional.forEach(unit=>checkUnit(unit));
  const catalog=new Map(data.getGameDataRows('召喚モンスターリスト').map(row=>[row.名称,row]));
  function checkSummon(unit){
    const row=catalog.get(unit.name);
    assert(row,unit.name);
    assert.equal(unit.sourceDefinitionId,`summon:${row.名称}`);
    assert.equal(unit.level,Number(row.総Lv));
    const composition=summon.resolveV39SummonCatalogComposition(row);
    assert.deepEqual(unit.fusionGrowth.levelsByClass,composition.levels);
    assert.equal(unit.derivedCharacter.ok,true);
  }
  const options={useSummonCatalog:true};
  for(const difficulty of rules.V39_GACHA_BATTLE_DIFFICULTIES){
    const rounds=rules.buildV39GachaBattleRounds(difficulty.id,()=>0.5,options);
    rounds.flat().forEach(checkSummon);
    const reward=rules.rollV39GachaStreakReward(difficulty.id,()=>0.5,options);
    assert.equal(reward.choices.length,3);
    const member=rounds[0][0];
    const progress={units:[member],selectedId:member.id,mixedFusionSpecies:[],pendingReward:reward,
      exploration:{streakUseSummonCatalog:false},
      battle:{rounds,roundIndex:0,members:[member],selectedId:member.id,useSummonCatalog:true}};
    const restored=save.parseV39GachaSave(save.serializeV39GachaSave(progress));
    assert.equal(restored.battle.useSummonCatalog,true);
    assert.equal(restored.exploration.streakUseSummonCatalog,false);
    assert.deepEqual(restored.pendingReward,reward);
    for(const choice of reward.choices){
      const [unit]=rules.buildV39GachaClearRewardChoice([],choice.id,0,restored.pendingReward);
      checkSummon(unit);
    }
  }
  const settings=save.parseV39GachaSave(save.serializeV39GachaSave({
    units:[],mixedFusionSpecies:[],exploration:{streakUseSummonCatalog:true}
  }));
  assert.equal(settings.exploration.streakUseSummonCatalog,true);
  console.log('PASS: both streak sources, reward claims and saved settings.');
} finally {
  await vite.close();
}
