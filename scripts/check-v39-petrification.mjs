import {readFileSync} from 'node:fs';
import assert from "node:assert/strict";
import {createServer} from 'vite';
const v=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
globalThis.window={setTimeout(){},localStorage:{getItem:()=>null},dispatchEvent(){},addEventListener(){}};globalThis.document={querySelector:()=>null,getElementById:()=>null,addEventListener(){}};
globalThis.HTMLElement=class {};globalThis.localStorage=window.localStorage;try{

 const m={};
 for(const name of ['skill-power','v39-control-status','v39-skill-triggers','v39-combat-engine']){
  Object.assign(m,await v.ssrLoadModule('/src/lib/'+name+'.js'));
 }
 const actor={id:'eye',hp:100,status:{}};
 const target={id:'stone',hp:100,ap:80,status:{}};
 const apply=(receiver,amount,hit=true,effect='石化')=>{
  const state={enemies:[actor,receiver],timeline:{turnNumber:4}};
  const entries=[{targetId:receiver.id,beforeHp:100,afterHp:100,hitResults:[{hit,damage:0}]}];
  const row={名前:'石化の魔眼',攻撃タイプ:'独立',攻撃手段:'眼',呪い:amount,効果:effect};
  return m.applyV39SkillTriggerCombat(state,state,actor,row,entries).state.enemies[1];
 };
 assert.equal(m.computeSkillScaledTriplet({呪い:48,効果:'石化'}).stateBase,48);
 assert.equal(apply(target,100,false).controlStatuses?.石化,undefined);
 assert.equal(apply(target,100,true,'麻痺').controlStatuses?.石化,undefined);
 const protectedUnit=apply({...target,level:10,status:{物理軽減:20}},100);
 assert.equal(protectedUnit.controlStatuses.石化.value,80);
 const partial=apply(target,60);
 assert.equal(partial.controlStatuses.石化.value,60);
 assert.equal(m.getV39ActionBlock(partial,4,'skill'),'');
 const stone=apply(partial,40);
 assert.equal(m.getV39ActionBlock(stone,4,'move'),'石化');
 assert.equal(m.getV39ActionBlock(stone,4,'skill'),'石化');
 assert.equal(m.getV39ActionBlock(stone,4,'passive'),'');
 assert.equal(m.getV39ActionBlock(stone,5,'move'),'');
 const extended=apply(stone,230);
 assert.deepEqual(extended.controlStatuses.石化,{value:30,expiresAtTurn:7});
 const reapplied=apply(extended,70);
 assert.deepEqual(reapplied.controlStatuses.石化,{value:0,expiresAtTurn:8});
 assert.equal(extended.ap,80);
 assert.equal(extended.hp,100);
 assert.equal(m.getV39ActionBlock(extended,6,'skill'),'石化');
 assert.equal(m.getV39ActionBlock(extended,7,'skill'),'');
 const down={...extended,knockedDown:true};
 assert.equal(m.standUpV39Unit(down,4),down);

 const {createV39GachaMatch}=await v.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
 const unit=id=>({id,name:id,SIZ:170,hp:100,maxHp:100,ap:100,status:{SIZ:170,HP:100,移動:5}});
 const match=createV39GachaMatch([unit("caster")],"caster",unit("defender"),()=>{});
 const mover=match.active(0);
 const gaze={名前:'石化の魔眼',行動:'A',攻撃タイプ:'独立',Tier:3,攻撃手段:'眼',呪い:48,効果:'石化',射程:15,判定:'Lv',追加威力:'魔力',AP消費:30};
 assert.ok(match.movement(0));
 assert.equal(match.canAim(0,gaze),true);
 mover.controlStatuses={石化:{expiresAtTurn:match.turn()+1,value:0}};
 assert.equal(match.movement(0),null);
 assert.equal(match.canAim(0,gaze),false);
 const fixture=JSON.parse(readFileSync('config/v39-skill-trigger-test.json','utf8'));
 const test=fixture.actions.find(x=>x.名前==='検証・石化の魔眼');
 assert.ok(test&&fixture.units.some(u=>u.skillNames?.includes(test.名前)));
 const duel=createV39GachaMatch([unit("eye")],"eye",unit("enemy"),()=>{},{testMagic:new Set([test])});
 const enemy=duel.active(1);
 const hp=enemy.hp;
 assert.equal(duel.attack(0,test,enemy.x),true);
 assert.equal(duel.active(1).hp,hp);
 assert.equal(m.getV39ActionBlock(duel.active(1),duel.turn(),'move'),'石化');
 console.log('PASS: petrification');
}finally{await v.close()}
