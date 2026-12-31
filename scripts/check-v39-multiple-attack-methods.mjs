import assert from "node:assert/strict";
import {createServer} from "vite";

const server=await createServer({
  root:"frontend",configFile:false,appType:"custom",logLevel:"error",
  server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}
});
try {
  globalThis.window={addEventListener(){}};
  const load=name=>server.ssrLoadModule("/src/lib/v39-"+name+".js");
  const {matchesAttackMethod,attackMethods,isV39Shot}=await load("attack-methods");
  const {applyV39PassiveCombatSkills,resolveAttackApCost,canTriggerMeleeCounter,resolveV39HarmfulEffectDefense}=await load("combat-engine");
  const {getV39MagicSkillRows}=await load("magic-skill-list");
  const {isV39CastingMagic}=await load("casting-rules");
  const {getV39ActionBlock}=await load("control-status");
  const {matchingPreparations}=await load("attack-preparation");
  const {resolveV39PassiveContext}=await load("passive-rules");
  const {resolveV39BreathArea}=await load("breath-rules");
  const attacker={hp:100,equipment:[{magicAp:7}],techniques:[],status:{},skillLevels:{}};
  const silenced={...attacker,controlStatuses:{沈黙:{expiresAtTurn:3}}};
  const spell={名前:"言霊・縛",系統:"言霊",行動:"A",攻撃タイプ:"魔法",判定:"精神",
    攻撃手段:"魔法/声",対象:"敵",Rank:4,AP消費:60,MP消費:13,拘束:100};
  const filters=["魔法","声","魔法/声","眼"].map(攻撃手段=>({名前:攻撃手段,攻撃手段,行動:"P",命中:5}));
  assert.deepEqual(attackMethods("魔法/声／魔法"),["魔法","声"]);
  for(const 攻撃手段 of ["魔法/声","声/魔法","声／魔法/声"]){
    const row={...spell,攻撃手段};
    for(const filter of ["魔法","声","声/魔法","眼/声"]) assert(matchesAttackMethod(filter,row));
    assert(!matchesAttackMethod("魔",row));
    assert(!matchesAttackMethod("眼",row));
    assert(isV39CastingMagic(row));
    assert.deepEqual(getV39MagicSkillRows({school:"言霊"},[row]),[row]);
    assert.equal(getV39ActionBlock(silenced,1,"skill",row),"沈黙");
    assert.equal(resolveAttackApCost(row,attacker),67);
    assert.equal(applyV39PassiveCombatSkills(attacker,{...row,攻撃回数:1}).skillRow.攻撃回数,1);
    const discount={名前:"共通軽減",行動:"P",攻撃手段:"魔法/声",AP消費:-5};
    assert.equal(resolveAttackApCost(row,{...attacker,techniques:[discount]}),62);
    assert.equal(canTriggerMeleeCounter(row,attacker),false);
    assert.equal(resolveV39HarmfulEffectDefense(row,"拘束").resistanceKey,"魔法軽減");
    const passive=resolveV39PassiveContext({...attacker,techniques:filters},row);
    assert.deepEqual(passive.rows.map(p=>p.名前),["魔法","声","魔法/声"]);
    const prepared=matchingPreparations({...attacker,attackPreparations:filters},row,null,null);
    assert.deepEqual(prepared.map(p=>p.名前),["魔法","声","魔法/声"]);
  }
  assert.equal(resolveV39HarmfulEffectDefense({攻撃手段:"声",判定:"魔力"},"拘束").resistanceKey,"魔法軽減");
  assert.equal(resolveV39HarmfulEffectDefense({攻撃手段:"声",判定:"精神"},"拘束").resistanceKey,"物理軽減");
  assert.equal(resolveAttackApCost({...spell,攻撃タイプ:"独立"},attacker),60);
  assert.equal(resolveAttackApCost({...spell,攻撃手段:"魔法"},attacker),67);
  assert.equal(getV39ActionBlock(silenced,1,"skill",{...spell,攻撃手段:"声",判定:"魔力"}),"沈黙");
  assert(!matchesAttackMethod("魔法",{攻撃手段:"声"}));
  assert(!matchesAttackMethod("声",{攻撃手段:"魔法"}));
  assert(matchesAttackMethod("肉体",{攻撃手段:"爪/牙"}));
  assert(matchesAttackMethod("射撃",{攻撃手段:"魔法/弓"}));
  assert(isV39Shot({攻撃手段:"声/銃器"}));
  assert.equal(resolveV39BreathArea({攻撃手段:"魔法/吐息",範囲:"直線"}),"line");
  const unarmed=applyV39PassiveCombatSkills({...attacker,techniques:[{名前:"無刀",行動:"P"}]},
    {...spell,攻撃手段:"魔法/武器"}).skillRow;
  assert.equal(unarmed.攻撃手段,"魔法/素手");
  assert.equal(getV39ActionBlock(silenced,1,"skill",unarmed),"沈黙");
  console.log("Multiple attack methods OK");
} finally {
  await server.close();
}
