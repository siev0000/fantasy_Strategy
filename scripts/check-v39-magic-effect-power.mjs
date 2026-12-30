import assert from 'node:assert/strict';
import {createServer} from 'vite';

const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]}});
globalThis.window={setTimeout(){},localStorage:{getItem:()=>null},dispatchEvent(){},addEventListener(){}};
globalThis.document={querySelector:()=>null,getElementById:()=>null,addEventListener(){}};
globalThis.HTMLElement=class {};
globalThis.localStorage=window.localStorage;
try{
  const power=await vite.ssrLoadModule('/src/lib/skill-power.js');
  const combat=await vite.ssrLoadModule('/src/lib/v39-combat-engine.js');
  const {applyV39SkillTriggerCombat}=await vite.ssrLoadModule('/src/lib/v39-skill-triggers.js');
  const {getV39EquipmentDisplayStats}=await vite.ssrLoadModule('/src/v39/ui/v39-equipment-display.js');
  const {normalizeV39EquipmentItem}=await vite.ssrLoadModule('/src/lib/v39-equipment-rules.js');
  const {skillData}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
  const actor={id:'caster',level:1,hp:100,status:{命中:200}};
  const target={id:'target',level:1,hp:500,ap:100,maxAp:100,status:{}};
  const state={enemies:[actor,target],timeline:{turnNumber:2}};
  const roll=(skillRow,attacker=actor)=>combat.computeAttackDamage({attacker,target,skillRow,state,random:()=>.01});
  const display=row=>power.formatV39SkillCombatValues(power.computeSkillScaledTriplet(row,actor));
  function cast(row,attacker=actor){
    const hit=roll(row,attacker);
    assert.equal(hit.hitResults[0].hit,true);
    const entries=[{targetId:target.id,beforeHp:target.hp,afterHp:target.hp-hit.total,hitResults:hit.hitResults}];
    return applyV39SkillTriggerCombat(state,state,attacker,row,entries).state.enemies[1];
  }
  const silence={魔法:50,効果:'沈黙',判定:'魔力'};
  const dispel={魔法:55,効果:'強化解除',判定:'魔力'};
  const mixed={...dispel,光:33};
  assert.equal(display(silence),'状50');
  assert.equal(display(dispel),'状55');
  assert.equal(display(mixed),'威33 状55');
  assert.equal(roll(silence).total,0);
  assert.equal(roll(dispel).total,0);
  assert.equal(cast(silence).controlStatuses.沈黙.value,50);
  assert.equal(cast(dispel).dispelRemainder,55);
  assert.equal(cast(mixed).dispelRemainder,55);
  assert.equal(roll(mixed).detail.damageType,'光');
  assert.equal(roll(mixed).total,roll({光:33,判定:'魔力'}).total);
  assert.equal(combat.resolveAttackPower(mixed,actor,{onlyDamageType:'魔法'}),0);
  assert.equal(combat.resolveAttackPower(mixed,actor,{onlyDamageType:'光'}),33);
  assert.equal(combat.resolveAttackPower({攻撃手段:'魔法',炎:48},actor),48);
  const mage={...actor,status:{...actor.status,魔力:40}};
  assert.equal(cast(silence,mage).controlStatuses.沈黙.value,70);
  assert.equal(cast(mixed,mage).dispelRemainder,77);
  assert.equal(combat.resolveV39SkillStatePower(mixed,mage),77);

  const skills=skillData.filter(row=>row.魔法>0);
  assert.ok(skills.length);
  for(const row of skills){
    const baseline={...row,魔法:0};
    assert.equal(combat.resolveAttackPower(row,actor),combat.resolveAttackPower(baseline,actor),row.名前);
    assert.equal(roll(row).total,roll(baseline).total,row.名前);
    assert.equal(power.resolveSkillBaseState(row)-power.resolveSkillBaseState(baseline),row.魔法,row.名前);
  }
  const sword={name:'剣',slot:'武器1'};
  const plain=combat.buildWeaponAttackRow(normalizeV39EquipmentItem(sword));
  for(const [name,魔法] of [['破魔Ⅰ',20],['破魔Ⅱ',40],['破魔Ⅲ',60]]){
    const item=normalizeV39EquipmentItem({...sword,enchantments:[name]});
    const row=combat.buildWeaponAttackRow(item);
    assert.equal(display(row),display(plain)+' 状'+魔法);
    assert.equal(roll(row).total,roll(plain).total);
    assert.equal(cast(row).dispelRemainder,魔法);
    assert.ok(getV39EquipmentDisplayStats(item).some(([key,n])=>key==='魔法効果'&&n===魔法));
  }
  console.log('PASS: effect-only magic, mixed damage, skill display, equipment and '+skills.length+' catalog skills');
}finally{await vite.close()}
