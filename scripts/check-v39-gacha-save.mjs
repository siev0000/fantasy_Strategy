import assert from 'node:assert/strict';
import {createServer} from 'vite';
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage={data:new Map(),getItem(key){return this.data.get(key)??null},setItem(key,v){this.data.set(key,v)}};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const originalRandom=Math.random;
let randomSeed=20261205;
Math.random=()=>{randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0;return randomSeed/4294967296;};
try {
 const [matchModule,rules,save,unit,exploration]=await Promise.all(['/src/v39/combat/v39-gacha-match.js','/src/lib/v39-gacha-rules.js','/src/lib/v39-gacha-save.js','/src/lib/v39-unit-creation-rules.js','/src/lib/v39-gacha-exploration.js'].map(path=>vite.ssrLoadModule(path)));
 const {createV39GachaMatch}=matchModule;
 const units=rules.drawV39GachaUnits({random:()=>0.1});
 assert.equal(units.length,6);
 let progress={units,selectedId:units[0].id,mixedFusionSpecies:['ベア','ウルフ','ホーク','スライム'],battle:null,pendingReward:''};
 assert(save.writeV39GachaSave(progress));
 assert.deepEqual(save.readV39GachaSave().units.map(unit=>unit.id),units.map(unit=>unit.id));
 assert.equal(save.readV39GachaSave().exploration.starterConfirmed,true,'legacy roster opens the base');
 for(const box of exploration.V39_GACHA_EXPLORATION.drawBoxes){
  const pool=rules.getV39GachaPoolEntries(box.rarities);
  assert(pool.length>0,box.id);
  const draft=rules.drawV39GachaUnits({rarities:box.rarities});
  assert.equal(draft.length,rules.V39_GACHA_DRAW_COUNT,box.id);
  for(const recruit of draft){
   assert.equal(recruit.level,rules.V39_GACHA_UNIT_LEVEL,box.id);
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
  let match=createV39GachaMatch(members,selected,rounds[index],()=>{});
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
     if(target&&match.charge(0,skill,target.x))break;
   }
   if(!resumed){
    const checkpoint={match:match.snapshot(),openingPending:false,field:'平地',period:'夜',weather:'none',chargeUnits:[selected],history:['テストログ']};
    progress={...progress,battle:{roundIndex:index,members,selectedId:selected,rounds,checkpoint}};
    assert(save.writeV39GachaSave(progress));
    const restored=save.readV39GachaSave().battle;
    assert.equal(restored.roundIndex,index);
    match=createV39GachaMatch(restored.members,restored.selectedId,restored.rounds[index],()=>{},{savedMatch:restored.checkpoint.match});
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
