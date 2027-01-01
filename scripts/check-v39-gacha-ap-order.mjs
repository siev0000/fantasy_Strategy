import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
try{
  const {createV39GachaMatch}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
  const {usesGachaApOrder}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-ap-order.js');
  const {serializeV39GachaSave,parseV39GachaSave}=await vite.ssrLoadModule('/src/lib/v39-gacha-save.js');
  assert.equal(usesGachaApOrder(),true);
  assert.equal(usesGachaApOrder({apOrder:false}),false);
  assert.equal(usesGachaApOrder({duel:{}}),false);
  const {buildV39UnitEntity}=await vite.ssrLoadModule('/src/lib/v39-unit-creation-rules.js');
  const build=id=>buildV39UnitEntity({id,race:'ウルフ',className:'ウルフ',raceOnly:true,level:10,isNamed:false});
  function battle(options={},allies=['a'],enemies=['b']){
    const match=createV39GachaMatch(allies.map(build),allies[0],enemies.map(build),()=>{},{...options,apOrder:usesGachaApOrder(options)});
    Object.assign(match.active(0).status,{速度:1,移動:1});
    Object.assign(match.active(1).status,{速度:300,移動:300});
    match.prepareStart();
    return match;
  }
  const ap=(unit,value)=>Object.assign(unit,{ap:value,currentAp:value,actionPoint:value});
  const end=(match,remaining)=>{
    ap(match.active(match.apActor.side),remaining);
    match.nextTurn();
    return match.apActor.id;
  };
  function store(match,multiBattle=false){
    const members=match.faction(0).units;
    const selectedId=members[0].id;
    return serializeV39GachaSave({units:members,selectedId,mixedFusionSpecies:[],
      battle:{members,selectedId,rounds:[match.faction(1).units],roundIndex:0,multiBattle,checkpoint:{match:match.snapshot()}}});
  }
  function resume(match,multiBattle=false){
    const {battle:saved}=parseV39GachaSave(store(match,multiBattle),{throwOnError:true});
    const {members,selectedId,rounds,checkpoint}=saved;
    const apOrder=usesGachaApOrder({checkpoint});
    assert.equal(apOrder,!!match.apActor);
    const loaded=createV39GachaMatch(members,selectedId,rounds[0],()=>{},{multiBattle,apOrder,savedMatch:checkpoint.match});
    loaded.prepareStart();
    assert.deepEqual(loaded.apActor,match.apActor);
    assert.deepEqual(loaded.apQueue(true),match.apQueue(true));
    assert.equal(loaded.turn(),match.turn());
    assert.equal(loaded.elapsedAp,match.elapsedAp);
    return loaded;
  }
  const match=battle();
  assert.equal(match.apActor.id,'a');
  assert.equal(end(match,70),'b');
  assert.equal(end(match,40),'a');
  assert.equal(match.active(1).ap,70);
  assert.equal(end(match,80),'a');
  assert.equal(match.active(1).ap,90);
  assert.equal(end(match,70),'b');
  assert.equal(match.active(0).ap,80);
  assert.equal(match.elapsedAp,60);
  // Simultaneous recovery keeps the earlier actor first.
  assert.equal(end(match,80),'a');
  assert.equal(end(match,80),'b');
  assert.equal(end(match,80),'a');
  assert.equal(match.turn(),2);
  assert.equal(match.elapsedAp,0);

  const multi=battle({multiBattle:true},['a','c','e'],['b','d','f']);
  assert.equal(multi.apActor.id,'a');
  assert(multi.selectUnit(0,'c'));
  assert(!multi.isApActor(0));
  assert(!multi.move(0,multi.active(0).x+1));
  multi.selectUnit(0,'a');
  for(const id of ['b','c','d','e','f','a'])assert.equal(end(multi,30),id);
  assert.equal(multi.elapsedAp,70);
  ap(multi.active(0),44);
  multi.selectUnit(0,'c'); // inspecting an ally must not transfer the turn
  const restored=resume(resume(multi,true),true);
  assert.equal(restored.apActor.id,'a');
  assert.equal(restored.faction(0).units.find(u=>u.id==='a').ap,44);
  for(const game of [multi,restored]){
    game.selectUnit(0,'a');
    for(const id of ['b','c','d','e','f','a'])assert.equal(end(game,44),id);
    assert.equal(game.elapsedAp,26);
    assert.equal(game.turn(),2);
  }
  const invalid=JSON.parse(store(restored,true));
  invalid.battle.checkpoint.match.apOrder.actor.id='unknown';
  assert.equal(parseV39GachaSave(JSON.stringify(invalid)),null);
  const repeat=battle();
  assert.equal(end(repeat,60),'b');
  assert.equal(end(repeat,90),'b');
  assert.equal(end(repeat,80),'b');
  assert.equal(end(repeat,80),'a');
  assert.equal(end(resume(repeat),90),'b','same tie priority after resume');
  assert.equal(end(repeat,90),'b','enemy acted earlier and ties at 50');
  const idle=battle();
  assert.deepEqual(idle.apQueue(true).map(({id,wait})=>[id,wait]),[['b',0],['a',10]]);
  assert.equal(end(idle,100),'b');
  assert.equal(idle.active(0).ap,90);
  assert.equal(end(idle,100),'a');
  assert.equal(idle.elapsedAp,10);
  assert.equal(end(resume(idle),100),'b');
  const concurrent=battle({multiBattle:true},['a','c'],['b','d']);
  const ct=()=>concurrent.faction(0).combatRuntime.cooldownsByUnitId;
  concurrent.faction(0).combatRuntime.cooldownsByUnitId={a:{test:3},c:{test:3}};
  for(const id of ['b','c','d','a'])assert.equal(end(concurrent,0),id);
  assert.equal(ct().a.test,3);
  assert.equal(ct().c.test,3);
  assert.equal(end(concurrent,0),'b');
  assert.equal(end(concurrent,0),'c');
  assert.equal(ct().c.test,2);
  assert.equal(ct().a.test,3);
  const ai=battle({multiBattle:true},['a','c','e'],['b','d','f']);
  assert.equal(end(ai,40),'b');
  assert(ai.opponentTurn());
  assert(ai.active(1).ap<100);
  assert(!resume(ai,true).opponentTurn(),'AI must not act twice on the same turn');
  assert.deepEqual(ai.deployed(1).slice(1).map(unit=>unit.ap),[100,100]);
  assert(!ai.opponentTurn());
  ai.nextTurn();
  assert.equal(ai.apActor.id,'c');
  assert.equal(end(ai,50),'d');
  assert(ai.opponentTurn());
  assert.equal(ai.deployed(1)[2].ap,100);
  const reserve=battle({},['a','c']);
  assert(reserve.swap(0,'c'));
  assert(!reserve.isApActor(0));
  reserve.nextTurn();
  assert.equal(reserve.active(0).id,'c');
  assert.equal(reserve.faction(0).units[0].ap,60);
  const fallen=battle({},['a','c']);
  assert.equal(end(fallen,0),'b');
  Object.assign(fallen.active(0),{hp:0,currentHp:0});
  assert.equal(end(fallen,30),'c');
  const debt=battle();
  end(debt,0);
  debt.active(0).apDamageDebt=20;
  const debtResume=resume(debt);
  assert.equal(end(debtResume,0),'b');
  assert.equal(debtResume.active(0).ap,80);
  assert.equal(end(debt,0),'b');
  assert.equal(debt.active(0).ap,80);
  assert.equal(end(debt,0),'a');
  assert.equal(debt.active(1).ap,20);

  const cast=battle();
  const runtime=()=>cast.faction(0).combatRuntime;
  runtime().cooldownsByUnitId={a:{test:3}};
  runtime().pendingActionsByUnitId={a:{startedTurn:1,resolvesAtTurn:3,aimAfterCast:true,skillRow:{判定:'魔力'}}};
  cast.map.gachaWeather={expiresAtTurn:2};
  assert.equal(end(cast,70),'b');
  assert.equal(runtime().cooldownsByUnitId.a.test,3);
  assert.equal(end(cast,0),'a');
  assert.equal(runtime().cooldownsByUnitId.a.test,2);
  assert.equal(runtime().pendingActionsByUnitId.a.resolvesAtTurn,2);
  assert.equal(end(cast,70),'a');
  assert.equal(runtime().pendingActionsByUnitId.a.resolvesAtTurn,1);
  assert(cast.map.gachaWeather);
  const savedCast=resume(cast);
  assert.equal(savedCast.faction(0).combatRuntime.pendingActionsByUnitId.a.resolvesAtTurn,1);
  assert.deepEqual(savedCast.faction(0).combatRuntime.cooldownsByUnitId,runtime().cooldownsByUnitId);
  assert.equal(end(savedCast,0),'b');
  assert.equal(savedCast.map.gachaWeather,undefined);
  assert.equal(end(cast,0),'b');
  assert.equal(cast.turn(),2);
  assert.equal(cast.active(0).ap,40);
  assert.equal(cast.map.gachaWeather,undefined);
  assert.equal(runtime().pendingActionsByUnitId.a.resolvesAtTurn,2);

  const carry=battle();
  carry.faction(0).combatRuntime.pendingActionsByUnitId={a:{startedTurn:1,resolvesAtTurn:2,
    apRemaining:30,apPaid:false,aimAfterCast:true,skillRow:{判定:'魔力'}}};
  assert.equal(end(carry,0),'b');
  assert.equal(end(carry,0),'a');
  assert.equal(carry.active(0).ap,70);
  assert.equal(carry.faction(0).combatRuntime.pendingActionsByUnitId.a.apRemaining,0);

  const original=battle({apOrder:false});
  assert.equal(original.apActor,undefined);
  ap(original.active(0),20);
  assert.ok(!('apOrder' in original.snapshot()));
  assert.equal(resume(original).active(0).ap,20);
  original.nextTurn();
  assert.equal(original.active(0).ap,100);
  assert.equal(original.turn(),2);
  console.log('Summon AP order checks passed');
}finally{
  await vite.close();
}
