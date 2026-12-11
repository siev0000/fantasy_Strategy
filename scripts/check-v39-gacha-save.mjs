import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createServer} from 'vite';
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage={data:new Map(),getItem(key){return this.data.get(key)??null},setItem(key,v){this.data.set(key,v)}};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const originalRandom=Math.random;
let randomSeed=20261205;
Math.random=()=>{randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0;return randomSeed/4294967296;};
try {
 const [matchModule,rules,save,unit,exploration]=await Promise.all(['/src/v39/combat/v39-gacha-match.js','/src/lib/v39-gacha-rules.js','/src/lib/v39-gacha-save.js','/src/lib/v39-unit-creation-rules.js','/src/lib/v39-gacha-exploration.js'].map(path=>vite.ssrLoadModule(path)));
 const {createV39GachaMatch}=matchModule;
 const {gachaFootprint,gachaFootprintLeftOffset,canV39GachaReachBody,fitGachaFighters}=await vite.ssrLoadModule('/src/lib/v39-gacha-field-rules.js');
 assert.deepEqual([299,300,699,700,1049,1050].map(gachaFootprint),[1,2,2,3,3,4]);
 const body=(left,width,imageSize)=>({anchor:left+gachaFootprintLeftOffset(width),tiles:Array.from({length:width},(_,i)=>({x:left+i,y:0})),imageSize});
 assert.equal(canV39GachaReachBody(body(4,2,1.2),body(2,1,.7)),false,'even footprint must not reach farther to its left');
 assert.equal(canV39GachaReachBody(body(4,2,1.2),body(7,1,.7)),false);
 // SIZ170 artwork is 0.7125 in height units, just wider than a 0.7-wide tile.
 assert.equal(canV39GachaReachBody(body(2,1,.7125),body(4,1,.7125)),false,'one empty cell requires movement');
 assert.equal(canV39GachaReachBody(body(2,1,.7125),body(3,1,.7125)),true,'adjacent single-cell units can attack');
 assert.equal(canV39GachaReachBody(body(4,2,2.8),body(2,1,.7125)),true,'large-body overhang remains reachable');
 assert.equal(canV39GachaReachBody(body(4,2,2.8),body(7,1,.7125)),true,'large-body overhang is symmetric');
 for(let width=1;width<=4;width++)for(let gap=0;gap<=3;gap++)for(const imageSize of [.7,1.2,1.6,2.8]){
   const a=body(5,width,imageSize),left=body(4-gap,1,.7),right=body(5+width+gap,1,.7);
   const reach=canV39GachaReachBody(a,left);
   assert.equal(reach,canV39GachaReachBody(a,right),'mirror body reach');
   assert.equal(reach,canV39GachaReachBody(left,a),'symmetric contact');
   assert.equal(reach,canV39GachaReachBody(body(7,width,imageSize),body(6-gap,1,.7)),'translated footprint');
 }
 // Camera fits sprite spans about the same footprint center; changing the save anchor is unnecessary.
 const a=fitGachaFighters([{tile:3,width:2,imageSize:1.2},{tile:8,width:1,imageSize:.7}],600,300);
 const b=fitGachaFighters([{tile:4,width:2,imageSize:1.2},{tile:9,width:1,imageSize:.7}],600,300);
 assert(Math.abs(a.tileWidth-b.tileWidth)<1e-8);
 assert(Math.abs(a.offset-b.offset-a.tileWidth)<1e-8);
 const fieldConfig=JSON.parse(readFileSync(new URL('../config/v39-gacha-field.json',import.meta.url),'utf8'));
 const {resolveV39GachaFieldArtwork,resolveV39GachaGroundHeight}=await vite.ssrLoadModule('/src/lib/v39-gacha-field-artwork.js');
 const {projectV39GachaEffectCamera}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-effects.js');
 assert.equal(resolveV39GachaGroundHeight(fieldConfig,'平地',80),80);
 assert.equal(resolveV39GachaGroundHeight(fieldConfig,'黄昏の樹・内部',80),127);
 const baseView={tileWidth:56,tileHeight:80,height:400,offset:12,verticalOffset:24};
 const internalGround=resolveV39GachaGroundHeight(fieldConfig,'黄昏の樹・内部',baseView.tileHeight);
 assert.deepEqual(projectV39GachaEffectCamera(baseView),projectV39GachaEffectCamera({
  ...baseView,groundHeight:internalGround,verticalOffset:baseView.verticalOffset+internalGround-baseView.tileHeight
 }));
 const assetBase='/fantasy_Strategy/';
 for(const name of fieldConfig.shrineNames){
  assert(fieldConfig.names.includes(fieldConfig.visuals[name].combatField),name);
  const surfaceY=fieldConfig.visuals[name].groundSurfaceY;
  assert(Number.isInteger(surfaceY)&&surfaceY>=0&&surfaceY<=384,name);
  for(const period of ['昼','夕方','夜']){
   const layers=resolveV39GachaFieldArtwork({...fieldConfig,period},name,assetBase);
   assert(layers.background&&layers.ground,name);
   assert(layers.background.endsWith('.png')&&layers.ground.endsWith('.png'),name);
   for(const url of [layers.background,layers.ground,layers.object1].filter(Boolean)){
    assert(url.startsWith(assetBase),url);
    assert(statSync(new URL('../'+decodeURIComponent(url.slice(assetBase.length)),import.meta.url)).size>0,url);
   }
  }
 }
 for(const shrine of exploration.V39_GACHA_EXPLORATION.shrines){
  assert(fieldConfig.shrineNames.includes(shrine.name));
  const max=exploration.V39_GACHA_EXPLORATION.regions[shrine.region].max;
  const encounter=exploration.createV39GachaEncounter({shrineId:shrine.id},{clearedDepths:{[shrine.region]:max}},()=>0.5);
  assert.equal(encounter?.field,shrine.name);
  assert.equal(encounter.enemies.length,3);
  const freshProgress={clearedDepths:{},shrines:[]};
  assert.equal(exploration.createV39GachaEncounter({shrineId:shrine.id},freshProgress,()=>0.5),null);
  const testEncounter=exploration.createV39GachaEncounter({shrineId:shrine.id},freshProgress,()=>0.5,{testMode:true});
  assert.equal(testEncounter?.field,shrine.name);
  assert.equal(testEncounter.enemies.length,3);
 }
 const freshProgress={clearedDepths:{},shrines:[]};
 assert.equal(exploration.createV39GachaEncounter({final:true},freshProgress,()=>0.5),null);
 assert.equal(exploration.createV39GachaEncounter({final:true},freshProgress,()=>0.5,{testMode:true})?.enemies[0]?.level,50);
 const {getV39EnemySpawnDefinitions,createV39EventEnemy}=await vite.ssrLoadModule('/src/v39/ai/v39-enemy-spawn.js');
 const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
 const giantRows=getGameDataRows('出現敵').filter(row=>row.サブクラス==='ジャイアントフォーム_1');
 assert.equal(giantRows.length,40);
 const giantSkill=getGameDataRows('スキル一覧').find(row=>row.名前==='巨大化Ⅰ');
 assert.equal(giantSkill?.行動,'P');
 assert.equal(giantSkill?.SIZ,100);
 const giantDefinitions=new Map(Object.values(exploration.V39_GACHA_EXPLORATION.regions).flatMap(region=>getV39EnemySpawnDefinitions(region.terrain)).map(row=>[row.definitionId,row]));
 for(const row of giantRows){
   const def=giantDefinitions.get(row.ID)??getV39EnemySpawnDefinitions(row.出現地形).find(def=>def.definitionId===row.ID);
   if(row.出現数===0)continue;
   assert(def,row.ID);
   for(const level of new Set([def.minLevel,def.maxLevel])){
     const enemy=createV39EventEnemy({id:'giant-audit-'+row.ID,race:def.race,className:def.className,name:def.name,level,x:0,y:0,metadata:{sourceDefinitionId:def.definitionId},random:()=>.5});
     assert(enemy?.derivedCharacter?.ok,row.ID);
     assert.equal(enemy.enemyClassGrowthStart.classLevels,1);
     assert.equal(enemy.enemyClassGrowthStart.raceLevels,level-1);
     assert.equal(enemy.derivedCharacter.passiveBaseSkillNames.filter(name=>name==='巨大化Ⅰ').length,1);
     assert(!enemy.derivedCharacter.passiveBaseSkillNames.some(name=>name==='巨大化Ⅱ'||name==='巨大化Ⅲ'));
   }
 }
 const units=rules.drawV39GachaUnits({random:()=>0.1});
 assert.equal(units.length,6);
 let progress={units,selectedId:units[0].id,mixedFusionSpecies:['ベア','ウルフ','ホーク','スライム'],battle:null,pendingReward:''};
 {
  const json=save.serializeV39GachaSave(progress);
  assert.deepEqual(save.parseV39GachaSave(json),JSON.parse(json));
  assert.equal(save.parseV39GachaSave("{broken"),null);
  assert.equal(save.parseV39GachaSave(JSON.stringify({...progress,version:999})),null);
  assert.equal(save.parseV39GachaSave(JSON.stringify({...progress,version:1,units:[units[0],units[0]]})),null);
  const zero={...progress,units:units.map((u,i)=>i?u:{...u,hp:0,currentHp:0,ap:0,currentAp:0,state:"死亡"})};
  const restored=save.parseV39GachaSave(save.serializeV39GachaSave(zero));
  assert.equal(restored.units[0].hp,0);
  assert.equal(restored.units[0].ap,0);
  const original=globalThis.localStorage;
  const storage=new Map([["v39-gacha-battle-save-v1",json],["unrelated-save","preserve"]]);
  globalThis.localStorage={removeItem:key=>storage.delete(key)};
  try{
   assert.equal(save.clearV39GachaLegacySave(),true);
   assert.equal(storage.has("v39-gacha-battle-save-v1"),false);
   assert.equal(storage.get("unrelated-save"),"preserve");
  }finally{globalThis.localStorage=original;}
 }
 assert(save.writeV39GachaSave(progress));
 assert.deepEqual(save.readV39GachaSave().units.map(unit=>unit.id),units.map(unit=>unit.id));
 assert.equal(save.readV39GachaSave().exploration.starterConfirmed,true,'legacy roster opens the base');
 {
  const {createV39GachaEntry}=await vite.ssrLoadModule('/src/lib/v39-gacha-entry.js');
  const local=globalThis.localStorage;
  const [[key,legacy]]=local.data;
  let raw=null,denyRead=false,denyWrite=false,writes=0;
  globalThis.localStorage={
   getItem(id){assert.equal(id,key);if(denyRead)throw Error('blocked read');return raw;},
   setItem(id,value){assert.equal(id,key);if(denyWrite)throw Error('blocked write');writes++;raw=value;}
  };
  try{
   assert.equal(save.inspectV39GachaSave().status,'missing');
   for(const payload of ['{broken',JSON.stringify({...progress,version:999})]){
    raw=payload;
    assert.equal(save.inspectV39GachaSave().status,'error');
    assert.equal(save.replaceV39GachaSave(progress,()=>false),'cancelled');
    assert.equal(raw,payload);
   }
   raw=legacy;
   denyRead=true;
   assert.equal(save.inspectV39GachaSave().status,'error');
   denyRead=false;
   assert.equal(save.inspectV39GachaSave().status,'loaded');
   assert.equal(raw,legacy);
   let isolated=false;
   const writer=save.createV39GachaSaver({isolated:()=>isolated});
   const stored=save.readV39GachaSave();
   const state={...stored,units:stored.units.slice(1),pendingReward:'報酬',exploration:{...stored.exploration,tickets:3}};
   denyWrite=true;
   assert.equal(writer.save(state),false);
   assert.equal(writer.failed,true);
   assert.equal(raw,legacy);
   assert.equal(writer.retry(),false);
   state.exploration.tickets=2; // The retry must write the captured snapshot.
   denyWrite=false;
   isolated=true;
   assert(writer.save({...stored,units:[]}));
   assert(writer.retry());
   assert.equal(writes,0);
   isolated=false;
   assert(writer.retry());
   assert.equal(writer.failed,false);
   assert(writer.retry());
   assert.equal(writes,1);
   const retried=save.readV39GachaSave();
   assert.equal(retried.exploration.tickets,3);
   assert.equal(retried.pendingReward,'報酬');
   assert.deepEqual(retried.units.map(unit=>unit.id),stored.units.slice(1).map(unit=>unit.id));
   assert.equal(save.replaceV39GachaSave({...stored,units:[]},()=>true),'saved');
   assert.equal(save.readV39GachaSave().units.length,0);
  }finally{globalThis.localStorage=local;}
  for(const battleKind of ['勝ち抜き','探索','検証']){
   let starts=0,valid=true,errors=0,resolve;
   const states=[];
   const entry=createV39GachaEntry(active=>states.push(active));
   const load=()=>new Promise(done=>{resolve=done;});
   const open=()=>starts++;
   const onError=()=>errors++;
   const run=callback=>entry.run(callback,()=>valid,open,onError);
   const first=run(load);
   assert(entry.pending,battleKind);
   assert.equal(await run(()=>{throw Error('duplicate load');}),false);
   entry.cancel();
   const stale=resolve;
   const second=run(load);
   stale();
   assert.equal(await first,false);
   assert(entry.pending);
   resolve();
   assert(await second);
   const invalid=run(load);
   valid=false;
   resolve();
   assert.equal(await invalid,false);
   assert.equal(starts,1);
   valid=true;
   assert.equal(await run(()=>Promise.reject(Error('offline'))),false);
   assert.equal(errors,1);
   assert.equal(entry.pending,false);
   assert(await run(()=>Promise.resolve()));
   assert.equal(starts,2);
   assert.deepEqual(states,[true,false,true,false,true,false,true,false,true,false]);
  }
 }
 const [testMode,fusion,fusionGrowth,fusionTargets]=await Promise.all([
  '/src/lib/v39-gacha-test.js','/src/lib/v39-monster-fusion.js',
  '/src/lib/v39-monster-fusion-growth.js','/src/lib/v39-gacha-fusion-recipes.js'
 ].map(path=>vite.ssrLoadModule(path)));
 const normalStorage=[...localStorage.data];
 const sandbox=testMode.createV39GachaTestProgress();
 assert(sandbox.exploration.starterConfirmed&&sandbox.exploration.tickets>0);
 assert.equal(exploration.getV39GachaParty(sandbox.exploration,sandbox.units).length,6);
 assert(sandbox.exploration.inventory.some(row=>row.name==='長剣'&&row.count>=2));
 const sandboxRoster=[...sandbox.units];
 for(const {id,units:definitions} of testMode.V39_GACHA_TEST_PRESETS){
  const materials=testMode.buildV39GachaTestMaterials(id,sandboxRoster);
  sandboxRoster.push(...materials);
  sandboxRoster.push(...testMode.buildV39GachaTestMaterials(id,sandboxRoster));
  assert.deepEqual(materials.map(unit=>unit.level),definitions.map(unit=>unit.level));
  assert.equal(new Set(sandboxRoster.map(unit=>unit.id)).size,sandboxRoster.length);
  if(id==='slime')assert(fusionTargets.getV39GachaBaseClassOutcomes(...materials).some(row=>row.label==='ラヴァスライム'));
  if(id==='insect')assert(fusionGrowth.getV39GachaFusionOutcomes(...materials).some(row=>row.className==='エヴォリューション・クロー'));
  if(id==='bicorn'){
   const factionState={units:materials.map((unit,x)=>({...unit,x,y:0,worldId:'surface'}))};
   const state={gachaPreparation:true,gachaExploration:true,activePlayerId:'gacha-player',activeWorldId:'surface',
    timeline:{phase:'player',turnNumber:1},players:[{id:'gacha-player',factionState}]};
   assert(fusion.getV39AvailableGachaFusionRecipes(state,'gacha-player').some(row=>row.合成結果==='バイコーン'));
   const recipe=fusion.getV39FusionRecipes(state).find(row=>row.合成結果==='バイコーン');
   const supplied=testMode.prepareV39GachaTestRecipeMaterials(['ホース','デヴィル'],[],[]);
   assert.deepEqual(supplied.added.map(unit=>unit.level),[10,10]);
   const testUnits=supplied.added.map((unit,x)=>({...unit,x,y:0,worldId:'surface'}));
   const lowLevelState={...state,players:[{id:'gacha-player',factionState:{units:testUnits}}]};
   const request={playerId:'gacha-player',mode:'prebattle',recipeId:recipe.id,materialIds:supplied.materialIds};
   assert.equal(fusion.inspectV39MonsterFusion(lowLevelState,request).available,false);
   const playableTestState={...lowLevelState,gachaTestMode:true};
   assert(fusion.inspectV39MonsterFusion(playableTestState,request).available);
   assert(fusion.getV39AvailableGachaFusionRecipes(playableTestState,'gacha-player').some(row=>row.id===recipe.id));
   assert(fusion.executeV39MonsterFusion(playableTestState,request).ok);
  }
 }
 const rareTest=exploration.drawV39GachaTicketUnit(sandbox.exploration,sandbox.units,()=>0.5,{forcedRarity:4});
 assert.equal(rareTest?.gachaRarity,4);
 assert.equal(exploration.drawV39GachaTicketUnit(sandbox.exploration,sandbox.units,()=>0.5,{forcedRarity:100}),null);
 const batchProgress={drawBox:'standard',tickets:7};
 const batchRoster=[...sandbox.units,rareTest];
 const batch=exploration.drawV39GachaTicketUnits(batchProgress,batchRoster,{count:7,random:()=>0.5,forcedRarity:4});
 assert.equal(batch.length,7);
 assert(batch.every(unit=>unit.gachaRarity===4&&unit.derivedCharacter.ok));
 assert.equal(new Set([...batchRoster,...batch].map(unit=>unit.id)).size,batchRoster.length+batch.length);
 assert.equal(exploration.getV39GachaTicketDrawLimit({tickets:30}),10);
 for(const count of [0,1.5,8,NaN])assert.deepEqual(exploration.drawV39GachaTicketUnits(batchProgress,batchRoster,{count}),[]);
 assert.deepEqual(exploration.drawV39GachaTicketUnits({...batchProgress,expedition:{}},batchRoster,{count:1}),[]);
 assert.deepEqual(exploration.drawV39GachaTicketUnits(batchProgress,batchRoster,{count:7,forcedRarity:100}),[]);
 assert.equal(batchProgress.tickets,7);
 assert.deepEqual([...localStorage.data],normalStorage);
 const {comparisonValues,canEditPartySlot,bannerExamples}=await vite.ssrLoadModule('/src/lib/v39-gacha-presentation.js');
 for(const count of [0,1,5,6]){
   for(let slot=0;slot<6;slot++){
     assert.equal(canEditPartySlot(slot,count,6,false),slot<=count);
     assert.equal(canEditPartySlot(slot,count,6,true),false);
   }
 }
 assert(!canEditPartySlot(6,6,6,false));
 const gauges=comparisonValues({status:{攻撃:10,速度:-3,防御:NaN}},{status:{SIZ:200}},()=>({ap:{max:100}}));
 assert.equal(gauges.max,200);
 assert.equal(gauges.percent(gauges.left[2]),5);
 assert.equal(gauges.left[3],null);
 assert.equal(gauges.percent(-3),0);
 assert.equal(comparisonValues({status:{移動:0}},null,()=>({ap:{max:100}})).percent(0),0);
 const {teamComparison}=await vite.ssrLoadModule('/src/v39/ui/v39-gacha-comparison.js');
 const encounterAlly={id:'ally',name:'味方',hp:50,maxHp:50,maxAp:1000,status:{攻撃:10,SIZ:375,移動:40}};
 const encounterEnemy={id:'enemy',name:'敵',hp:25,maxHp:25,maxAp:2000,status:{攻撃:25,SIZ:900,移動:80}};
 const encounterGauges=comparisonValues(encounterAlly,encounterEnemy,()=>({ap:{max:2000}}),{encounter:true});
 assert.equal(encounterGauges.max,50);
 assert.equal(encounterGauges.percent(10,"攻撃"),20);
 assert.equal(encounterGauges.percent(375,"SIZ"),50);
 assert.equal(encounterGauges.percent(900,"SIZ"),100);
 assert.equal(encounterGauges.percent(40,"移動"),50);
 assert.equal(encounterGauges.percent(80,"移動"),100);
 assert.equal(comparisonValues(null,{move:0},()=>({ap:{max:0}}),{encounter:true}).percent(0,"移動"),0);
 const encounterMarkup=teamComparison([[encounterAlly],[encounterEnemy]],[],"遭遇確認",{encounter:true});
 assert.doesNotMatch(encounterMarkup,/<span>最大AP<\/span>/);
 assert.equal((encounterMarkup.match(/class="gauge-left /g)||[]).length,9);
 assert.match(teamComparison([[encounterAlly],[encounterEnemy]],[],"対戦開始前確認"),/<span>最大AP<\/span>/);
 const pools=new Map(exploration.V39_GACHA_EXPLORATION.drawBoxes.map(box=>[box.id,rules.getV39GachaPoolEntries(box)]));
 for(const box of exploration.V39_GACHA_EXPLORATION.drawBoxes){
   const pool=pools.get(box.id),original=structuredClone(pool);
   const picks=bannerExamples(pool,box.representative);
   assert.equal(new Set(picks.map(row=>row.name)).size,Math.min(5,new Set(pool.map(row=>row.name)).size));
   if(pool.some(row=>row.name===box.representative))assert.equal(picks[0].name,box.representative);
   assert.deepEqual(pool,original);
   if(pool.length)assert(Math.abs(pool.reduce((sum,row)=>sum+row.probability,0)-1)<1e-9,box.id);
 }
 for(const [id,required,excluded] of [
  ['ancients',['パキケファロサウルス','マンモス'],['インペリアルマンモス','ライオン']],
  ['demihumans',['ゴブリン','オーガ'],['ビーストマン','只人']]
 ]){
  const pool=pools.get(id);
  const names=new Set(pool.map(entry=>entry.name));
  for(const name of required)assert(names.has(name),`${id}: ${name} missing`);
  for(const name of excluded)assert(!names.has(name),`${id}: ${name} unexpected`);
  assert.equal(names.size,pool.length);
  assert(pool.every(entry=>entry.rarity===2));
  for(const [index,entry] of pool.entries()){
   const recruit=exploration.drawV39GachaTicketUnit(
    {drawBox:id,tickets:1},units,()=>(index+0.5)/pool.length);
   assert.equal(recruit?.name,entry.name);
   assert.equal(recruit.level,rules.V39_GACHA_UNIT_LEVEL);
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
   if(id==='demihumans')assert.notEqual(recruit.className,entry.className);
  }
  assert.equal(exploration.drawV39GachaTicketUnit({drawBox:id,tickets:0},units),null);
  console.log(`${id}: ${pool.length} ★2 candidates`);
 }
 const slimeBox=exploration.V39_GACHA_EXPLORATION.drawBoxes.find(box=>box.id==='slimes');
 const slimePool=pools.get(slimeBox.id);
 assert.equal(slimePool.length,12);
 assert.deepEqual(slimePool.filter(entry=>entry.rarity===1).map(entry=>entry.name),['スライム']);
 assert(slimePool.some(entry=>entry.name==='ラヴァスライム'&&entry.rarity===2));
 assert(!slimePool.some(entry=>['ショゴスタイプ','ショゴス'].includes(entry.name)));
 for(const [index,entry] of slimePool.filter(entry=>entry.rarity===2).entries()){
  const rolls=[0.85,(index+0.5)/11];
  const recruit=exploration.drawV39GachaTicketUnit({drawBox:slimeBox.id,tickets:1},units,()=>rolls.shift());
  assert.equal(recruit?.name,entry.name);
  assert.equal(recruit.gachaRarity,2);
  assert.equal(recruit.level,rules.V39_GACHA_UNIT_LEVEL);
  assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
 }
 assert.equal(rules.drawV39GachaUnits({...slimeBox,count:1,random:()=>0.8499})[0].name,'スライム');
 const undeadBox=exploration.V39_GACHA_EXPLORATION.drawBoxes.find(box=>box.id==='undead');
 const undeadPool=pools.get(undeadBox.id);
 const undeadGroups=[
  [1,0,['ゾンビ','スケルトン','ゴースト']],
  [2,0.8,['グール','ワイト','レヴナント','レイス','デュラハン']],
  [3,0.95,['バンシー','ガスト','リッチ','ドゥームゾンビ','ギャザード・グラッジ','蒼炎のデュラハン']]
 ];
 assert.equal(undeadPool.length,14);
 for(const [rarity,roll,names] of undeadGroups){
  const pool=undeadPool.filter(entry=>entry.rarity===rarity);
  assert.deepEqual(new Set(pool.map(entry=>entry.name)),new Set(names));
  for(const [index,entry] of pool.entries()){
   const rolls=[roll,(index+0.5)/pool.length];
   const recruit=exploration.drawV39GachaTicketUnit({drawBox:'undead',tickets:1},units,()=>rolls.shift());
   assert.equal(recruit?.name,entry.name);
   assert.equal(recruit.gachaRarity,rarity);
   assert.equal(recruit.level,rules.V39_GACHA_UNIT_LEVEL);
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
  }
 }
 for(const [roll,rarity] of [[0.7999,1],[0.9499,2],[0.9999,3]]){
  assert.equal(rules.drawV39GachaUnits({...undeadBox,count:1,random:()=>roll})[0].gachaRarity,rarity);
 }
 assert.equal(pools.get('beasts').filter(entry=>entry.rarity===1).length,12);
 assert.equal(pools.get('insects').filter(entry=>entry.rarity===1).length,8);
 assert(pools.get('insects').some(entry=>entry.name==='マンティス'));
 assert(pools.get('beasts').some(entry=>entry.name==='ホース'));
 assert(pools.get('beasts').some(entry=>entry.name==='アウルベア'&&entry.rarity===2));
 assert(!pools.get('insects').some(entry=>entry.name==='アウルベア'));
 assert(pools.get('insects').some(entry=>entry.name==='フェイズスパイダー'&&entry.rarity===2));
 assert(!pools.get('beasts').some(entry=>entry.name==='フェイズスパイダー'));
 assert.deepEqual(new Set(pools.get('spirits').map(entry=>entry.name)),new Set([
  'フレイムエレメンタル','フロストエレメンタル','ウォーターエレメンタル','エアエレメンタル',
  'アースエレメンタル','サンダーエレメンタル','ライトエレメンタル','ダークエレメンタル',
  'プラントエレメンタル','クリスタルエレメンタル','ポイズンエレメンタル','マグマエレメンタル',
  'サンドエレメンタル'
 ]));
 assert(pools.get('spirits').every(entry=>entry.rarity===3));
 for(const box of exploration.V39_GACHA_EXPLORATION.drawBoxes.filter(box=>box.advancedRate)){
  const pool=pools.get(box.id).filter(entry=>entry.rarity===2);
  assert(pool.some(entry=>entry.name==='フックホラー'));
  assert.equal(rules.drawV39GachaUnits({...box,count:1,random:()=>0.8499})[0].gachaRarity,1);
  for(const [index,entry] of pool.entries()){
   const rolls=[0.85,(index+0.5)/pool.length];
   const [recruit]=rules.drawV39GachaUnits({...box,count:1,random:()=>rolls.shift()});
   assert.equal(recruit.name,entry.name);
   assert.equal(recruit.gachaRarity,2);
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
  }
  console.log(`${box.id}: ${pool.length} ★2 candidates`);
 }
 const celestialBox=exploration.V39_GACHA_EXPLORATION.drawBoxes.find(box=>box.id==='celestials-demons');
 const celestialPool=pools.get(celestialBox.id);
 assert.equal(celestialPool.length,27);
 assert(celestialPool.some(entry=>entry.name==='ビホルダー'));
 assert(celestialPool.some(entry=>entry.name==='カズメ'));
 for(const [rarity,roll,minLevel,maxLevel] of [[2,0,1,10],[3,0.8,11,20],[4,0.95,21,Infinity]]){
  const pool=celestialPool.filter(entry=>entry.rarity===rarity);
  assert(pool.length);
  for(const [index,entry] of pool.entries()){
   const rolls=[roll,(index+0.5)/pool.length];
   const [recruit]=rules.drawV39GachaUnits({...celestialBox,count:1,random:()=>rolls.shift()});
   assert.equal(recruit.name,entry.name);
   assert.equal(recruit.gachaRarity,rarity);
   assert(recruit.level>=minLevel&&recruit.level<=maxLevel,entry.name);
   assert(recruit.derivedCharacter.ok&&recruit.hp>0,entry.name);
   assert.deepEqual(recruit.fusionGrowth.levelsByClass,entry.fusionGrowth.levelsByClass,entry.name);
  }
 }
 for(const [roll,rarity] of [[0.7999,2],[0.9499,3],[0.9999,4]]){
  assert.equal(rules.drawV39GachaUnits({...celestialBox,count:1,random:()=>roll})[0].gachaRarity,rarity);
 }
 const bicorn=celestialPool.find(entry=>entry.name==='バイコーン');
 assert.equal(bicorn.race,'ホース');
 assert(bicorn.fusionGrowth.levelsByClass.デヴィル>0);
 for(const box of exploration.V39_GACHA_EXPLORATION.drawBoxes){
  const pool=pools.get(box.id);
  assert(pool.length>0,box.id);
  const draft=rules.drawV39GachaUnits(box);
  assert.equal(draft.length,rules.V39_GACHA_DRAW_COUNT,box.id);
  for(const recruit of draft){
   assert.equal(recruit.level,recruit.fusionGrowth?.baseLevel??rules.V39_GACHA_UNIT_LEVEL,box.id);
   assert(pool.some(entry=>entry.race===recruit.race&&entry.rarity===recruit.gachaRarity),box.id);
  }
  const starting=exploration.normalizeV39GachaExploration(null,draft,'');
  assert(save.writeV39GachaSave({...progress,units:draft,exploration:{...starting,drawBox:box.id}}));
  const restored=save.readV39GachaSave();
  assert.equal(restored.exploration.starterConfirmed,false,'unconfirmed draw returns to its results');
  assert.equal(restored.exploration.drawBox,box.id);
  assert(save.writeV39GachaSave({...restored,exploration:{...restored.exploration,starterConfirmed:true}}));
  assert.equal(save.readV39GachaSave().exploration.starterConfirmed,true,'confirmation survives reload');
  assert.equal(save.readV39GachaSave().exploration.started,false,'confirmation does not start an expedition');
 }

 const ally=unit.buildV39UnitEntity({id:'winner',name:'ライオン',race:'ライオン',className:'ライオン',level:60,raceOnly:true,isNamed:false,unitType:'通常ユニット'});
 const rounds=rules.buildV39GachaBattleRounds();
 const testRoster=[ally,...units.slice(1)];
 let members=testRoster, selected=ally.id;
 progress={...progress,units:testRoster,selectedId:selected};
 for(let index=0;index<rounds.length;index++){
  let movementEvents=[],effectEvents=[];
  const presentation={onMovement:(side,path,destination,options)=>movementEvents.push({side,path,destination,options}),playEffect:request=>effectEvents.push(request)};
  let match=createV39GachaMatch(members,selected,rounds[index],()=>{},presentation);
  match.prepareStart();
  let resumed=false;
  for(let testTurn=0;testTurn<40&&match.faction(1).units.some(u=>u.hp>0);testTurn++){
   if(match.active(1).hp<=0){
     const reserve=match.faction(1).units.find(u=>u.hp>0&&match.swapPosition(1,u)!==null);
     assert(reserve);assert(match.swap(1,reserve.id));
   }
   const enemy=match.active(1);
   const attacks=match.chargeActions(0);
   for(const skill of attacks){
     const targets=match.chargeTargets(0,skill);
     const target=match.footprint(enemy).find(tile=>targets.has(tile.x+',0'));
     if(target){
       const planned=targets.get(target.x+',0'),before=match.active(0);
       movementEvents=[];effectEvents=[];
       if(match.charge(0,skill,target.x)){
        assert.equal(movementEvents.length,planned.step?1:0,'charge moves only when a step is needed');
        const request=effectEvents.find(event=>event.attacker?.id===before.id&&event.skillRow?.名前===skill.名前);
        assert(request,'charge emits its attack effect');
        assert.equal(request.motionAfterCharge,true,'attack motion must be resolved separately from travel');
        assert.equal(request.motionTravel,!!planned.step);
        assert.equal(request.attacker.x,planned.step?planned.step.x:before.x,'attack must use post-move position');
        if(planned.step){
         assert.equal(movementEvents[0].destination,planned.step.x);
         assert.equal(movementEvents[0].path[0],before.x);
         assert.equal(movementEvents[0].path.at(-1),planned.step.x);
         assert(movementEvents[0].options.charge,'use shared charge travel even with a skill override');
        }
        break;
       }
      }
   }
   if(!resumed){
    const checkpoint={match:match.snapshot(),openingPending:false,field:'平地',period:'夜',weather:'none',chargeUnits:[selected],history:['テストログ']};
    progress={...progress,battle:{roundIndex:index,members,selectedId:selected,rounds,checkpoint}};
    assert(save.writeV39GachaSave(progress));
    const fileRestored=save.parseV39GachaSave(save.serializeV39GachaSave(progress));
    assert.deepEqual(fileRestored.battle,JSON.parse(JSON.stringify(checkpoint&&progress.battle)));
    const restored=save.readV39GachaSave().battle;
    assert.equal(restored.roundIndex,index);
    match=createV39GachaMatch(restored.members,restored.selectedId,restored.rounds[index],()=>{},{...presentation,savedMatch:restored.checkpoint.match});
    assert.deepEqual(JSON.parse(JSON.stringify(match.snapshot())),JSON.parse(JSON.stringify(checkpoint.match)));
    match.prepareStart();
    assert.deepEqual(JSON.parse(JSON.stringify(match.snapshot())),JSON.parse(JSON.stringify(checkpoint.match)));
    resumed=true;
   }
   if(match.active(1).hp>0)match.opponentTurn();
   match.nextTurn();
   assert(match.active(0).hp>0, 'defeated');
  }
  assert(!match.faction(1).units.some(u=>u.hp>0), 'round '+(index+1)+' not cleared');
  console.log('round cleared',index+1,'turn',match.turn());
  members=rules.carryV39GachaRoster(members,match.faction(0).units);
 }
 const earned=rules.buildV39GachaClearReward(testRoster);
 progress={...progress,battle:null,units:[...testRoster,earned],pendingReward:earned.name};
 assert(save.writeV39GachaSave(progress));
 const pending=save.readV39GachaSave();
 assert.equal(pending.pendingReward,'ストーンゴーレム');
 assert(rules.getV39GachaClearRewardChoices(pending.mixedFusionSpecies.length).find(row=>row.id==='chaos').available);
 const rewards=rules.buildV39GachaClearRewardChoice(pending.units,'chaos',pending.mixedFusionSpecies.length);
 assert.equal(rewards.length,2);
 assert(save.writeV39GachaSave({...pending,units:[...pending.units,...rewards],pendingReward:''}));
 assert.equal(save.readV39GachaSave().units.length,9);
 assert.equal(save.readV39GachaSave().pendingReward,'');
 assert.equal(save.normalizeV39GachaSave({...pending,version:0}),null);
 assert.equal(save.normalizeV39GachaSave({...pending,units:[pending.units[0],pending.units[0]]}),null);
 console.log('Gacha draw, three checkpoint round trips and reward selection verified');
} finally {
 Math.random=originalRandom;
 await vite.close();
}
