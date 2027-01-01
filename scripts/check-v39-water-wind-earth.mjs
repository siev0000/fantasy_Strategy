import assert from "node:assert/strict";
import {resolve} from "node:path";
import {createServer} from "vite";

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage=window.localStorage={getItem(){return null},setItem(){}};
const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try{
  const load=name=>vite.ssrLoadModule("/src/lib/"+name+".js");
  const {getGameDataRows}=await load("game-data-registry");
  const row=name=>getGameDataRows("スキル一覧").find(r=>r.名前===name);
  const {createAreaPreview}=await vite.ssrLoadModule("/@fs/"+resolve("scripts/effect-preview/area.mjs").replaceAll("\\","/"));
  const preview=createAreaPreview();
  const aim=(name,z=0,x=6,options={})=>preview.resolve(row(name),{x:4,z:0},{x,z},options);
  const levels=a=>[...new Set(a.cells.map(c=>c.z))].sort();
  for(const [name,h] of Object.entries({上昇烈風:4,塵旋風:2,竜巻:5,水上竜巻:5,噴気孔:2,溶岩の嵐:3,溶岩噴泉:5,砂竜巻:5})){
    for(const z of [0,1]){
      const a=aim(name,z),base=name==="上昇烈風"?z:0;
      assert.equal(a.pillar,true,name);
      assert.deepEqual(levels(a),Array.from({length:h},(_,i)=>base+i),name);
      const r=row(name).炸裂/10;
      assert.equal(a.cells.length,(2*Math.ceil(r)+1)*h,name);
      for(const c of a.cells)assert.equal(c.scale,Math.min(1,r+1-Math.abs(c.x-6)),name);
    }
  }
  assert.deepEqual(levels(aim("上昇烈風",2)),[2,3,4]);
  for(const [name,h] of Object.entries({異常波:3,津波:3,大津波:5,滑降風:2,岩屑雪崩:2,火砕流:2,火砕サージ:3})){
    for(const x of [2,6]){
      const a=aim(name,1,x);
      assert.deepEqual(levels(a),Array.from({length:h},(_,i)=>i),name);
      assert.deepEqual(a.cells.map(c=>[c.x,c.z]),aim(name,0,x).cells.map(c=>[c.x,c.z]));
      assert(a.cells.every(c=>Math.sign(c.x-4)===Math.sign(x-4)),name);
    }
  }
  for(const name of ["氷流の一撃","岩滑り"]){
    for(const dx of [-1,1]){
      const ground=aim(name,0,4+4*dx);
      const sky=aim(name,2,4+4*dx);
      assert.deepEqual(sky.cells.map(c=>[c.x,c.z]),[1,2,3,4].map(d=>[4+d*dx,0]),name);
      assert.equal(sky.geometry.effectRangeEnd.z,0);
      assert.equal(sky.hit,false,name);
      assert.equal(ground.hit,true,name);
    }
  }
  // The first ground target does not consume the rest of the ice stream.
  const through=aim("氷流の一撃",0,5);
  assert.deepEqual(through.geometry.effectAreaTiles.map(c=>c.x),[5,6,7,8]);
  const bomb=aim("火山弾",0,9);
  assert.deepEqual(bomb.cells.map(c=>c.x),[8,8,9,9,10,10]);
  assert.equal(bomb.geometry.aimedTile.x,9);
  const surge=aim("高潮");
  assert(surge.ground&&surge.cells.every(c=>!c.z&&c.x!==4));
  assert(surge.cells.some(c=>c.x<4)&&surge.cells.some(c=>c.x>6));
  assert.deepEqual(aim("地震").cells.map(c=>c.x),[4,5,6,7,8]);
  const start={x:5,z:0};
  assert.deepEqual(aim("塁壁",0,8,{start}).cells.map(c=>c.x),[5,6,7,8]);
  assert(aim("塁壁",1,8,{start}).error);
  assert(aim("塁壁",0,5,{start}).error);
  const fog=row("覆い隠す霧"),mist=aim(fog.名前);
  assert.equal(mist.cells.length,15);
  assert.equal(mist.hit,false);
  const updated={...fog,範囲:"炸裂",対象:"地点",炸裂:20};
  assert.deepEqual(mist.cells,preview.resolve(updated,{x:4,z:0},{x:6,z:0}).cells);
  const {createV39GachaMatch}=await vite.ssrLoadModule("/src/v39/combat/v39-gacha-match.js");
  const {buildV39UnitEntity}=await load("v39-unit-creation-rules");
  const unit=id=>buildV39UnitEntity({id,race:"スライム",className:"スライム",raceOnly:true,level:5,isNamed:false});
  const m=createV39GachaMatch([unit("a")],"a",unit("b"),()=>{},{testMagic:new Set([fog])});
  const actor=m.active(0),enemy=m.active(1);
  Object.assign(actor,{x:4,ap:100,mp:100,currentMp:100,maxMp:100});
  enemy.x=6;
  const hp=enemy.hp;
  assert(m.attack(0,fog,6,undefined,undefined,0));
  if(!m.map.fogMap?.[0]?.[6]){
    m.nextTurn();
    assert(m.attack(0,fog,6,undefined,undefined,0));
  }
  assert.equal(enemy.hp,hp);
  assert.deepEqual(m.map.fogMap[0].flatMap((f,i)=>f?[i]:[]),[4,5,6,7,8]);
  const {advanceV39Fog}=await load("v39-fog-rules");
  const expiry=m.map.fogMap[0][6].expiresAtTurn;
  advanceV39Fog(m.map,expiry-1);
  assert(m.map.fogMap[0][6]);
  advanceV39Fog(m.map,expiry);
  assert(!m.map.fogMap[0][6]);
  const {createV39CombatRuntime}=await vite.ssrLoadModule("/src/v39/combat/v39-combat.js");
  const data={w:21,h:21,grid:Array.from({length:21},()=>Array(21).fill("平地")),worldWrapEnabled:false};
  actor.x=8;actor.y=10;
  const combat=createV39CombatRuntime({getV39CombatMap:()=>data,getV39GameState:()=>m.state},document);
  const field=name=>combat.buildAreaScaleMap(data,actor,{x:9,y:10},row(name),0,m.state);
  assert.equal(field(fog.名前).size,19);
  assert.equal(field("火山弾").size,7);
  assert.equal(field("氷流の一撃").size,2);
  assert.equal(field("高潮").size,36);
  assert.equal(field("竜巻").size,19);
  assert.deepEqual([...field("津波").keys()],[...combat.buildAreaScaleMap(data,actor,{x:9,y:10},{...row("津波"),高さ:0},0,m.state).keys()]);
  console.log("PASS 水・風・地の範囲・高さ、霧設置、六角マス、地上直線、火山弾");
}finally{await vite.close();}
