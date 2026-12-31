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
  assert.deepEqual(check.preview.fusionGrowth.levelsByClass,{'ライオン':4,'ホーク':4,'ミシカルソウル':4});
  assert.deepEqual(check.preview.fusionGrowth.inheritedClassNames,[]);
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
  const {getV39GachaEvolutionGuides}=await vite.ssrLoadModule('/src/lib/v39-gacha-fusion-recipes.js');
  const summon={...state,gachaTestMode:false,gachaExploration:true};
  const player=summon.players[0];
  const owned=(race,index,level=10)=>({...unit(String(index),race,level,{[race]:level},index),raceOnly:true});
  const additional=()=>fusion.withV39FusionPickerData(summon,()=>
    fusion.getV39GachaFusionRecipeList(summon,player.id,[],{additional:true}));
  const fire='フレイムエレメンタル';
  player.factionState.units=[owned(fire,1),owned(fire,2,9)];
  const blocked=additional().find(row=>row.合成結果==='アーク'+fire);
  assert.equal(blocked.requirements[0].minClassLevel,10);
  assert(blocked.materialFailure);
  player.factionState.units[1]=owned(fire,2);
  const catalog=additional();
  const arc=catalog.find(row=>row.id===blocked.id);
  assert(!arc.materialFailure&&!arc.levelFailure);
  const result=fusion.executeV39MonsterFusion(summon,{...request,recipeId:arc.id,materialIds:['1','2']});
  assert(result.ok,result.reason);
  assert.equal(result.created.name,'アーク'+fire);
  assert.equal(catalog.filter(row=>row.合成結果==='ドレイク').length,1);
  assert(catalog.find(row=>row.合成結果==='白沢').requirements[0].name.includes('ソルアニマル'));
  const guides=getV39GachaEvolutionGuides(catalog);
  const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
  const monsters=new Set(getGameDataRows('出現敵').map(row=>row.種族名));
  const listed=new Set([...catalog.map(row=>row.合成結果),...guides.map(row=>row.result.name)]);
  for(const name of listed)assert(monsters.has(name),name);
  for(const name of ['アークデヴィル','アークデーモン','フレイムデヴィル','フロストデヴィル','エレクトロデヴィル','ブラッドデヴィル']){
    assert(!listed.has(name),name);
  }
  assert(guides.some(row=>row.result.name==='ワイバーン'));
  player.factionState.units=['タイガー','スネーク','ウルフ',fire,'エアエレメンタル','エンジェル','スコーピオン','フロストエレメンタル'].map((race,i)=>owned(race,i+1));
  const targets=fusion.getV39AvailableGachaMutationTargets(summon,player.id);
  for(const [race,form] of [['タイガー','スパーク'],['タイガー','ソル'],['ウルフ','ムーン'],['スネーク','ポイズン']]){
    const name=form+'アニマル';
    assert(!listed.has(name),name);
    assert(targets.find(row=>row.main.race===race)?.outcomes.some(row=>row.className===name),name);
  }
  console.log('Additional recipes, live material checks and animal evolution routes passed.');
  console.log('Recipe fusion trial: existing data, inheritance, allocation, preview, commit, material consumption, serialized growth and normal-mode candidate protection passed.');
}finally{await vite.close();}
