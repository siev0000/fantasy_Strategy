import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){},getV39GameState:()=>null};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage=window.localStorage={getItem:()=>null,setItem(){}};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const originalRandom=Math.random;
try{
 const m=await vite.ssrLoadModule('/src/lib/v39-skill-triggers.js');
 const pop=await vite.ssrLoadModule('/src/lib/v39-combat-popup-rules.js');
 const actor={id:'sphinx',level:10,hp:1000,x:5,y:4,status:{HP:1000,魔力:100}};
 const row={名前:'テストの問い',行動:'A',対象:'敵単体',攻撃タイプ:'魔法',攻撃手段:'魔法',判定:'魔力',幻覚:80,効果:'謎掛け'};
 const run=(知識,看破,{hit=true,skill=row,魔法軽減=5,prior=0}={})=>{
   const victim={id:'riddle-target',hp:1000,level:10,x:7,y:4,status:{HP:1000,精神:80,攻撃:999,防御:999},
     skillLevels:{知識,看破},resistances:{魔法軽減},restraint:prior?{value:prior}:undefined};
   const state={players:[{id:'p',factionState:{units:[actor]}}],enemies:[victim],neutralVillages:[],timeline:{turnNumber:1}};
   const entry={targetId:victim.id,beforeHp:1000,afterHp:1000,total:0,hitCount:Number(hit),hitResults:[{hit,damage:0}]};
   const result=m.applyV39SkillTriggerCombat(state,state,actor,skill,[entry]);
   pop.attachV39HitStatusPopups([entry],result.logs);
   return {unit:result.state.enemies[0],logs:result.logs,popups:entry.statusPopups??[]};
 };
 // 80 × 2 - 5 - (80 + 50) = 25. The physical stats must not reduce the bind again.
 for(const [k,i] of [[50,30],[30,50]]){
   const {unit,popups}=run(k,i);
   assert.equal(unit.numericStatuses.幻覚,25);
   assert.equal(unit.restraint.value,25);
   assert.equal(unit.restraint.grapplerId,undefined);
   assert.deepEqual(popups.map(p=>[p.popupLabel,p.amount]),[['幻覚',25],['拘束',25]]);
 }
 for(const [k,i,label] of [[75,30,'謎を解いた！'],[20,80,'仕掛けを見破った！'],[75,75,'謎を解いた！']]){
   const {unit,popups,logs}=run(k,i);
   assert.equal(unit.numericStatuses?.幻覚,undefined);
   assert.equal(unit.restraint,undefined);
   assert.equal(popups.length,1);
   assert.equal(pop.resolveV39CombatPopup(popups[0].popupType,0,popups[0].popupLabel).text,label);
   assert.ok(m.formatV39SkillTriggerLog(logs.find(l=>l.kind==='riddle-solved')).includes(label));
 }
 assert.equal(run(50,30,{prior:90}).unit.restraint.value,100);
 assert.equal(run(50,30,{hit:false}).popups.length,0);
 assert.equal(run(50,30,{魔法軽減:160}).popups[0].popupType,'resisted');
 assert.equal(run(50,30,{skill:{...row,名前:'謎掛けの呪縛',効果:undefined}}).unit.restraint.value,25);
 const ordinary=run(50,30,{skill:{...row,効果:undefined}}).unit;
 assert.equal(ordinary.numericStatuses.幻覚,Math.floor(155/2.1));
 assert.equal(ordinary.restraint,undefined);
 console.log('PASS: riddle challenge, solved feedback, shared illusion/bind remainder and ordinary illusion.');
 Math.random=()=>0.1;
 const {createV39GachaMatch}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
 const {buildV39UnitEntity}=await vite.ssrLoadModule('/src/lib/v39-unit-creation-rules.js');
 const {getGameDataRows}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
 const registered=getGameDataRows('スキル一覧').find(r=>r.名前==='謎掛けの呪縛');
 assert.ok(registered);
 const build=(id,race)=>buildV39UnitEntity({id,race,className:race,raceOnly:true,level:10,isNamed:false});
 const {gachaBattleLog}=await vite.ssrLoadModule('/src/v39/ui/v39-gacha-battle-log.js');
 for(const solved of [false,true]){
   const spell=solved?{...registered,対象:'敵単体',効果:'謎掛け'}:registered;
   const logs=[];
   const match=createV39GachaMatch([build('a','ライオン')],'a',build('b','ウルフ'),()=>{},
     {testMagic:new Set([spell]),onCombatLog:detail=>logs.push(detail)});
   const target=match.active(1);
   target.x=match.active(0).x+2;
   if(solved)target.skillLevels={...target.skillLevels,知識:999};
   const hp=target.hp;
   const cast=()=>match.attack(0,spell,match.active(1).x,undefined,target.id,0);
   assert.ok(cast());
   assert.equal(match.active(1).numericStatuses?.幻覚,undefined);
   match.nextTurn();
   assert.ok(cast());
   await Promise.resolve();
   const result=match.active(1);
   assert.equal(result.hp,hp);
   const popups=logs.at(-1).entries.flatMap(e=>e.statusPopups??[]);
   if(solved){
     assert.equal(result.numericStatuses?.幻覚,undefined);
     assert.ok(!result.restraint?.value);
     assert.match(gachaBattleLog(logs.at(-1),match.turn(),'スフィンクス').short,/謎を解いた！/);
   }else{
     assert.ok(result.numericStatuses?.幻覚>0&&result.restraint?.value>0);
     assert.deepEqual(popups.map(p=>p.popupLabel),['幻覚','拘束']);
   }
 }
 console.log('PASS: summon cast, release, HP and both riddle outcomes.');
}finally{Math.random=originalRandom;await vite.close();}
