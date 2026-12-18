import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
try{
  const {resolveV39ChargePlan}=await vite.ssrLoadModule('/src/lib/v39-charge-rules.js');
  const {createV39GachaMatch}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
  const {buildV39UnitEntity}=await vite.ssrLoadModule('/src/lib/v39-unit-creation-rules.js');
  const {computeAttackDamage}=await vite.ssrLoadModule('/src/lib/v39-combat-engine.js');
  const row={名前:'検証突撃',行動:'A',攻撃手段:'肉体',攻撃タイプ:'独立',対象:'敵',
    判定:'攻撃',打撃:100,AP消費:20,射程:1,攻撃回数:2,効果:'突撃'};
  function matchAt(left,right,ap=100){
    const build=id=>buildV39UnitEntity({id,race:'ウルフ',className:'ウルフ',raceOnly:true,level:10,isNamed:false});
    const a=build('a'),b=build('b');
    for(const unit of [a,b])unit.techniques=[{source:row,name:row.名前}];
    const match=createV39GachaMatch([a],'a',b,()=>{});
    for(const [side,x] of [left,right].entries()){
      const unit=match.active(side);
      Object.assign(unit,{x,position:[x,0],ap,currentAp:ap,actionPoint:ap});
      unit.status.移動=100;
    }
    return match;
  }
  const attackRow=(match,side=0)=>match.actions(side).find(skill=>skill.名前===row.名前);
  for(const [distance,bonus] of [[0,0],[1,8.75],[4,35],[6,35]]){
    assert.equal(resolveV39ChargePlan(row,distance).powerPercent,bonus);
    const enemyTile=distance+2;
    const match=matchAt(1,enemyTile);
    const skill=attackRow(match);
    const plan=match.chargeTargets(0,skill).get(enemyTile+',0');
    assert(plan);
    assert.equal(plan.charge.distance,distance);
    assert.equal(plan.charge.powerPercent,bonus);
    assert.equal(plan.charge.evasionPercent,20);
    const ap=match.active(0).ap;
    assert(match.attack(0,skill,enemyTile));
    assert.equal(match.active(0).ap,ap-(plan.step?.cost??0)-20);
    assert.equal(match.active(0).gachaChargeEvasion.percent,20);
    const params={attacker:match.active(1),target:match.active(0),skillRow:row,state:match.state,mapData:match.map,random:()=>.5};
    const penalized=computeAttackDamage(params);
    const normal=computeAttackDamage({...params,target:{...params.target,gachaChargeEvasion:null}});
    assert(Math.abs(penalized.detail.evasion/normal.detail.evasion-.8)<1e-9);
    match.nextTurn();
    assert(!match.active(0).gachaChargeEvasion);
  }
  const match=matchAt(2,4);
  const params={attacker:match.active(0),target:match.active(1),state:match.state,mapData:match.map,random:()=>0};
  const normal=computeAttackDamage({...params,skillRow:row});
  const boosted=computeAttackDamage({...params,skillRow:{...row,gachaChargePowerMultiplier:1.0875}});
  assert(Math.abs(boosted.detail.power/normal.detail.power-1.0875)<1e-8);
  assert.equal(boosted.hitResults.length,2);
  const low=matchAt(2,4,20);
  assert.equal(low.chargeTargets(0,attackRow(low)).size,0);
  assert(!low.attack(0,attackRow(low),4));
  assert.equal(low.active(0).ap,20);
  const ai=matchAt(4,2);
  assert(ai.opponentTurn());
  assert.equal(ai.active(1).gachaChargeEvasion?.percent,20);
  console.log('PASS: charge distance 0/1/4/6, AP, evasion/expiry, multiple hits and AI');
}finally{
  await vite.close();
}
