import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const [fusion,derived]=await Promise.all([
    vite.ssrLoadModule('/src/lib/v39-monster-fusion.js'),
    vite.ssrLoadModule('/src/v39/unit/v39-character-derived-rules.js')
  ]);
  const unit=(id,race,level,classes,x)=>{
    const className=Object.keys(classes).find(name=>name!==race)||race;
    const u=derived.applyV39DerivedCharacterData({id,name:race,race,className,level,isNamed:false,isMob:false,
      unitType:'通常ユニット',state:'生存',equipment:[],x,y:0,worldId:'surface',squadId:'solo',
      fusionGrowth:{levelsByClass:classes},prerequisiteClassLevels:Object.fromEntries(Object.entries(classes).filter(([name])=>name!==race&&name!==className))});
    assert(u.derivedCharacter?.ok,id);
    return {...u,hp:u.maxHp,currentHp:u.maxHp,ap:100,currentAp:100};
  };
  const units=[unit('lion','ライオン',10,{'ライオン':8,'フレイムアニマル':2},0),
    unit('hawk','ホーク',10,{'ホーク':10},1)];
  const state={gachaPreparation:true,gachaTestMode:true,gachaExploration:false,activePlayerId:'gacha-player',activeWorldId:'surface',
    timeline:{phase:'player',turnNumber:1},players:[{id:'gacha-player',factionState:{units,squads:[],combatRuntime:{}}}]};
  const recipe=fusion.getV39FusionRecipes(state).find(row=>row.合成結果==='グリフォン');
  assert(recipe,'existing candidate available in existing test mode');
  const request={playerId:'gacha-player',mode:'prebattle',recipeId:recipe.id,materialIds:['lion','hawk']};
  const before=JSON.stringify(state);
  const check=fusion.inspectV39MonsterFusion(state,request);
  assert(check.available,check.reasons.join(' / '));
  assert.equal(check.growth.recipeAllocation,true);
  assert.equal(check.preview.level,12);
  assert.deepEqual(check.preview.fusionGrowth.levelsByClass,{'ライオン':3,'ホーク':3,'ミシカルビースト':3,'フレイムアニマル':3});
  assert.deepEqual(check.preview.fusionGrowth.inheritedClassNames,['フレイムアニマル']);
  assert.equal(check.preview.fusionGrowth.recipeAllocationVersion,1);
  assert.equal(check.preview.name,'グリフォン');
  const committed=fusion.executeV39MonsterFusion(state,request);
  assert(committed.ok,committed.reason);
  assert.equal(committed.state.players[0].factionState.units.length,1);
  assert.deepEqual(committed.created.fusionGrowth.levelsByClass,check.preview.fusionGrowth.levelsByClass);
  assert.deepEqual(JSON.parse(JSON.stringify(committed.created)).fusionGrowth,committed.created.fusionGrowth);
  assert.equal(JSON.stringify(state),before,'preview and execution must not mutate input');
  const denied=fusion.executeV39MonsterFusion(state,{...request,materialIds:['lion','lion']});
  assert(!denied.ok&&denied.state===state);
  assert(!fusion.getV39FusionRecipes({...state,gachaTestMode:false}).some(row=>row.合成結果==='グリフォン'),'candidate remains disabled in normal preparation');
  console.log('Recipe fusion trial: existing data, inheritance, allocation, preview, commit, material consumption, serialized growth and normal-mode candidate protection passed.');
}finally{await vite.close();}
