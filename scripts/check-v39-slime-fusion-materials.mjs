import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({
  configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'
});

try {
  const [fusion,syntax,{buildV39UnitEntity}]=await Promise.all([
    '/src/lib/v39-monster-fusion.js','/src/lib/v39-fusion-material-types.js','/src/lib/v39-unit-creation-rules.js'
  ].map(path=>vite.ssrLoadModule(path)));
  assert.deepEqual(syntax.parseV39FusionMaterials('分類:魔獣_1[総合Lv>=20]<br>'),
    [{name:'魔獣',category:'魔獣',count:1,minLevel:20}]);
  assert.deepEqual(syntax.parseV39FusionMaterials('ホース_1,スネーク_2'),[
    {name:'ホース',count:1},{name:'スネーク',count:2}
  ]);
  assert.deepEqual(syntax.parseV39FusionMaterials('分類:不明_1[総合Lv>=20]'),[null]);

  const unit=(race,level)=>({...buildV39UnitEntity({
    id:race,race,className:race,level,raceOnly:true,isNamed:false
  }),equipment:[],x:2,y:1});
  const slime=unit('スライム',10);
  const angel=unit('エンジェル',15);
  const devil=unit('デヴィル',15);
  const wolf=unit('ウルフ',20);
  const mantis=unit('マンティス',10);
  const greaterMantis={...mantis,id:'greater-mantis',level:20,
    fusionGrowth:{levelsByClass:{マンティス:10,'エヴォリューション・ファング':10}}};
  const shoggoth=unit('ショゴス',20);
  const nyogtha=unit('ニョグタ',30);
  const beast={...wolf,id:'magic-wolf',fusionGrowth:{levelsByClass:{ウルフ:10,マジックソウル:10}}};
  const elements=['アークフレイムエレメンタル','ウォーターエレメンタル','エアエレメンタル','アースエレメンタル']
    .map(race=>unit(race,10));
  const actor={...unit('只人',10),x:1};

  for(const mode of ['facility','prebattle']){
    function inspect(result,materials,execute=false){
      const units=[actor,...materials];
      const state={
        activePlayerId:'p',timeline:{phase:'player',turnNumber:1},gachaPreparation:mode==='prebattle',
        facilitiesByTile:{'1,1':['魔獣研究所']},territoryOwnerByTile:{'1,1':'p','2,1':'p'},
        players:[{id:'p',factionState:{units}}]
      };
      const recipes=fusion.getV39FusionRecipes(state).filter(recipe=>recipe.合成結果===result);
      assert.equal(recipes.length,1,result);
      const request={playerId:'p',actorId:actor.id,mode,recipeId:recipes[0].id,materialIds:materials.map(member=>member.id)};
      return execute?fusion.executeV39MonsterFusion(state,request):fusion.inspectV39MonsterFusion(state,request);
    }
    for(const [result,materials] of [
      ['ショゴス',[slime,devil,angel,wolf,mantis]],
      ['ニョグタ',[shoggoth,devil,angel,beast,greaterMantis]],
      ['ウボ・サスラ',[nyogtha,beast,greaterMantis,...elements]]
    ]){
      const outcome=inspect(result,materials);
      assert(outcome.available,`${mode} ${result}: ${outcome.reasons.join(' / ')}`);
      assert.equal(outcome.preview.race,result);
      assert.equal(outcome.slots.length,materials.length);
      const executed=inspect(result,materials,true);
      assert(executed.ok,executed.reason);
      assert.equal(executed.created.race,result);
      assert.deepEqual(executed.state.players[0].factionState.units.map(member=>member.id),[actor.id,executed.created.id]);
    }
    assert(!inspect('ショゴス',[slime,devil,angel,wolf]).available);
    assert(!inspect('ニョグタ',[shoggoth,devil,{...angel,level:14},beast,greaterMantis]).available);
    assert(!inspect('ニョグタ',[shoggoth,devil,angel,wolf,greaterMantis]).available);
    assert(!inspect('ウボ・サスラ',[{...nyogtha,level:29},beast,greaterMantis,...elements]).available);
    assert(!inspect('ウボ・サスラ',[nyogtha,{...beast,level:19},greaterMantis,...elements]).available);
    assert(!inspect('ウボ・サスラ',[nyogtha,beast,greaterMantis,elements[0],elements[0],...elements.slice(2)]).available);
  }
  console.log('PASS: slime fusion material notation and requirements in both modes.');
} finally {
  await vite.close();
}
