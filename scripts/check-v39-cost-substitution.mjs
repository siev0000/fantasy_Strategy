import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The repository root is CommonJS. This leaf module has no imports.
const source=readFileSync(new URL('../frontend/src/lib/v39-skill-counters.js',import.meta.url));
const {v39SkillCost, payV39SkillCost, payV39CombatCost, getV39SkillCounterBlock, applyV39SkillCounters,
  addV39Blood, clearV39Blood, advanceV39SkillCounters}=await import('data:text/javascript;base64,'+source.toString('base64'));
const passive=rule=>({source:{行動:'P',消費代替:rule}});
const actor={hp:21,skillCounters:{食事:{count:2}}};
const charged=addV39Blood(actor,3,1,true);
const unit={...charged,techniques:[passive('血_HP_5')]};
const skill={系統:'炎',HP消費:20};
const pay=(u,s=skill)=>payV39SkillCost(u,v39SkillCost(u,s));
assert.equal(pay(charged,{...skill,系統:'血',血代替:true}).hp,1);
assert.equal(pay(charged).skillCounters.血.count,3);
assert.equal(pay(unit).hp,16);
assert.equal(pay(unit).currentHp,16);
assert.equal(pay(unit).skillCounters.血,undefined);
assert.equal(pay(unit).skillCounters.食事.count,2);
assert.equal(pay(unit,{HP消費:12}).hp,19);
assert.equal(pay(unit,{HP消費:10}).skillCounters.血.count,1);
assert.equal(pay({...unit,skillCostPriority:'resource'}).hp,1);
assert.equal(pay({...unit,hp:11,bloodPaymentPriority:'hp'}).skillCounters.血.count,1);
assert.equal(pay({...unit,hp:5}).hp,5);
assert.ok(getV39SkillCounterBlock({...unit,hp:5},skill));
assert.equal(getV39SkillCounterBlock({...unit,hp:6},skill),'');
assert.equal(addV39Blood(charged,9,1).skillCounters.血.count,10);
const saved=advanceV39SkillCounters(JSON.parse(JSON.stringify(unit)),9,1);
assert.equal(saved.skillCounters.血.count,3);
assert.equal(clearV39Blood(saved).skillCounters.血,undefined);
assert.equal(pay(saved).hp,16);
const both={...skill,消費カウンター:'血_2',条件カウンター:'血_3'};
const paid=pay(unit,both);
assert.equal(paid.hp,6);
assert.equal(paid.skillCounters.血.count,2);
assert.equal(applyV39SkillCounters(paid,both,[],0,1,unit).skillCounters.血,undefined);
assert.ok(getV39SkillCounterBlock(unit,{...both,消費カウンター:'血_4'}));
const full=addV39Blood(unit,7,1);
const direct={消費カウンター:'血_2'};
assert.equal(addV39Blood(payV39CombatCost(full,direct,null),1,2).skillCounters.血.count,9);
assert.equal(payV39CombatCost(unit,both,v39SkillCost(unit,both)).skillCounters.血,undefined);
const mage={mp:8,st:6,techniques:[passive('魂_MP_10'),passive('怒り_ST_5')],
  skillCounters:{魂:{count:1},怒り:{count:2}}};
assert.deepEqual(pay(mage,{MP消費:18,ST消費:14}),{...mage,currentMp:0,mp:0,currentSt:2,st:2,skillCounters:{}});
assert.ok(getV39SkillCounterBlock(mage,{MP消費:19}));
assert.ok(getV39SkillCounterBlock({...unit,mp:0,techniques:[...unit.techniques,passive('血_MP_5')]},{HP消費:15,MP消費:5}));
for(const invalid of ['血_HP_0','血_HP_-5','血_AP_5','HP_血_5','血_HP_2.5']){
  assert.equal(pay({...unit,techniques:[passive(invalid)]}).hp,1);
}
assert.equal(pay({...unit,techniques:[{行動:'A',消費代替:'血_HP_5'}]}).hp,1);
assert.equal(unit.hp,21);
assert.equal(skill.HP消費,20);
console.log('counter substitution: OK');
