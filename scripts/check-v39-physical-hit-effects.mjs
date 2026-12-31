import assert from "node:assert/strict";
import {createServer} from "vite";

// Both battle paths use the real catalog. Record the layers before drawing.
const scene={add:{},textures:{},events:{once(){},off(){}}};
globalThis.localStorage={getItem:()=>null,setItem(){}};
globalThis.window={localStorage,addEventListener(){},dispatchEvent(){},
  __v39FieldRuntime:{game:{scene:{getScenes:()=>[scene]}}}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.HTMLElement=class {};
const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try{
  const {playV39MapEffect}=await vite.ssrLoadModule("/src/v39/combat/v39-effect-player.js");
  const {V39AreaEffectPlayer}=await vite.ssrLoadModule("/src/lib/v39-area-effect-player.js");
  const spark="ヒット・金属火花-v1",parry="弾き（1回）",slash="ヒット単体＋金属火花（1回）";
  const layers=[],motions=[],delays=[];
  V39AreaEffectPlayer.prototype.play=async function(request){
    if(request.displayName==="v39-hit-effect")layers.push(request);
    return true;
  };
  V39AreaEffectPlayer.prototype.waitForAreaStart=async delay=>{delays.push(delay);return true;};
  const context={player:new V39AreaEffectPlayer(scene),getScene:()=>scene,
    hitPoint:entry=>entry.point,playUnitMotion:(id,motion)=>{if(id==="target")motions.push(motion);}};
  const hit=(damage,guardAbsorbed=0)=>({hit:true,damage,guardAbsorbed});
  const entry=(result,detail={})=>({targetId:"target",x:3,y:0,hitResults:[result],total:result.damage,
    detail:{power:80,damageType:"切断",...detail}});
  async function play(ctx,hitEntries,method="剣"){
    layers.length=motions.length=delays.length=0;
    await playV39MapEffect({attacker:{id:"attacker"},attackerTile:{x:1,y:0},tileX:3,tileY:0,power:80,
      skillRow:{名前:"検証",行動:"A",攻撃手段:method},hitEntries},ctx);
    return layers.map(layer=>layer.requestedEffectName);
  }
  for(const ctx of [undefined,context]){
    assert.deepEqual(await play(ctx,[entry(hit(20))]),[slash]);
    assert.deepEqual(await play(ctx,[entry(hit(7,12))]),[slash,spark]);
    const small=layers[1].instances[0],partial=motions[0];
    assert.ok(small.x<small.flight.from.x);
    assert.deepEqual(await play(ctx,[entry(hit(0,50))]),[slash,spark,parry]);
    assert.ok(layers[1].instances[0].scalePercent>small.scalePercent);
    if(ctx)assert.ok(motions[0].height<partial.height);
    assert.deepEqual(await play(ctx,[entry(hit(0),{resistanceRate:1})]),[slash,spark]);
    assert.deepEqual(await play(ctx,[entry(hit(0),{levelReduction:80})]),[slash,spark]);
    for(const [damageType,base] of [["貫通","ヒット単体＋貫通・衝突（1回）"],["打撃","ヒット単体＋重打・炸裂（1回）"]]){
      assert.deepEqual(await play(ctx,[entry(hit(0,50),{damageType})]),[base,spark,parry]);
    }
    assert.deepEqual(await play(ctx,[entry(hit(10),{resistanceRate:.5})]),[slash]);
    assert.deepEqual(await play(ctx,[entry({...hit(0),barrierAbsorbed:50},{resistanceRate:.5})]),[slash]);
    assert.deepEqual(await play(ctx,[entry({...hit(0),resistedStatuses:["毒"]})]),[slash]);
    assert.deepEqual(await play(ctx,[entry(hit(0),{power:0,resistanceRate:1})]),[slash]);
    assert.deepEqual(await play(ctx,[entry({hit:false,damage:0})]),[]);
    for(const method of ["魔法","吐息","ブレス"])assert.deepEqual(await play(ctx,[entry(hit(0,20))],method),[]);
  }
  const right={...entry(hit(8)),point:{x:180,y:24,scale:1},hitResults:[hit(0,30),hit(8)]};
  const left={...entry(hit(0),{resistanceRate:1}),point:{x:10,y:84,scale:2}};
  await play(context,[right,left]);
  const sparks=layers.filter(layer=>layer.requestedEffectName===spark);
  assert.equal(sparks.length,1);
  const [a,b]=sparks[0].instances;
  assert.ok(a.x<a.flight.from.x&&b.x>b.flight.from.x&&b.y<b.flight.from.y);
  assert.equal(b.scalePercent,2*a.scalePercent);
  assert.equal(layers.find(layer=>layer.requestedEffectName===parry).instances.length,1);
  assert.equal(delays.length,1);
  assert.ok(delays[0]>0);
  console.log("PASS physical hits, partial/full guard, resistance, misses, exclusions, area and multiple hits");
}finally{await vite.close();}
