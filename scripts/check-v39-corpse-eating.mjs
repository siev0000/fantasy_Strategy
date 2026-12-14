import assert from "node:assert/strict";
import {createServer} from "vite";

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const {canV39UnitEatCorpses:canEat,consumeV39GroundCorpse:consume}=await vite.ssrLoadModule('/src/lib/v39-corpse-eating-rules.js');
assert.equal(canEat({race:"ウルフ"}),true);assert.equal(canEat({race:"ホース"}),false);
assert.equal(canEat({race:"ウルフ"},[{名前:"ウルフ",死体食:"不可"}]),false);
assert.equal(canEat({race:"新種"},[{名前:"新種",死体食:"可"}]),true);
assert.equal(canEat({race:"ウルフ",canEatCorpse:false}),false);
const enemy={id:"wolf",race:"ウルフ",x:4,y:4,hp:100,ap:100};
const state={activeWorldId:"surface",enemies:[enemy,{id:"corpse",x:5,y:4,hp:0,state:"死亡"}],
  groundLootByTile:{"5,4":{cargo:{resourcesByType:{死体:200,銀:3},equipmentInventory:[{id:"sword"}]}}}};
let result=consume(state,"wolf","5,4",1);
assert.equal(result.enemies[0].ap,70);assert.equal(result.enemies[0].lastCorpseMealTurn,1);
assert.equal(result.enemies[1].id,"corpse");assert.equal(result.enemies[1].hp,0);
assert.equal(result.groundLootByTile["5,4"].cargo.resourcesByType.死体,100);
assert.equal(result.groundLootByTile["5,4"].cargo.resourcesByType.銀,3);
assert.equal(result.groundLootByTile["5,4"].cargo.equipmentInventory[0].id,"sword");
assert.equal(consume({...state,...result},"wolf","5,4",1),null);
assert.equal(state.groundLootByTile["5,4"].cargo.resourcesByType.死体,200);
assert.equal(consume({...state,enemies:[{...enemy,ap:20}]},"wolf","5,4",1),null);
assert.equal(consume({...state,enemies:[{...enemy,hp:0}]},"wolf","5,4",1),null);
assert.equal(consume({...state,activeWorldId:"cave"},"wolf","5,4",1),null);
assert.equal(consume({...state,groundLootByTile:{}},"wolf","5,4",1),null);
assert.equal(consume(state,"wolf","8,8",1),null);
result=consume({...state,groundLootByTile:{"5,4":{resourcesByType:{死体:100,銀:3}}}},"wolf","5,4",1);
assert.equal(result.groundLootByTile["5,4"].cargo.resourcesByType.死体,undefined);
assert.equal(result.groundLootByTile["5,4"].cargo.resourcesByType.銀,3);
console.log("corpse eating: eligibility, source override, AP, 100 consumed, loot/dead-unit preservation, repeat, world and failure passed");

try {
  const [{createV39GachaMatch},{buildV39UnitEntity},{findGameDataRow}]=await Promise.all([
    vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js'),
    vite.ssrLoadModule('/src/lib/v39-unit-creation-rules.js'),
    vite.ssrLoadModule('/src/lib/game-data-registry.js')
  ]);
  const recruit=(id,race)=>buildV39UnitEntity({id,name:race,race,className:race,level:10,raceOnly:true,isNamed:false});
  const eater=recruit('eater','ゾンビ');
  const row=findGameDataRow('スキル一覧','名前','死体喰らい');
  assert.equal(row?.対象,'死体');
  const match=createV39GachaMatch([eater],eater.id,[recruit('alive','ウルフ'),recruit('dead','ウルフ')],()=>{});
  Object.assign(match.active(0),{x:3,position:[3,0],hp:50,currentHp:50,techniques:[{name:row.名前,source:row}]});
  Object.assign(match.active(1),{x:4,position:[4,0]});
  assert.equal(match.canAim(0,row),false);
  assert.equal(match.attack(0,row,3),false);
  assert.equal(match.attack(0,row,4),false);
  const corpse=match.faction(1).units[1];
  Object.assign(corpse,{x:2,position:[2,0],hp:0,currentHp:0,state:'死亡'});
  assert.equal(match.canAim(0,row),false,'a defeated reserve is outside the battlefield');
  corpse.worldId='surface';
  assert.deepEqual([...match.range(0,row).keys()],['2,0']);
  assert.equal(match.canAim(0,row),true);
  assert.equal(match.attack(0,row,2,undefined,match.active(1).id),false);
  assert.equal(match.active(0).hp,50);
  assert.equal(match.active(0).ap,100);
  corpse.hp=1;corpse.currentHp=1;corpse.state='生存';
  assert.equal(match.attack(0,row,2),false,'a revived target is no longer selectable');
  Object.assign(corpse,{hp:0,currentHp:0,state:'死亡'});
  assert.equal(match.attack(0,row,2),true);
  assert.equal(match.active(0).hp,50+row.回復);
  assert.equal(match.active(0).ap,100-row.AP消費);
  console.log('Corpse-targeted skills require a dead unit on the battlefield and heal the caster');
} finally {
  await vite.close();
}
