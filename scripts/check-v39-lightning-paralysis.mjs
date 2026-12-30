import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]}});
globalThis.window={setTimeout(){},localStorage:{getItem:()=>null},dispatchEvent(){},addEventListener(){}};
globalThis.document={querySelector:()=>null,getElementById:()=>null,addEventListener(){}};
globalThis.HTMLElement=class {};
globalThis.localStorage=window.localStorage;
try{
  const {computeSkillScaledTriplet}=await vite.ssrLoadModule('/src/lib/skill-power.js');
  const {applyV39ControlTurnAp}=await vite.ssrLoadModule('/src/lib/v39-control-status.js');
  const {applyV39SkillTriggerCombat,advanceV39SkillTriggerTurn}=await vite.ssrLoadModule('/src/lib/v39-skill-triggers.js');
  const actor={id:'caster',hp:100,status:{}};
  const target={id:'target',hp:100,ap:100,maxAp:100,status:{}};
  const state={enemies:[actor,target],timeline:{turnNumber:3}};
  function apply(row,hit=true){
    const entries=[{targetId:target.id,beforeHp:100,afterHp:100,hitResults:[{hit,damage:0}]}];
    return applyV39SkillTriggerCombat(state,state,actor,row,entries).state.enemies[1];
  }
  const contact=apply({攻撃手段:"魔法",名前:"放電接触",雷:50,効果:"感電"});
  assert.equal(contact.controlStatuses.感電.value,50);
  assert.equal(contact.ap,100);
  for(const [雷,base] of [[75,19],[84,21],[10,3],[9,2]]){
    const row={攻撃手段:'魔法',雷,効果:'麻痺',判定:'魔力'};
    const hit=apply(row);
    assert.equal(hit.numericStatuses.麻痺,base);
    assert.equal(hit.ap,100-base);
    assert.equal(applyV39ControlTurnAp({...hit,ap:100},4,{restored:true}).ap,100-base);
    assert.equal(hit.controlStatuses?.感電,undefined);
    assert.equal(apply(row,false).numericStatuses?.麻痺,undefined);
    const displayed=computeSkillScaledTriplet(row,{魔力:100});
    assert.equal(displayed.power,雷*2);
    assert.equal(displayed.state,base*2);
  }
  assert.equal(apply({雷:75,麻痺:19}).numericStatuses?.麻痺,undefined);
  assert.equal(apply({雷:75,効果:'感電'}).numericStatuses?.麻痺,undefined);
  assert.equal(apply({雷:75,効果:'麻痺/感電'}).numericStatuses.麻痺,19);
  assert.equal(apply({毒:10,呪い:20,効果:'麻痺'}).numericStatuses.麻痺,30);
  const mixed=apply({雷:75,毒:10,呪い:20,効果:'麻痺'});
  assert.equal(mixed.numericStatuses.麻痺,49);
  assert.equal(mixed.periodicDamage,undefined);
  // 雷火 uses the lightning value before magic scaling. No extra damage on the hit turn.
  const {isV39SupportSkill,resolveAttackPower}=await vite.ssrLoadModule('/src/lib/v39-combat-engine.js');
  const fire={名前:'雷火',行動:'A',攻撃手段:'魔法',特殊:'攻撃',対象:'敵',範囲:'単体',射程:20,雷:30,効果:'燃焼',効果時間:'3t',判定:'魔力'};
  assert.equal(isV39SupportSkill(fire,actor),false);
  assert.equal(resolveAttackPower(fire,actor),30);
  for(const [雷,base] of [[30,9],[35,11],[34,10]]){
    const row={...fire,雷};
    const display=computeSkillScaledTriplet(row,{魔力:100});
    assert.equal(display.state,base*2);
    assert.equal(display.power,雷*2);
    assert.equal(apply(row).periodicDamage[0].value,base);
  }
  assert.equal(apply(fire,false).periodicDamage,undefined);
  assert.equal(apply({...fire,効果:''}).periodicDamage,undefined);
  assert.equal(apply({...fire,名前:'放電'}).periodicDamage,undefined);
  assert.equal(apply({...fire,名前:'炎魔法',炎:40}).periodicDamage[0].value,40);
  assert.equal(apply({...fire,名前:'炎魔法',炎:40,燃焼:17}).periodicDamage[0].value,17);
  const burning=apply(fire);
  assert.equal(burning.controlStatuses?.感電,undefined);
  let next={...state,players:[],enemies:[actor,burning]};
  for(const [turn,hp] of [[3,100],[4,91],[4,91],[5,82],[6,73],[7,73]]){
    next=advanceV39SkillTriggerTurn(next,turn).state;
    assert.equal(next.enemies[1].hp,hp);
  }
  assert.deepEqual(next.enemies[1].periodicDamage,[]);
  console.log('Lightning burn, paralysis, rounding, hit checks, AP, display and mixed sources passed');
}finally{await vite.close()}
