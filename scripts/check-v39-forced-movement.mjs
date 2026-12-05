import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync,readdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
process.on('uncaughtException',error=>{console.error(String(error.stack||error.message).replace(/data:text\/javascript;base64,[A-Za-z0-9+/=]+/g,'[bundle]').slice(0,1200));process.exit(1);});
const bundle=await build({stdin:{contents:`export * from './frontend/src/lib/v39-forced-movement.js';export * from './frontend/src/lib/v39-skill-forced-movement.js';export * from './frontend/src/lib/v39-disaster-knockback.js';export * from './frontend/src/lib/hex-grid.js';export * from './frontend/src/lib/v39-unit-footprint.js';export {resolveV39FootprintStepCost} from './frontend/src/lib/v39-terrain-traversal.js';export {reconcileV39Casting} from './frontend/src/lib/v39-casting-rules.js';export {createV39CombatRuntime} from './frontend/src/v39/combat/v39-combat.js';export {resolveV39CurrentUnitAbilities} from './frontend/src/lib/v39-current-unit-abilities.js';`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.url':'"file:///test/combat.js"'},plugins:[{name:'registry',setup(builder){builder.onLoad({filter:/game-data-registry\.js$/},args=>{
  const dir=resolve('data/source/export/json');const modules=Object.fromEntries(readdirSync(dir).filter(n=>n.endsWith('.json')).map(n=>[`../../../data/source/export/json/${n}`,JSON.parse(readFileSync(`${dir}/${n}`,'utf8'))]));
  return {contents:readFileSync(args.path,'utf8').replace(/import\.meta\.glob\([^;]+\);/,`${JSON.stringify(modules)};`),resolveDir:dirname(args.path),loader:'js'};
});}}]});
globalThis.window={addEventListener(){},setTimeout:()=>0,clearTimeout(){}};
globalThis.document={addEventListener(){},getElementById:()=>null,querySelector:()=>null};
globalThis.HTMLElement=class{};
const warn=console.warn;let m;try{console.warn=()=>{};m=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);}finally{console.warn=warn;}
m={...m,...m.createV39CombatRuntime(window,document)};
const map={w:20,h:20,grid:Array.from({length:20},()=>Array(20).fill('平地')),heightLevelMap:[],specialMap:[],terrainDamage:{}};
const unit=(id,x,y)=>({id,name:id,x,y,position:[x,y],worldId:'surface',hp:1000,currentHp:1000,maxHp:1000,level:10,ap:80,currentAp:80,status:{HP:1000,攻撃:100,魔力:100,防御:0,怯み耐性:0},techniques:[]});
const caster=unit('caster',4,8),target=unit('target',8,8),world={activePlayerId:'p',activeWorldId:'surface',timeline:{turnNumber:1},players:[{id:'p',factionState:{units:[caster]}}],enemies:[target],neutralVillages:[]};
const req={power:140,origin:caster,targetIds:['target'],source:'test'};
const outward=m.applyV39ForcedMovement(world,map,[req],()=>.5);assert.deepEqual(outward.enemies[0].position,[11,8]);
const inward=m.applyV39ForcedMovement(world,map,[{...req,direction:'toward'}],()=>.5);assert.deepEqual(inward.enemies[0].position,[5,8]);
const shortPull=m.applyV39ForcedMovement(world,map,[{...req,origin:{x:6,y:8},direction:'toward'}],()=>.5);assert.deepEqual(shortPull.enemies[0].position,[6,8],'inward movement never overshoots its origin');
const headings=new Set();
for(let i=0;i<6;i++){
  const roll=()=>i/6+.01;
  const path=m.resolveV39ForcedMovementPath(map,target,{...req,origin:target,direction:'away'},1,roll);
  headings.add(`${path[0].x},${path[0].y}`);
  assert.deepEqual(path,m.resolveV39ForcedMovementPath(map,target,{...req,direction:'random'},1,roll));
}
assert.equal(headings.size,6,'center/random modes can choose all six hex directions');
const skill={名前:'押し出す',効果:'吹き飛ばし',体幹:65,判定:'魔力'};
assert.equal(m.resolveV39SkillForcedMovement(skill,caster,map).power,130);
const hit=[{targetId:'target',total:0,hitCount:1,hitResults:[{hit:true,damage:0}]}];
const pushed=m.applyV39SkillForcedMovement(world,map,caster,skill,hit,()=>.5);
assert.deepEqual(pushed.enemies[0].position,[11,8],'successful zero-HP hit still applies posture force');
assert.equal(pushed.players[0].factionState.units[0].ap,80,'no extra AP charged by forced movement');
const pull=m.applyV39SkillForcedMovement(world,map,caster,{...skill,効果:'引き寄せ'},hit,()=>.5);assert.deepEqual(pull.enemies[0].position,[5,8]);
const alias=m.resolveV39SkillForcedMovement({...skill,効果:'吹き飛ばし_内向き'},caster,map);assert.equal(alias.direction,'toward');
assert.equal(m.resolveV39SkillForcedMovement({...skill,効果:'吹き飛ばし_ランダム'},caster,map).direction,'random');
const gravity=JSON.parse(readFileSync('data/source/export/json/スキル一覧.json','utf8')).find(row=>row.名前==='常闇の吸引');
assert.equal(m.resolveV39SkillForcedMovement(gravity,caster,map).direction,'toward','existing sheet gravity effect is recognized');
const missed=m.applyV39SkillForcedMovement(world,map,caster,skill,[{targetId:'target',total:0,hitCount:0,hitResults:[{hit:false}]}],()=>.5);assert.deepEqual(missed.enemies[0].position,[8,8]);
const knockdown={名前:'打ち倒す一撃',体幹:20,判定:'攻撃',効果:'打ち倒し'};
assert.equal(m.resolveV39SkillForcedMovement(knockdown,caster,map),null);
assert.equal(m.resolveV39SkillForcedMovement({...knockdown,効果:'打ち倒し/吹き飛ばし'},caster,map).power,40);
assert.equal(m.resolveV39SkillForcedMovement({ノックバック:20},caster,map),null);
assert.equal(m.resolveV39SkillForcedMovement({名前:'普通の攻撃',打撃:200},caster,map),null);
const immune={...target,status:{...target.status,怯み耐性:100}};
assert.deepEqual(m.applyV39SkillForcedMovement({...world,enemies:[immune]},map,caster,skill,hit).entries,m.applyV39SkillForcedMovement(world,map,caster,skill,hit).entries,'stagger resistance does not affect forced movement');
const half=m.applyV39SkillForcedMovement(world,map,caster,skill,[{...hit[0],detail:{scale:.5}}],()=>.5);assert.deepEqual(half.enemies[0].position,[9,8],'65 force rounds 1.3 tiles to one');
const collisionWorld={...world,enemies:[target,unit('blocker',9,8)]};
const collision=m.applyV39SkillForcedMovement(collisionWorld,map,caster,skill,hit,()=>.5);assert.equal(collision.damageEntries.length,2);assert.ok(collision.damageEntries.every(e=>e.collisionPower===130));
const disaster={id:'storm',disasterId:'竜巻',name:'竜巻',x:4,y:8,damagePower:130,damageTickTurn:1,damageTileKeys:['8,8']};
assert.deepEqual(m.applyV39DisasterKnockback(collisionWorld,map,[disaster],()=>.5).enemies,collision.enemies,'skill and disaster use identical movement/collision machinery');
const original={...world,players:[{id:'p',factionState:{units:[target],combatRuntime:{pendingActionsByUnitId:{target:{aimAfterCast:true,origin:{x:8,y:8,worldId:'surface'}}}}}}],enemies:[caster]};
const shifted=m.applyV39ForcedMovement(original,map,[req],()=>.5);
const next={...original,...shifted};m.reconcileV39Casting(original,next,'combat-attack');assert.equal(next.players[0].factionState.combatRuntime.pendingActionsByUnitId.target,undefined);
const combat=readFileSync('frontend/src/v39/combat/v39-combat.js','utf8');
assert.equal((combat.match(/commitVillageCombatState\(withSkillForcedMovement/g)||[]).length,3,'player/faction, enemy/counter and village guard paths share the adapter');
let live={...world,players:[{id:'p',factionState:{units:[target],squads:[],combatRuntime:{}}}],enemies:[caster],enemyNests:[],settlements:[],groundLootByTile:{}};
const signals=[];
const scene={add:{graphics:()=>({setDepth(){return this;},fillStyle(){return this;},fillPoints(){return this;},lineStyle(){return this;},strokePoints(){return this;},destroy(){}})}};
window.__v39FieldRuntime={mapData:map,game:{scene:{getScenes:()=>[scene]}}};
window.getV39GameState=()=>live;window.setV39GameState=patch=>{live={...live,...patch};};
window.dispatchEvent=event=>signals.push(event);window.getV39ActiveFactionState=()=>live.players[0].factionState;
const attackSkill={...skill,効果:'必中 吹き飛ばし',打撃:1,全威力:1,射程:100,範囲:'単体',AP消費:20};
assert.equal(m.performEnemyAttack({enemyId:'caster',targetUnitId:'target',skillRow:attackSkill,suppressEffect:true}),true);
assert.deepEqual(live.players[0].factionState.units[0].position,[11,8],'real enemy attack commits forced movement');
assert.equal(live.enemies[0].ap,60,'actual combat only charges the normal AP cost');
assert.ok(signals.some(event=>event.type==='v39:combat-log'));
live={...world,players:[{id:'p',factionState:{units:[target],squads:[],combatRuntime:{}}}],enemies:[caster],enemyNests:[],settlements:[],groundLootByTile:{}};
assert.equal(m.performEnemyAttack({enemyId:'caster',targetUnitId:'target',skillRow:attackSkill,suppressEffect:true,isCounter:true}),true);
assert.deepEqual(live.players[0].factionState.units[0].position,[11,8],'counter path shares forced movement');
live={...world,players:[{id:'p',factionState:{units:[caster],squads:[],combatRuntime:{},selectedUnitId:'caster'}}],enemies:[target],enemyNests:[],settlements:[],groundLootByTile:{}};
assert.equal(m.performAttack({x:8,y:8},{playerId:'p',unitId:'caster',skillName:attackSkill.名前,skillRow:attackSkill}),true);
assert.deepEqual(live.enemies[0].position,[11,8],'real player attack commits forced movement');
assert.equal(live.players[0].factionState.units[0].ap,60);
live={...world,players:[{id:'p',factionState:{units:[target],squads:[],combatRuntime:{}}}],enemies:[],enemyNests:[],settlements:[],groundLootByTile:{},neutralVillages:[{id:'v',name:'v',population:50,x:4,y:8,hostilePlayerIds:['p'],defenseUnits:[caster]}]};
assert.equal(m.performNeutralVillageGuardAttack({villageId:'v',guardId:'caster',targetUnitId:'target',skillRow:attackSkill,suppressEffect:true}),true);
assert.deepEqual(live.players[0].factionState.units[0].position,[11,8],'real village guard attack commits forced movement');
assert.equal(live.neutralVillages[0].defenseUnits[0].ap,60);
console.log('PASS: shared skill/disaster knockback, away/toward/random and six center directions, no overshoot, legacy/scaled force, hit/miss/immunity/area/AP, collision parity, casting cancellation and all three combat paths wired. No browser.');

const guardedAttack={名前:'守護被害試験',行動:'A',対象:'相手',攻撃手段:'テスト',物理:100,効果:'必中',AP消費:10,射程:100};
const protector={...unit('protector',8,9),status:{HP:1000,防御:100,速度:1}};
const guarded={...unit('guarded',8,8),guardedBy:{guardianId:'protector',range:30,expiresAtTurn:5}};
const guardWorld=()=>({...world,timeline:{turnNumber:1,phase:'player'},players:[{id:'p',factionState:{units:[structuredClone(guarded),structuredClone(protector)],squads:[],combatRuntime:{}}}],enemies:[unit('caster',4,8)],enemyNests:[],settlements:[],groundLootByTile:{}});
live=guardWorld();
assert.equal(m.performEnemyAttack({enemyId:'caster',targetUnitId:'guarded',skillRow:guardedAttack,suppressEffect:true}),true);
assert.equal(live.players[0].factionState.units[0].hp,1000);
assert.ok(live.players[0].factionState.units[1].hp<1000,'actual enemy attack damages protector');
live=guardWorld();live.players[0].factionState.units[1].x=19;
assert.equal(m.performEnemyAttack({enemyId:'caster',targetUnitId:'guarded',skillRow:guardedAttack,suppressEffect:true}),true);
assert.ok(live.players[0].factionState.units[0].hp<1000,'moving out of range disables guarding');
assert.equal(live.players[0].factionState.units[1].hp,1000);
live=guardWorld();live.timeline.turnNumber=5;
assert.equal(m.performEnemyAttack({enemyId:'caster',targetUnitId:'guarded',skillRow:guardedAttack,suppressEffect:true}),true);
assert.ok(live.players[0].factionState.units[0].hp<1000,'expired guarding is ignored');
live=guardWorld();
const guardRow={名前:'守護付与',行動:'A',対象:'味方',効果:'守護',射程:100,AP消費:10,効果時間:3};
assert.equal(m.performAttack({x:8,y:8},{playerId:'p',unitId:'protector',skillName:guardRow.名前,skillRow:guardRow}),true);
assert.equal(live.players[0].factionState.units[0].guardedBy.guardianId,'protector','actual support skill grants guarding link');
assert.equal(live.players[0].factionState.units[1].ap,70);
console.log('PASS: real guarding grant, enemy interception, range loss and expiry.');

live=guardWorld();
const selfHeal={名前:'対象なし自己回復',行動:'A',攻撃手段:'テスト',回復:10,AP消費:10,射程:0};
live.players[0].factionState={...live.players[0].factionState,selectedUnitId:'guarded',units:[{...live.players[0].factionState.units[0],hp:900,currentHp:900,techniques:[{name:selfHeal.名前,source:selfHeal}]}]};
window.getV39ActiveFactionState=()=>live.players[0].factionState;
window.getV39ActivePlayerId=()=>live.activePlayerId;
assert.equal(m.startAttack(),true,'self-target skill executes without selecting a tile');
assert.equal(live.players[0].factionState.units[0].hp,910);
assert.equal(live.players[0].factionState.units[0].ap,70);
console.log('PASS: unset target executes immediately on self without map selection.');

live=guardWorld();
const defended=live.players[0];
live={...live,activePlayerId:'q',players:[{id:'q',factionState:{units:[unit('caster',4,8)],combatRuntime:{},squads:[],selectedUnitId:'caster'}},defended],enemies:[]};
window.canV39AttackFaction=()=>true;
assert.equal(m.performAttack({x:8,y:8},{playerId:'q',unitId:'caster',skillName:guardedAttack.名前,skillRow:guardedAttack}),true);
assert.equal(live.players[1].factionState.units[0].hp,1000);
assert.ok(live.players[1].factionState.units[1].hp<1000,'player attack is intercepted too');
console.log('PASS: player-versus-faction guarding shares the same interception path.');

const arcAttack={名前:'曲射実戦試験',行動:'A',対象:'相手',攻撃手段:'テスト',射撃:30,効果:'曲射/必中',射程:60,AP消費:10};
map.defenseStructures=[{id:'arc-wall',kind:'壁',hp:100,maxHp:100,height:1,tiles:[{x:5,y:8}]}];
live={...world,timeline:{turnNumber:1,phase:'player'},players:[{id:'p',factionState:{units:[unit('caster',4,8)],squads:[],combatRuntime:{}}}],enemies:[unit('near',5,8),unit('far',8,8)],neutralVillages:[],enemyNests:[],settlements:[],groundLootByTile:{}};
assert.equal(m.performAttack({x:8,y:8},{playerId:'p',unitId:'caster',skillName:arcAttack.名前,skillRow:arcAttack}),true);
assert.equal(live.enemies.find(unit=>unit.id==='near').hp,1000);
assert.ok(live.enemies.find(unit=>unit.id==='far').hp<1000,'arc hits beyond an ignored wall/unit');
const remainingAp=live.players[0].factionState.units[0].ap;
assert.equal(m.performAttack({x:5,y:8},{playerId:'p',unitId:'caster',skillName:arcAttack.名前,skillRow:arcAttack}),false);
assert.equal(live.players[0].factionState.units[0].ap,remainingAp,'dead-zone target does not consume AP');
map.defenseStructures=[];
console.log('PASS: real arc attack jumps near cover, leaves near units unharmed and rejects dead-zone targets.');

for(const variant of [{効果:'曲射/貫通/必中',nearX:5,farX:8},{効果:'曲射/必中',炸裂:1,nearX:6,farX:7}]){
 live={...world,timeline:{turnNumber:1,phase:'player'},players:[{id:'p',factionState:{units:[unit('caster',4,8)],squads:[],combatRuntime:{}}}],enemies:[unit('near',variant.nearX,8),unit('far',variant.farX,8)],neutralVillages:[],enemyNests:[],settlements:[],groundLootByTile:{}};
 const row={...arcAttack,...variant};
 assert.equal(m.performAttack({x:variant.farX,y:8},{playerId:'p',unitId:'caster',skillName:row.名前,skillRow:row}),true);
 assert.equal(live.enemies[0].hp,1000,'piercing/splash cannot hit inside arc dead zone');
 assert.ok(live.enemies[1].hp<1000);
}
console.log('PASS: piercing and splash variants exclude arc dead zone too.');

for(const [power,expected] of [[24,0],[25,1],[74,1],[75,2],[124,2],[125,3]])assert.equal(m.inspectV39ForcedMovement(target,{...req,power},map).distance,expected);
const armored={...unit('fractional',8,8),status:{HP:1000,防御:170,怯み耐性:0}};
const fractionalRequest={power:40,origin:{x:4,y:8},targetIds:['fractional'],source:'端数試験'};
const fractionalInfo=m.inspectV39ForcedMovement(armored,fractionalRequest,map);
assert.equal(fractionalInfo.distance,0);assert.ok(fractionalInfo.rawDistance>0.2&&fractionalInfo.rawDistance<0.4);
assert.ok(Math.abs(fractionalInfo.effectivePower-40/2.7)<1e-8,'defense reduces forced-movement power');
const fractionWorld={...world,enemies:[armored,unit('blocker',9,8)]};
const fractionHit=m.applyV39ForcedMovement(fractionWorld,map,[fractionalRequest],()=>.5);
assert.equal(fractionHit.enemies[0].x,8);assert.equal(fractionHit.entries.length,0);
assert.equal(fractionHit.damageEntries.length,2,'fractional impact damages both adjacent units');
assert.ok(fractionHit.damageEntries.every(entry=>Math.abs(entry.collisionPower-fractionalInfo.effectivePower)<1e-8));
const freeFraction=m.applyV39ForcedMovement({...world,enemies:[armored]},map,[fractionalRequest],()=>.5);
assert.equal(freeFraction.enemies[0].hp,1000);assert.equal(freeFraction.enemies[0].x,8);
const fractionWall={id:'fraction-wall',kind:'壁',hp:100,maxHp:100,height:1,tiles:[{x:9,y:8}]};
const wallFraction=m.applyV39ForcedMovement({...world,enemies:[armored]},{...map,defenseStructures:[fractionWall]},[fractionalRequest],()=>.5);
assert.equal(wallFraction.damageEntries.length,1);assert.equal(wallFraction.damageEntries[0].wallCollision,true);
assert.equal(wallFraction.enemies[0].x,8);assert.ok(wallFraction.enemies[0].hp<1000);assert.equal(fractionWall.hp,100);
const solidWall=m.applyV39ForcedMovement({...world,enemies:[target]},{...map,defenseStructures:[fractionWall]},[req],()=>.5);
assert.equal(solidWall.enemies[0].x,8,'full impulse also cannot pass through a wall');
console.log('PASS: defense reduction, rounded distances, fractional unit/wall collisions and no movement in open space.');

const castSkill={名前:'AP支払検証魔法',行動:'A',攻撃手段:'魔法',判定:'魔力',対象:'相手',炎:10,効果:'必中',AP消費:80,射程:60,待機:1};
live={...world,timeline:{turnNumber:1,phase:'player'},players:[{id:'p',factionState:{units:[{...unit('cast-payer',4,8),ap:100,currentAp:100,techniques:[{name:castSkill.名前,source:castSkill}]}],selectedUnitId:'cast-payer',squads:[],combatRuntime:{}}}],enemies:[unit('cast-target',8,8)],neutralVillages:[],enemyNests:[],settlements:[],groundLootByTile:{}};
assert.equal(m.startAttack(),true);
assert.equal(live.players[0].factionState.units[0].ap,20,'casting start consumes AP once');
assert.equal(live.players[0].factionState.combatRuntime.pendingActionsByUnitId['cast-payer'].apPaid,true);
live.timeline.turnNumber=2;live.players[0].factionState.units[0].ap=0;live.players[0].factionState.units[0].currentAp=0;
const release={playerId:'p',unitId:'cast-payer',skillName:castSkill.名前,skillRow:castSkill,releaseCast:true};
assert.equal(m.performAttack({x:14,y:8},release),false,'invalid release target can be selected again');
assert.ok(live.players[0].factionState.combatRuntime.pendingActionsByUnitId['cast-payer']);
assert.equal(m.performAttack({x:8,y:8},release),true,'ready cast releases at AP zero without explicit apPaid option');
assert.equal(live.players[0].factionState.units[0].ap,0);
assert.ok(live.enemies[0].hp<1000);assert.equal(live.players[0].factionState.combatRuntime.pendingActionsByUnitId['cast-payer'],undefined);
assert.equal(m.performAttack({x:8,y:8},release),false,'same paid cast cannot be reused');
console.log('PASS: casting pays AP once, invalid target retains cast, release costs zero and cannot repeat.');

{
 const binding={名前:'拘束接続試験',行動:'A',対象:'相手',攻撃手段:'素手',拘束:100,判定:'最大_攻撃_防御',効果:'必中 組み付き',AP消費:10,射程:60};
 const holder=unit('holder',7,8),held=unit('held',8,8);
 const reset=(x=7)=>{live={...world,timeline:{turnNumber:1,phase:'player'},players:[{id:'p',factionState:{units:[{...holder,x,position:[x,8]}],squads:[],combatRuntime:{},selectedUnitId:holder.id}}],enemies:[structuredClone(held)],enemyNests:[],settlements:[],groundLootByTile:{}};};
 reset(5);assert.equal(m.performAttack({x:8,y:8},{playerId:'p',unitId:holder.id,skillName:binding.名前,skillRow:binding}),false,'grapple rejects nonadjacent target');assert.equal(live.players[0].factionState.units[0].ap,80);
 reset();assert.equal(m.performAttack({x:8,y:8},{playerId:'p',unitId:holder.id,skillName:binding.名前,skillRow:binding}),true);
 assert.equal(live.enemies[0].restraint.value,100);assert.equal(live.enemies[0].restraint.grapplerId,holder.id);
 assert.equal(live.enemies[0].hp,1000,'state-only binding does not directly damage HP');
 assert.equal(live.players[0].factionState.units[0].ap,70);
 reset();live={...live,players:[{id:'p',factionState:{units:[held],squads:[],combatRuntime:{}}}],enemies:[holder]};
 assert.equal(m.performEnemyAttack({enemyId:holder.id,targetUnitId:held.id,skillRow:binding,suppressEffect:true}),true);
 assert.equal(live.players[0].factionState.units[0].restraint.grapplerId,holder.id);
 reset();live={...live,players:[{id:'p',factionState:{units:[held],squads:[],combatRuntime:{}}}],enemies:[],neutralVillages:[{id:'v',hostilePlayerIds:['p'],defenseUnits:[holder]}]};
 assert.equal(m.performNeutralVillageGuardAttack({villageId:'v',guardId:holder.id,targetUnitId:held.id,skillRow:binding,suppressEffect:true}),true);
 assert.equal(live.players[0].factionState.units[0].restraint.grapplerId,holder.id);
 console.log('PASS: real player/enemy/village grapple attacks share infliction, adjacent validation, no HP fallback and single AP charge.');
}

{
 const guard={...unit('base-guard',8,8),techniques:[{source:{名前:'short guard hit',行動:'A',攻撃手段:'素手',対象:'相手',打撃:1,射程:1,AP消費:10}}]};
 const raider={...unit('raider',10,8),aggressive:true};
 live={...world,timeline:{turnNumber:50},players:[],enemies:[raider],neutralVillages:[{id:'v',x:8,y:8,defenseUnits:[guard]}]};
 const result=m.runNeutralVillageDefenseTurn();
 assert.equal(result.moves,0,'last village defender must not chase away from base');
 assert.deepEqual(live.neutralVillages[0].defenseUnits[0].position,[8,8]);
 const displaced={...guard,x:11,position:[11,8]};
 live={...world,timeline:{turnNumber:51},players:[],enemies:[],neutralVillages:[{id:'v',x:8,y:8,defenseUnits:[displaced]}]};
 assert.ok(m.runNeutralVillageDefenseTurn().moves>0,'village guard returns from outside home');
 assert.ok(m.getHexDistance(live.neutralVillages[0].defenseUnits[0],{x:8,y:8})<3,'return respects per-turn movement AP');
 live.timeline={turnNumber:52};m.runNeutralVillageDefenseTurn();
 assert.ok(m.getHexDistance(live.neutralVillages[0].defenseUnits[0],{x:8,y:8})<=1);
 console.log('PASS: real village defense keeps one unit at home and returns a displaced guard.');
}

{
 const row={名前:'three-hit blood test',行動:'A',対象:'相手',攻撃手段:'テスト',切断:1,出血:100,攻撃回数:3,効果:'必中',AP消費:10,射程:100};
 const counter={名前:'single blood reaction',行動:'P',発動:'被出血付与',対象:'発動元',効果:'反撃_出血値_切断',AP消費:5,射程:100};
 for(const side of ['player','enemy','village']){
   const attacker=unit('multi-actor',7,8),victim={...unit('multi-victim',8,8),techniques:[{source:counter}]},logs=[];
   const startSignal=signals.length;
   window.appendV39ActivityLog=(ids,category,message,detail)=>{if(detail?.kind)logs.push(detail);};
   live={...world,timeline:{turnNumber:60},players:[{id:'p',factionState:{units:[side==='player'?attacker:victim],squads:[],combatRuntime:{},selectedUnitId:attacker.id}}],enemies:side==='player'?[victim]:side==='enemy'?[attacker]:[],neutralVillages:side==='village'?[{id:'v',x:7,y:8,hostilePlayerIds:['p'],defenseUnits:[attacker]}]:[],enemyNests:[],settlements:[],groundLootByTile:{}};
   const ok=side==='player'?m.performAttack({x:8,y:8},{playerId:'p',unitId:attacker.id,skillName:row.名前,skillRow:row})
     :side==='enemy'?m.performEnemyAttack({enemyId:attacker.id,targetUnitId:victim.id,skillRow:row,suppressEffect:true})
     :m.performNeutralVillageGuardAttack({villageId:'v',guardId:attacker.id,targetUnitId:victim.id,skillRow:row,suppressEffect:true});
   assert.equal(ok,true,side);
   const additions=logs.filter(log=>log.kind==='bleeding'),reactions=logs.filter(log=>log.kind==='trigger'&&log.skill===counter.名前);
   assert.equal(additions.length,3,side+' applies state on all hits');assert.equal(reactions.length,1,side+' counters once');
   assert.equal(reactions[0].amount,additions.reduce((sum,log)=>sum+log.amount,0),side+' sums actual infliction');
   const feedback=signals.slice(startSignal).find(event=>event.type==='v39:combat-log'&&event.detail.attackerId===attacker.id);
   assert.deepEqual(feedback.detail.entries.find(entry=>entry.targetId===victim.id).statusPopups,
    additions.map((log,hitIndex)=>({popupType:'state',popupLabel:'出血',amount:log.amount,hitIndex})),side+' sends each hit status to combat feedback');
 }
 console.log('PASS: real player/enemy/village multi-hit actions inflict per hit and counter once with the actual-value sum.');
}

{
 const row={名前:'連鎖試験',行動:'A',対象:'相手',攻撃手段:'テスト',雷:200,効果:'必中/連鎖_4',AP消費:10,射程:100};
 const random=Math.random;
 Math.random=()=>0.5;
 try{
  for(const side of ['player','enemy','village']){
   const attacker=unit('chain-actor',7,8);
   const targets=Array.from({length:6},(_,index)=>unit('chain-'+index,8+index,8));
   live={...world,timeline:{turnNumber:60},players:[{id:'p',factionState:{units:side==='player'?[attacker]:targets,squads:[],combatRuntime:{},selectedUnitId:attacker.id}}],
    enemies:side==='player'?targets:side==='enemy'?[attacker]:[],neutralVillages:side==='village'?[{id:'v',x:7,y:8,hostilePlayerIds:['p'],defenseUnits:[attacker]}]:[],enemyNests:[],settlements:[],groundLootByTile:{}};
   const ok=side==='player'?m.performAttack({x:8,y:8},{playerId:'p',unitId:attacker.id,skillName:row.名前,skillRow:row})
     :side==='enemy'?m.performEnemyAttack({enemyId:attacker.id,targetUnitId:targets[0].id,skillRow:row,suppressEffect:true})
     :m.performNeutralVillageGuardAttack({villageId:'v',guardId:attacker.id,targetUnitId:targets[0].id,skillRow:row,suppressEffect:true});
   assert.equal(ok,true,side);
   const victims=side==='player'?live.enemies:live.players[0].factionState.units;
   assert.deepEqual(victims.map(target=>1000-target.hp),[203,68,56,45,34,0],side);
   const source=side==='player'?live.players[0].factionState.units[0]:side==='enemy'?live.enemies[0]:live.neutralVillages[0].defenseUnits[0];
   assert.equal(source.ap,70,side+' spends AP once');
  }
 }finally{Math.random=random;}
 console.log('PASS: real player/enemy/village chain attacks follow the four power stages and charge AP once.');
}

{
 const row={名前:'炎連鎖試験',行動:'A',対象:'相手',攻撃手段:'テスト',切断:100,炎:100,雷:100,出血:100,効果:'必中/連鎖_2_炎',AP消費:10,射程:100};
 const random=Math.random;
 Math.random=()=>0.5;
 try{
  const spear={name:'槍',slot:'武器1',quality:'legendary',power:90,attackAp:10,enchantAttackFields:{雷:100},namedWeapon:{name:'戦槍・爆激'}};
  const sword={name:'剣',slot:'武器2',power:90,attackAp:10};
  const attack=(skill,equipment=[])=>{
   const attacker={...unit('elemental-chain-actor',7,8),equipment};
   const enemies=Array.from({length:4},(_,index)=>unit('elemental-chain-'+index,8+index,8));
   live={...world,timeline:{turnNumber:60},players:[{id:'p',factionState:{units:[attacker],squads:[],combatRuntime:{},selectedUnitId:attacker.id}}],
    enemies,neutralVillages:[],enemyNests:[],settlements:[],groundLootByTile:{}};
   const offset=signals.length;
   assert.equal(m.performAttack({x:8,y:8},{playerId:'p',unitId:attacker.id,skillName:skill.名前,skillRow:skill}),true);
   const log=signals.slice(offset).find(event=>event.type==='v39:combat-log'&&event.detail.attackerId===attacker.id);
   return {entries:log.detail.entries,victims:live.enemies};
  };
  const flame=attack(row);
  const baseline=attack({...row,効果:'必中'});
  assert.equal(flame.entries[0].hitResults[0].damage,baseline.entries[0].hitResults[0].damage);
  assert(flame.victims[0].bleeding?.value>0);
  assert.equal(flame.victims[0].bleeding.value,baseline.victims[0].bleeding.value);
  assert(!flame.victims[1].bleeding && !flame.victims[2].bleeding);
  assert.deepEqual(flame.entries.flatMap(entry=>entry.hitResults).filter(hit=>hit.chainStage).map(hit=>[hit.chainStage,hit.chainDamageType,hit.damage]),
   [[1,'炎',34],[1,'炎',34],[2,'炎',28]]);
  const absent=attack({...row,炎:0});
  assert.equal(absent.entries.length,1);
  const weaponAttack=(item,fields)=>({...row,名前:item.name,攻撃手段:'武器',装備攻撃:true,装備スロット:item.slot,装備元:item,
    切断:90,炎:150,雷:0,出血:0,効果:'必中',...fields});
  const lightning=attack(weaponAttack(spear,{雷:100}),[spear,sword]);
  assert.deepEqual(lightning.entries.flatMap(entry=>entry.hitResults).filter(hit=>hit.chainStage).map(hit=>[hit.chainStage,hit.chainDamageType,hit.damage]),
   [[1,'雷',34],[1,'雷',34],[2,'雷',28]]);
  assert.equal(attack(weaponAttack(sword),[spear,sword]).entries.length,1);
  const weaponSkill={...row,名前:'武器スキル試験',攻撃手段:'武器',雷:0,出血:0,効果:'必中'};
  assert.equal(attack(weaponSkill,[spear,sword]).entries.length,3);
  assert.equal(attack({...weaponSkill,装備元:spear},[sword,spear]).entries.length,3);
  assert.equal(attack({...weaponSkill,装備元:sword},[spear,sword]).entries.length,1);
  assert.equal(attack({...weaponSkill,攻撃手段:'魔法',雷:100},[spear,sword]).entries.length,1);
  assert.equal(attack({...weaponSkill,攻撃手段:'槍',雷:100},[spear,sword]).entries.length,1);
 }finally{Math.random=random;}
 console.log('PASS: elemental chains keep the initial hit, propagate only one element and activate for the weapon in use.');
}

{
 const row={名前:'呪い即死試験',行動:'A',対象:'相手',攻撃手段:'テスト',効果:'必中/即死',攻撃回数:2,AP消費:10,射程:60};
 for(const side of ['player','enemy','village']){
  for(const [curse,spirit,expectedHp] of [[300,0,1000],[301,0,0],[600,100,1000],[602,100,0]]){
   const attacker=unit('death-source',7,8);
   const base=unit('death-target',8,8);
   const target={...base,status:{...base.status,精神:spirit}};
   const skillRow={...row,呪い:curse};
   live={...world,timeline:{turnNumber:60},players:[{id:'p',factionState:{units:[side==='player'?attacker:target],squads:[],combatRuntime:{}}}],
    enemies:side==='player'?[target]:side==='enemy'?[attacker]:[],neutralVillages:side==='village'?[{id:'v',x:7,y:8,hostilePlayerIds:['p'],defenseUnits:[attacker]}]:[],
    enemyNests:[],settlements:[],groundLootByTile:{}};
   const ok=side==='player'?m.performAttack(target,{playerId:'p',unitId:attacker.id,skillName:row.名前,skillRow})
     :side==='enemy'?m.performEnemyAttack({enemyId:attacker.id,targetUnitId:target.id,skillRow,suppressEffect:true})
     :m.performNeutralVillageGuardAttack({villageId:'v',guardId:attacker.id,targetUnitId:target.id,skillRow,suppressEffect:true});
   assert.equal(ok,true,side);
   const victim=side==='player'?live.enemies[0]:live.players[0].factionState.units[0];
   assert.equal(victim.hp,expectedHp,`${side}: curse ${curse}, spirit ${spirit}`);
   if(!expectedHp)assert.equal(victim.state,'死亡');
  }
 }
 console.log('PASS: curse instant death uses each hit, mental resistance and a strict 30% threshold on all three battle paths.');
}

{
 const row={名前:'力場即死試験',行動:'A',対象:'相手',攻撃手段:'魔法',判定:'魔力',効果:'必中/即死',AP消費:10,射程:60};
 const random=Math.random;
 Math.random=()=>0;
 try{
  for(const [power,spirit,guard,shield,hits,hp] of [
   [500,0,0,0,1,700],[502,0,0,0,1,0],[502,0,2,0,1,701],[502,0,0,2,1,701],
   [502,0,0.6,0,1,0],[502,0,0.8,0,1,700],
   [1000,100,0,0,1,700],[1004,100,0,0,1,0],[267,0,0,0,2,680]
  ]){
   const source=unit('field-source',7,8),base=unit('field-target',8,8);
   const attacker={...source,status:{...source.status,魔力:0}};
   const target={...base,guard,shield:shield?{remaining:shield}:null,status:{...base.status,精神:spirit,防御:9999},
    resistances:{力場耐性:100,魔法軽減:9999,物理軽減:9999}};
   const skillRow={...row,力場:power,攻撃回数:hits};
   live={...world,timeline:{turnNumber:60},players:[{id:'p',factionState:{units:[attacker],squads:[],combatRuntime:{}}}],
    enemies:[target],enemyNests:[],settlements:[],groundLootByTile:{}};
   assert.equal(m.performAttack(target,{playerId:'p',unitId:attacker.id,skillName:row.名前,skillRow}),true);
   assert.equal(live.enemies[0].hp,hp,`power ${power}, spirit ${spirit}, guard ${guard}, shield ${shield}`);
  }
 }finally{Math.random=random;}
 console.log('PASS: force-field death ignores resistance, uses spirit and post-guard HP damage, and does not accumulate hits.');
}

{
 const row={名前:'状態解除試験',行動:'A',対象:'味方',回復:60,効果:'状態解除',AP消費:10,射程:60};
 const healer=unit('cleanse-healer',6,8);
 const target={...unit('cleanse-target',7,8),hp:800,currentHp:800,
  numericStatuses:{盲目:50,幻覚:60,麻痺:80},abilityCurses:{速度:80},bleeding:{value:70},
  periodicDamage:[{kind:'毒',value:25,remainingTurns:2},{kind:'毒',value:35,remainingTurns:2},{kind:'燃焼',value:30,remainingTurns:2}],
  controlStatuses:{凍結:{value:40},睡眠:{value:0,expiresAtTurn:63}}};
 live={...world,timeline:{turnNumber:60},players:[{id:'p',factionState:{units:[healer,target],squads:[],combatRuntime:{}}}],
  enemies:[],enemyNests:[],settlements:[],groundLootByTile:{}};
 assert.equal(m.performAttack(target,{playerId:'p',unitId:healer.id,skillName:row.名前,skillRow:row}),true);
 const cleansed=live.players[0].factionState.units[1];
 assert.deepEqual(cleansed.numericStatuses,{幻覚:60,麻痺:80});
 assert.equal(cleansed.abilityCurses.速度,80);
 assert.equal(cleansed.bleeding.value,70);
 assert.deepEqual(cleansed.periodicDamage.map(effect=>effect.kind),['毒','毒']);
 assert.equal(cleansed.controlStatuses.凍結,undefined);
 assert.equal(cleansed.controlStatuses.睡眠.expiresAtTurn,63);
 assert.equal(cleansed.hp,800);
 assert.equal(live.players[0].factionState.units[0].ap,70);
 console.log('PASS: real cleanse removes only numeric statuses below its power and does not heal HP.');
}

{
 const field={w:20,h:20,worldWrapEnabled:false,grid:Array.from({length:20},()=>Array(20).fill('平地')),defenseStructures:[]};
 window.__v39FieldRuntime.mapData=field;
 const base=unit('large',8,8),large={...base,status:{...base.status,SIZ:1050}};
 assert.deepEqual(m.getV39UnitFootprint({...base,status:{SIZ:1049}},field),[{x:8,y:8}]);
 assert.deepEqual(m.getV39UnitFootprint(large,field),[{x:8,y:8},{x:7,y:9},{x:8,y:9}]);
 assert.deepEqual(m.getV39UnitFootprint({...large,y:9},field),[{x:8,y:9},{x:8,y:10},{x:9,y:10}]);
 assert.equal(m.resolveV39FootprintStepCost(field,large,{x:8,y:18},{x:8,y:19}),Infinity);
 const nearby=unit('edge-target',9,10);
 const row={名前:'大型試験の打撃',行動:'A',対象:'相手',範囲:'単体',射程:10,効果:'必中',打撃:10,AP消費:10};
 const setCombat=(attacker,enemies,turn=80)=>{live={...world,timeline:{turnNumber:turn},players:[{id:'p',factionState:{units:[attacker],squads:[],combatRuntime:{}}}],enemies,enemyNests:[],settlements:[],groundLootByTile:{}};};
 setCombat(large,[nearby]);
 assert.equal(m.getV39UnitFootprintDistance(large,nearby,field,live),1);
 assert.equal(m.buildAreaScaleMap(field,large,nearby,row).origin.y,9);
 assert.equal(m.performAttack(nearby,{playerId:'p',unitId:large.id,skillName:row.名前,skillRow:row}),true);
 assert.ok(live.enemies[0].hp<nearby.hp);
 setCombat(nearby,[large]);
 const bottom={x:8,y:9};
 const farther=unit('farther',6,8);
 const blocked=m.buildAreaScaleMap(field,nearby,farther,{...row,射程:80});
 assert.equal(blocked.ray.reason,'ユニット');
 assert.ok(m.v39UnitOccupiesTile(large,blocked.impact,field,live));
 const area=m.buildAreaScaleMap(field,nearby,bottom,{...row,範囲:'円',炸裂:10});
 assert.equal(m.getV39UnitFootprint(large,field).filter(tile=>area.has(m.v39FootprintKey(tile))).length,3);
 assert.equal(area.guardAssignments.get(large.id).length,1);
 setCombat(base,[unit('blocker',8,9)]);
 const morph={名前:'大型化試験',行動:'A',系統:'竜化',効果:'変身_竜',対象:'自身',変身SIZ:1050,変身体分類:'合成/影体',効果時間:'3t',AP消費:10,射程:0};
 const session={playerId:'p',unitId:base.id,skillName:morph.名前,skillRow:morph};
 assert.equal(m.performAttack(base,session),false);
 assert.equal(live.players[0].factionState.units[0].ap,base.ap);
 setCombat(base,[]);
 assert.equal(m.performAttack(base,session),true);
 assert.equal(m.getV39UnitFootprint(live.players[0].factionState.units[0],field,live).length,3);
 const transformed=structuredClone(live);
 const fighter=transformed.players[0].factionState.units[0];
 assert.equal(m.resolveV39CurrentUnitAbilities({...fighter,race:'ゴースト'},{state:world,mapData:field}).bodyType,'霊体');
 assert.equal(m.resolveV39CurrentUnitAbilities({...fighter,race:'フレイムエレメンタル'},{state:world,mapData:field}).bodyType,'精霊体');
 assert.equal(m.resolveV39CurrentUnitAbilities(fighter,{state:transformed,mapData:field}).bodyType,'影体');
 assert.equal(m.resolveV39CurrentUnitAbilities({...fighter,baseBodyType:'合成/霊体'},{state:world,mapData:field}).bodyType,'霊体');
 transformed.timeline.turnNumber=100;
 assert.equal(m.resolveV39CurrentUnitAbilities(fighter,{state:transformed,mapData:field}).bodyType,'生体');
 const forcedWorld={...world,enemies:[large,unit('body-blocker',9,9)]};
 const stopped=m.applyV39ForcedMovement(forcedWorld,field,[{...req,targetIds:[large.id]}],()=>.5);
 assert.deepEqual(stopped.enemies[0].position,large.position);
 assert.equal(stopped.damageEntries.length,2);
 console.log('PASS: SIZ 1050 triangle, edge combat, one area hit, space-checked transformation and body collision.');
}
