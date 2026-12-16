import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
try {
  const [periodic,triggers,combat,creation,battle,detail]=await Promise.all([
    '/src/lib/v39-periodic-status.js','/src/lib/v39-skill-triggers.js','/src/lib/v39-combat-engine.js',
    '/src/lib/v39-unit-creation-rules.js','/src/v39/combat/v39-gacha-match.js',
    '/src/v39/unit/v39-unit-detail.js'
  ].map(path=>vite.ssrLoadModule(path)));
  const {addV39PeriodicStatus}=periodic;
  const recruit=(id,race)=>creation.buildV39UnitEntity({id,name:race,race,className:race,level:10,raceOnly:true,isNamed:false});
  const ally=recruit('ally','ウルフ'),enemy=recruit('enemy','ウルフ');
  const dose={名前:'毒検証',行動:'A',毒:120,効果時間:3,効果:'必中',対象:'敵'};
  const state={timeline:{turnNumber:1},activeWorldId:'surface',players:[{id:'ally-p',factionState:{units:[ally]}}],
    enemies:[{...enemy,resistances:{毒耐性:100}}]};
  const target=state.enemies[0];
  assert.equal(combat.resolveV39HarmfulEffectPower(ally,target,dose,120,'毒'),0);
  const hit=combat.computeAttackDamage({attacker:ally,target,skillRow:dose,random:()=>0});
  const result=triggers.applyV39SkillTriggerCombat(state,state,ally,dose,[{...hit,targetId:target.id,beforeHp:target.hp,afterHp:target.hp}],{random:()=>0});
  assert(!result.state.enemies[0].periodicDamage?.length);

  const stacked=addV39PeriodicStatus(addV39PeriodicStatus({...enemy,resistances:{}},'毒',21,2,1),'毒',39,3,1);
  const tick=triggers.advanceV39SkillTriggerTurn({...state,enemies:[stacked]},2);
  assert.equal(tick.state.enemies[0].hp,stacked.hp-20);
  assert.match(detail.renderV39UnitConditions(stacked),/次回 約20ダメージ/);
  const immune={...stacked,resistances:{毒耐性:100}};
  const immuneTick=triggers.advanceV39SkillTriggerTurn({...state,enemies:[immune]},2);
  assert.equal(immuneTick.state.enemies[0].hp,immune.hp);
  assert.match(detail.renderV39UnitConditions(immune),/次回 約0ダメージ/);

  const slime=recruit('slime','スライム');
  assert.equal(slime.status.再生,25);
  const wounded={...slime,hp:50,currentHp:50,lastCombatTurn:1};
  const match=battle.createV39GachaMatch([wounded],wounded.id,immune,()=>{});
  Object.assign(match.active(1),{lastCombatTurn:1});
  match.nextTurn();
  assert.equal(match.active(0).hp,50);
  assert.equal(match.active(0).regenerationRemainder,25);
  for(const [rate,gains] of [[0,[0,0,0]],[10,[0,0,1]],[15,[0,1,0,1]],[20,[0,1,1]],[30,[1,1,1]],[100,[3,3,4]]]){
    const actor=match.active(0);
    Object.assign(actor,{hp:50,currentHp:50,regenerationRemainder:0});
    actor.status.再生=rate;
    for(const gain of gains){
      const before=match.active(0).hp;
      match.nextTurn();
      assert.equal(match.active(0).hp,before+gain,String(rate));
    }
  }
  assert.equal(match.active(1).hp,immune.hp);
  const save=await vite.ssrLoadModule('/src/lib/v39-gacha-save.js');
  const saved={...wounded,regenerationRemainder:15};
  const [restored]=save.parseV39GachaSave(save.serializeV39GachaSave({units:[saved],selectedId:saved.id,mixedFusionSpecies:[]})).units;
  assert.equal(restored.regenerationRemainder,15);
  const full=match.active(0);
  Object.assign(full,{hp:full.maxHp,currentHp:full.maxHp,regenerationRemainder:15});
  full.status.再生=10;
  match.nextTurn();
  assert.equal(match.active(0).regenerationRemainder,15);
  Object.assign(match.active(0),{hp:50,currentHp:50});
  match.active(0).status.再生=15;
  match.nextTurn();
  assert.equal(match.active(0).hp,51);
  const dead=triggers.advanceV39SkillTriggerTurn({...state,enemies:[],
    players:[{id:'slime-p',factionState:{units:[addV39PeriodicStatus({...slime,hp:1,currentHp:1,regenerationRemainder:20,
      resistances:{},status:{...slime.status,毒耐性:0}},'毒',30,2,1)]}}]},2);
  assert.equal(dead.state.players[0].factionState.units[0].hp,0);
  assert.equal(dead.state.players[0].factionState.units[0].regenerationRemainder,0);
  console.log('Poison damage, immunity, status display and turn regeneration verified');
} finally {
  await vite.close();
}
