import {createServer} from 'vite';
import assert from 'node:assert/strict';
import * as clock from './effect-preview/battle-clock.mjs';
{
 const steps=[0,0,0];
 steps.forEach((_,i)=>clock.repeat(()=>steps[i]++,80));
 clock.advance(Infinity,()=>steps[0]<2);
 assert.deepEqual(steps,[2,2,2],"Seeking must update body, launch, and hit together");
 assert.equal(clock.now(),160);
 clock.reset();
}
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
const {skillData}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
globalThis.window={localStorage:{getItem:()=>null,setItem(){}},dispatchEvent(){},addEventListener(){}};
try{
 const {playV39MapEffect,resolveV39GachaDrawMargin}=await vite.ssrLoadModule('/src/v39/combat/v39-effect-player.js');
 async function placement(method,from,to,extra={},context={},options={}){
  let result;
  const player={play:async request=>{result=request;if(context.playUnitMotion)request.onFrame?.({frameIndex:0});return true;}};
  const target={x:2,y:0,z:0};
  await playV39MapEffect({...target,worldX:to.x,worldY:to.y,attackerTile:{x:0,y:0,z:0},attacker:{id:"caster"},power:0,totalDurationMs:16,skillRow:{名前:"テスト",攻撃手段:method,...extra},...options},
    {player,getScene:()=>null,fighterGeometry:{torso:from,scale:1,mouthToward:()=>from},targetGeometry:{torso:to,spriteWidth:30},...context});
  if(context.inspect)return result;
  return [result.x,result.y];
 }
 const a={x:15,y:80},b={x:175,y:20};
 for(const method of ["斬撃","刺突Ⅱ","剣","打撃","武器","爪","触手攻撃"]){
  assert.deepEqual(await placement(method,a,b),[95,50],method);
  assert.deepEqual(await placement(method,b,a),[95,50],method+" reverse");
 }
 for(const method of ["射撃","投擲","斬撃波","魔法","ヒット","地面攻撃"]){
  assert.deepEqual(await placement(method,a,b),[175,20],method);
 }
 assert.deepEqual(await placement("武器",a,b,{射撃:1}),[175,20]);
 assert.deepEqual(await placement("牙",a,b),[15,80]);
 assert.deepEqual(await placement("刺突",a,b,{},{contactAttack:false}),[175,20]);
 assert.deepEqual(await placement("特殊攻撃",a,b,{},{contactAttack:true}),[95,50]);
 assert.deepEqual(await placement("刺突",a,b,{},{targetGeometry:null}),[175,20]);
 assert.deepEqual(await placement("刺突",a,b,{},{},{attackArea:true}),[175,20]);
 const {buildV39UnitMotionFrames,sampleV39UnitMotionFrame}=await vite.ssrLoadModule('/src/lib/v39-unit-motion.js');
 const {readSheetPlayback,bundledSheetPlayback,resolveV39DrawMargin}=await vite.ssrLoadModule('/src/lib/v39-sheet-playback.js');
 const file="sheets/直線突きⅡ・2回（大）.webp";
 const config={format:"battle-effect",version:1,file,width:256,height:256,columns:6,frames:6,fps:12,placement:"thrust",start:.1,end:.92};
 assert.equal(readSheetPlayback({...config,end:.1},file),null);
 assert.equal(readSheetPlayback(config,"sheets/別名.webp"),null);
 assert.equal(readSheetPlayback(config,file),config);
 assert.equal(readSheetPlayback({...config,drawMargin:-1},file),null);
 assert.equal(readSheetPlayback({...config,drawMargin:0},file).drawMargin,0);
 assert.equal(resolveV39DrawMargin(config),0);
 assert.equal(resolveV39DrawMargin(config,{skillRow:{範囲:"単体",炸裂:20}}),.5);
 assert.equal(resolveV39DrawMargin(config,{skillRow:{範囲:"直線"}}),.5);
 assert.equal(resolveV39DrawMargin(config,{skillRow:{範囲:"単体"}}),0);
 assert.equal(resolveV39GachaDrawMargin({attacker:{},skillRow:skillData.find(x=>x.名前==="地震"),attackArea:true}),.5);
 const hex=async drawMargin=>placement("打撃",a,b,{},{inspect:true,fighterGeometry:null,sheet:{placement:"impact",drawMargin}},
   {areaTiles:[{x:1,y:1},{x:2,y:1}]});
 const hexBase=await hex(0),hexAuto=await hex(undefined);
 assert.equal(hexAuto.fitDiameterPx,hexBase.fitDiameterPx+62);
 assert.equal(hexAuto.x,hexBase.x);
 assert.equal(hexAuto.y,hexBase.y);
 assert.equal(resolveV39DrawMargin(config,{attackArea:false,effectAreaTiles:[a,b]}),0);
 assert.equal(resolveV39DrawMargin(config,{attackArea:true,areaTiles:[a]}),.5);
 assert.equal(resolveV39DrawMargin(config,{areaTiles:[a,b]}),.5);
 const override=await placement("打撃",a,b,{},{inspect:true,sheet:{placement:"impact",drawMargin:.25}});
 assert.equal(override.drawMarginPx,15.5);
 const square={attackArea:true,effectAreaTiles:[{x:0,y:0,z:1},{x:4,y:0,z:3}]};
 const blast=async (drawMargin,extra={},placementType="impact")=>placement("魔法",a,b,extra,
  {inspect:true,sheet:{placement:placementType,anchorY:1,drawMargin}},square);
 for(const form of ["impact","column"]){
  const padded=await blast(undefined,{},form),base=await blast(0,{},form);
  assert.equal(base.stretchLengthPx,5*62);
  assert.equal(padded.stretchLengthPx,6*62);
  assert.equal(padded.fitDiameterPx,4*62);
  assert.equal(padded.y,base.y);
  assert.equal(padded.drawMarginPx,0);
  const air=await blast(.75,{高度:"空中"},form);
  assert.equal(air.stretchLengthPx,6.5*62);
  assert.equal(air.fitDiameterPx,3.75*62);
  assert.equal(air.y+air.fitDiameterPx/2,base.y+base.fitDiameterPx/2);
 }
 assert.equal(square.effectAreaTiles.length,2);
 assert.equal(bundledSheetPlayback("直線突きⅡ・2回（大）").placement,"thrust");
 for(const [from,to] of [[a,b],[b,a],[{x:31,y:37},{x:279,y:37}]]){
  for(const method of ["槍","刺突"]){
   let frames;
   const ctx={inspect:true,playUnitMotion(id,motion,vector){
    if(id==="caster")frames=buildV39UnitMotionFrames(motion,vector,62);
    return {finished:Promise.resolve()};
   }};
   const run=async sheet=>placement(method,from,to,{射程:40},{...ctx,sheet},{totalDurationMs:500});
   const original=await run(undefined);
   const preview=await run(config);
   assert.equal(preview.x,original.x);
   assert.equal(preview.stretchLengthPx,original.stretchLengthPx);
   const length=Math.hypot(to.x-from.x,to.y-from.y);
   for(const axis of ["x","y"]){
    const unit=(to[axis]-from[axis])/length;
    assert.ok(Math.abs(preview[axis]+unit*.42*preview.stretchLengthPx-to[axis])<.001);
    const step=sampleV39UnitMotionFrame(frames,.6);
    const expected=unit*(length-1.45*62);
    if(axis==="x")assert.ok(Math.abs(step.x-expected)<.01);
    else assert.ok(step.y<=expected+.01&&step.y>=expected-6.21); // existing lunge lift
    assert.ok(Math.abs(frames.at(-1)[axis])<.001);
   }
  }
 }
 const tentacle=await placement("触手攻撃",a,b,{射程:40},{inspect:true,sheet:bundledSheetPlayback("触手突き（吸盤型）（1回）")});
 assert.ok(tentacle.stretchLengthPx>160);
 const ranged=await placement("射撃",a,b,{射撃:1},{inspect:true,sheet:bundledSheetPlayback("矢（1回）")});
 assert.deepEqual(ranged.sheetTravel.from,a);
 assert.equal(ranged.stretchLengthPx,undefined);
 // The sheet contains the bolt from start to end. Never send the entire bolt as a projectile.
 const spark=skillData.find(row=>row.名前==="放電");
 const bolt={...config,placement:"extend",start:.236,end:.764};
 for(const [from,to] of [[a,b],[b,a],[a,{x:15,y:10}],[a,{x:77,y:80}]]){
  const req=await placement("魔法",from,to,spark,{inspect:true,sheet:bolt});
  assert.ok(!req.flight&&!req.sheetTravel&&!req.instances);
  const half=req.stretchLengthPx*(bolt.end-.5)*(req.sequenceSources[0].stepTransform?.flipX?-1:1);
  const dx=half*Math.cos(req.angleDeg*Math.PI/180),dy=half*Math.sin(req.angleDeg*Math.PI/180);
  assert.ok(Math.hypot(req.x+dx-to.x,req.y+dy-to.y)<1e-6);
  assert.ok(Math.abs(Math.hypot(req.x-dx-from.x,req.y-dy-from.y)-.18*62)<1e-6);
 }
 const {gachaEffectCenter}=await vite.ssrLoadModule('/src/lib/v39-effect-area-geometry.js');
 const points=[{x:4,y:0,z:2},{x:3,y:0,z:1},{x:2,y:0,z:0}];
 const segment=await placement("魔法",a,b,{...spark,範囲:"ライン",範囲検証:"segment"},{inspect:true,sheet:bolt},
  {attackArea:true,effectAreaTiles:points,aimedTile:points.at(-1)});
 const start=gachaEffectCenter(points[0]),end=gachaEffectCenter(points.at(-1));
 assert.ok(!segment.flight&&segment.sequenceSources[0].stepTransform.flipX);
 assert.ok(Math.abs(segment.x-(start.x+end.x)/2)<1e-6&&Math.abs(segment.y-(start.y+end.y)/2)<1e-6);
 assert.ok(Math.abs(segment.stretchLengthPx*(bolt.end-bolt.start)-Math.hypot(end.x-start.x,end.y-start.y))<1e-6);
 const net=await placement("魔法",a,b,{...spark,名前:"雷網",範囲:"ライン"},{inspect:true,sheet:bolt},
  {attackArea:true,effectAreaTiles:points,aimedTile:points.at(-1)});
 assert.deepEqual([net.x,net.y,net.stretchLengthPx],[segment.x,segment.y,segment.stretchLengthPx]);
 // A blocked axis must not squash a fan whose other branches still reach the last column.
 for(const facing of [1,-1]){
  const tile=(d,z)=>({x:5+d*facing,y:0,z});
  const from=gachaEffectCenter(tile(0,0)),to=gachaEffectCenter(tile(1,0));
  const sheet={...bolt,id:"thunder-streamer",start:.1788,end:.8212};
  const emit=tiles=>placement("魔法",from,to,{...spark,名前:"前駆放電",範囲:"放射"},
   {inspect:true,sheet},{attackerTile:tile(0,0),attackArea:true,effectAreaTiles:tiles,aimedTile:tile(1,0),effectRangeEnd:tile(1,0)});
  const near=await emit([tile(1,0)]);
  const fan=await emit([tile(1,0),tile(2,1),tile(4,2)]);
  assert.ok(fan.stretchLengthPx>near.stretchLengthPx*3);
  assert.ok(Math.abs((fan.fitDiameterPx-near.fitDiameterPx)*(sheet.end-sheet.start)-2*62)<1e-6);
  assert.equal(!!fan.sequenceSources[0].stepTransform?.flipX,facing<0);
  assert.ok(fan.angleDeg*facing<0);
  const h=fan.stretchLengthPx*(sheet.end-.5)*facing,rad=fan.angleDeg*Math.PI/180;
  assert.ok(Math.abs(Math.hypot(fan.x-h*Math.cos(rad)-from.x,fan.y-h*Math.sin(rad)-from.y)-.18*62)<1e-6);
 }
 const freezeRow=skillData.find(x=>x.名前==="凍結");
 for(const [spriteWidth,spriteHeight,foot] of [[74,108,68],[160,196,-56],[180,66,68]]){
  const torso={x:175,y:foot-spriteHeight/2};
  const frozen=await placement("魔法",a,b,freezeRow,{inspect:true,targetGeometry:{torso,spriteWidth,spriteHeight}});
  const sheet=frozen.sequenceSources[0].sheet;
  assert.equal(sheet.id,"magic-cs-274");
  assert.equal(frozen.x,torso.x);
  assert.ok(!frozen.flight);
  assert.equal(frozen.stretchLengthPx,spriteWidth*sheet.fitTarget.width);
  assert.equal(frozen.fitDiameterPx,spriteHeight*sheet.fitTarget.height);
  assert.ok(Math.abs(frozen.y+(sheet.anchorY-.5)*frozen.fitDiameterPx-foot)<.001);
  assert.equal(readSheetPlayback({...sheet,fitTarget:{width:1,height:-1}},sheet.file),null);
 }
 for(const [from,to] of [[a,b],[b,a]]){
  const sheet={id:"thunder-contact",placement:"column",fitTarget:{width:3.5,height:1.78},anchorY:.5+.5/1.78};
  const motions=[];
  const req=await placement("魔法",from,to,{名前:"放電接触",対象:"敵",射程:0,雷:50,効果:"感電"},
   {inspect:true,sheet,targetGeometry:{torso:to,spriteWidth:40,spriteHeight:80},
    playUnitMotion(id,motion){motions.push(motion);return {finished:Promise.resolve()};}});
  assert.equal(req.x,to.x);
  assert.ok(!req.flight);
  assert.equal(!!req.sequenceSources[0].stepTransform?.flipX,from.x>to.x);
  assert.ok(motions.some(m=>m.phase==="release"),JSON.stringify(motions));
 }
 const column=await placement("魔法",a,b,skillData.find(x=>x.名前==="酸の落流"),{inspect:true});
 assert.ok(column.fitDiameterPx>column.stretchLengthPx&&!column.flight);
 const ground=await placement("魔法",a,b,skillData.find(x=>x.名前==="地震"),{inspect:true},{attackArea:true,areaTiles:[0,1,2,3].map(x=>({x,y:0,z:0}))});
 assert.equal(ground.stretchLengthPx,310);
 const {V39AreaEffectPlayer}=await vite.ssrLoadModule('/src/lib/v39-area-effect-player.js');
 const {groundPlanes}=await vite.ssrLoadModule('/src/lib/v39-ground-planes.js');
 const {beamPlanes}=await vite.ssrLoadModule('/src/lib/v39-beam-planes.js');
 // One burst per landing, even with multiple victims. The sphere travels
 // without being stretched, in both directions, including on a miss.
 for(const facing of [1,-1]){
  const from={x:5,y:0,z:0},to={x:5+4*facing,y:0,z:0};
  const row={...skillData.find(r=>r.名前==="火球"),範囲:"炸裂",炸裂:10,対象:"地点"};
  const end=gachaEffectCenter(to);
  const shot=await placement("魔法",gachaEffectCenter(from),end,row,{inspect:true},
   {attackerTile:from,aimedTile:to,attackArea:true,radialArea:true,effectAreaTiles:[to,{...to,z:1}],hitEntries:[]});
  const parts=beamPlanes(shot,key=>key);
  assert.equal(parts.length,3);
  const [orb,launch,hit]=parts;
  assert.equal(orb.stretchLengthPx,undefined);
  assert.equal(orb.x,launch.x);
  assert.ok(Math.abs(hit.x-end.x)<.001);
  assert.ok(Math.abs(orb.x+orb.frameOffsets.at(-1).x-hit.x)<.001);
  assert.equal(orb.fitDiameterPx,3.1*62);
 }
 for(const name of ["冷気の光線","凍結光線","氷柱弾"]){
  const row=skillData.find(r=>r.名前===name);
  const cast=await placement("魔法",a,b,row,{inspect:true,hitPoint:()=>b,
    targetGeometry:{torso:b,spriteHeight:136,spriteWidth:66}},{hitEntries:[{x:2,y:0,total:1}]});
  const layers=beamPlanes(cast,key=>key);
  assert.equal(layers.length,3,name);
  assert.equal(layers[2].x,b.x);
  assert.equal(layers[2].angleDeg,0);
  if(name==="氷柱弾"){
   assert.equal(cast.showPreviousFrameGhost,false);
   assert.equal(layers[0].frameOffsets.length,5);
  }else assert.ok(layers[2].fitDiameterPx>2.8*62);
 }
 for(const name of ["海中氷柱","巨大氷柱"]){
  const cast=await placement("魔法",a,b,skillData.find(r=>r.名前===name),
    {inspect:true,targetGeometry:{torso:b,spriteHeight:108,spriteWidth:70}});
  assert.ok(cast.fitDiameterPx>108*2.5,name);
  assert.equal(cast.x,b.x);
  const sheet=cast.sequenceSources[0].sheet;
  assert.ok(Math.abs(cast.y+(sheet.anchorY-.5)*cast.fitDiameterPx-b.y-54)<.01);
 }
 const discharge=skillData.find(r=>r.名前==="電弧放電");
 const near={x:70,y:50},far={x:275,y:50},startBolt={x:25,y:50};
 const targets=[near,far,near,{x:90,y:50}].map((point,i)=>({x:i,y:0,point,hitResults:[{hit:i!==3}]}));
 const boltRequest=(row,from,to,entries)=>placement("魔法",from,to,row,
    {inspect:true,hitPoint:e=>e.point},{hitEntries:entries});
 for(const name of ["熱線","電漿熱線","溶解の熱線","雷誘導"]){
  const row=skillData.find(r=>r.名前===name);
  const single=name==="雷誘導";
  const shot=await boltRequest(row,startBolt,far,single?[targets[1]]:targets);
  const layers=beamPlanes(shot,key=>key);
  assert.equal(layers.length,single?3:4,name);
  assert.equal(layers[0].sequenceSources[0].src,"beam/"+name+".body.webp");
  assert.equal(layers[1].y,startBolt.y);
  assert.equal(layers.at(-1).x,far.x);
  assert.ok(layers.slice(1).every(layer=>layer.stretchLengthPx===undefined));
  if(single)assert.ok(Math.abs(shot.fitDiameterPx*.68*.88/2-62)<1e-6);
  else assert.ok(layers[2].sourceFrameAdvance>layers[3].sourceFrameAdvance);
 }
 for(const name of ["放射熱線","冷気放射","神息"])for(const facing of [1,-1]){
  const tile=(d,z)=>({x:5+d*facing,y:0,z});
  const from=gachaEffectCenter(tile(0,0)),to=gachaEffectCenter(tile(1,0));
  const row=skillData.find(r=>r.名前===name);
  const fan=await placement("魔法",from,to,row,{inspect:true,hitPoint:()=>to},
   {attackerTile:tile(0,0),aimedTile:tile(1,0),attackArea:true,effectAreaTiles:[tile(1,0),tile(5,2)],
    effectRangeEnd:tile(1,0),hitEntries:[{...tile(1,0),total:1}]});
  const parts=beamPlanes(fan,key=>key);
  assert.ok(Math.abs(fan.angleDeg)<1e-6);
  assert.deepEqual(parts.map(p=>p.frameHalf),["top","bottom",undefined,undefined]);
  assert.ok(parts[0].fitDiameterPx>parts[1].fitDiameterPx);
  assert.equal(parts[2].y,from.y);
  assert.equal(parts[3].x,to.x);
 }
 for(const facing of [1,-1]){
  const tile=(d,z=0)=>({x:5+facing*d,y:0,z});
  const from=gachaEffectCenter(tile(0)),to=gachaEffectCenter(tile(4));
  for(const name of ["水力","川の鞭","風噴流","氷流の一撃","岩滑り","火山弾"]){
   const skill=skillData.find(row=>row.名前===name);
   const line=skill.範囲==="直線",burst=skill.範囲==="炸裂";
   const torso={x:to.x,y:to.y-26};
   const shot=await placement("魔法",from,torso,skill,{inspect:true,hitPoint:()=>torso},
    {attackerTile:tile(0),aimedTile:tile(4),attackArea:line||burst,
     effectRangeEnd:line?tile(4):undefined,effectAreaTiles:burst?[tile(3),tile(4),tile(5)]:[],
     hitEntries:burst?[]:[{...tile(4),total:1}]});
   const layers=beamPlanes(shot,key=>key);
   assert.equal(layers.length,3,name);
   const [body,launch,hit]=layers;
   assert.equal(body.sequenceSources[0].src,"beam/"+name+".body.webp");
   assert.ok(Math.abs(hit.x-to.x)<.001,name);
   assert.ok(Math.abs(launch.x-from.x)<.2*62,name);
   if(skill.高度==="地上"){
    assert.equal(launch.y,hit.y);
    assert(hit.y>to.y&&hit.y<to.y+31);
    assert.ok(Math.abs(shot.angleDeg)<.001);
   }else if(!burst)assert.equal(hit.y,torso.y);
   if(burst){
    assert.equal(hit.y,to.y);
    const offsets=body.frameOffsets;
    assert(offsets.some(o=>o.y< -62));
    assert.ok(Math.abs(body.x+offsets.at(-1).x-hit.x)<.001);
    assert.ok(Math.abs(body.y+offsets.at(-1).y-hit.y)<.001);
    const sheet=body.sequenceSources[0].sheet;
    assert.equal(readSheetPlayback({...sheet,beam:{...sheet.beam,arcHeight:-1}},sheet.file),null);
   }
  }
 }
 const pierced=await boltRequest(discharge,startBolt,far,targets);
 const split=beamPlanes(pierced,key=>key);
 assert.equal(split.length,4);
 assert.equal(split[0].sequenceSources[0].src,"beam/電弧放電.body.webp");
 assert.equal(split[1].x,startBolt.x+.18*62);
 assert.equal(split[1].y,startBolt.y);
 assert.deepEqual(split.slice(2).map(p=>p.x),[near.x,far.x]);
 assert.ok(split[2].sourceFrameAdvance>split[3].sourceFrameAdvance);
 assert.equal(split[3].sourceFrameAdvance,0);
 assert.equal(beamPlanes(pierced,()=>null),null);
 assert.equal(beamPlanes({...pierced,beamHits:[]},key=>key).length,2);
 for(const [from,to] of [[a,b],[b,a],[a,{x:15,y:10}],[a,{x:77,y:80}]]){
  const shot=await boltRequest(spark,from,to,[{x:1,y:0,total:1,point:to}]);
  const layers=beamPlanes(shot,key=>key);
  assert.equal(layers.length,3);
  assert.equal(layers[2].stretchLengthPx,undefined);
  assert.equal(layers[2].fitDiameterPx,3.2*62);
  assert.equal(layers[1].fitDiameterPx,2.6*62);
  assert.ok(Math.abs(Math.hypot(layers[1].x-from.x,layers[1].y-from.y)-.18*62)<1e-6);
  assert.ok((layers[1].x-from.x)*(to.x-from.x)+(layers[1].y-from.y)*(to.y-from.y)>0);
 }
 const arcSheet=pierced.sequenceSources[0].sheet;
 assert.equal(readSheetPlayback({...arcSheet,planes:arcSheet.planes.slice(1)},arcSheet.file),null);
 assert.equal(readSheetPlayback({...arcSheet,beam:{...arcSheet.beam,hitSize:0}},arcSheet.file),null);
 const anchor=ground.sequenceSources[0].sheet.anchorY;
 assert.ok(Math.abs(ground.y+(anchor-.5)*ground.fitDiameterPx-68)<.001);
 // Fire pillars use their authored height even if the input footprint
 // contains only the base. Transparent sheet padding must not lift the root.
 for(const [name,w,h] of [["火災旋風",.55,.66],["炎の嵐",.84,.66],["核火山",.72,.76]]){
  const row=skillData.find(r=>r.名前===name);
  const caster={x:0,y:0,z:0},target={x:3,y:0,z:0};
  const cells=[2,3,4].map(x=>({...target,x}));
  const shot=await placement("魔法",gachaEffectCenter(caster),gachaEffectCenter(target),row,{inspect:true},
   {attackArea:true,attackerTile:caster,aimedTile:target,radialArea:true,effectAreaTiles:cells});
  const sheet=shot.sequenceSources[0].sheet;
  assert.ok(Math.abs(shot.y+(sheet.anchorY-.5)*shot.fitDiameterPx-68)<.001,name);
  assert.ok(Math.abs(shot.fitDiameterPx*h-(Math.min(5,row.高さ)+.5)*62)<.001,name);
  assert.ok(Math.abs(shot.stretchLengthPx*w-3.5*62)<.001,name);
 }
 // The blue jet rises from the aimed altitude, even when combat only
 // supplies the footprint. Never extend the visible fan past the sky.
 const jetRow=skillData.find(row=>row.名前==="青色噴流");
 for(const z of [0,2,4]){
  const caster={x:0,y:0,z:0},target={x:3,y:0,z};
  const cells=[2,3,4].map(x=>({...target,x}));
  const jet=await placement("魔法",gachaEffectCenter(caster),gachaEffectCenter(target),jetRow,{inspect:true},
   {attackArea:true,attackerTile:caster,aimedTile:target,radialArea:true,effectAreaTiles:cells});
  const sheet=jet.sequenceSources[0].sheet;
  assert.equal(sheet.id,"thunder-blue-jet");
  assert.ok(Math.abs(jet.y+(sheet.anchorY-.5)*jet.fitDiameterPx-(68-z*62))<.001);
  assert.ok(Math.abs(jet.fitDiameterPx*.704-(Math.min(4,5-z)+.5)*62)<.001);
  assert.equal(cells.length,3);
 }
 // One fixed-size projectile, with a separate contact at each hit.
 for(const name of ["突風","円盤石","水晶片","水晶槍"]){
  const row=skillData.find(r=>r.名前===name);
  let diameter;
  for(const distance of [1,-4]){
   const from={x:5,y:0,z:0},to={...from,x:5+distance};
   const end=gachaEffectCenter(to);
   const shot=await placement("魔法",gachaEffectCenter(from),end,row,
    {inspect:true,hitPoint:()=>end},{attackerTile:from,aimedTile:to,hitEntries:[{...to,total:1}]});
   const layers=beamPlanes(shot,key=>key);
   assert.equal(layers.length,3,name);
   const [body,,impact]=layers;
   diameter??=body.fitDiameterPx;
   assert.equal(body.fitDiameterPx,diameter);
   assert.equal(body.stretchLengthPx,undefined);
   assert.equal(shot.showPreviousFrameGhost,false);
   assert.ok(Math.abs(body.x+body.frameOffsets.at(-1).x-end.x)<.001);
   assert.equal(impact.x,end.x);
  }
 }
 for(const facing of [-1,1]){
  const caster={x:5,y:0,z:0},target={...caster,x:5+facing*4};
  const cells=Array.from({length:4},(_,i)=>({...caster,x:5+facing*(i+1)}));
  const end=gachaEffectCenter(target);
  for(const name of ["地割れ","溶岩の波","土波","火山泥流","濁流","土石流","山越風","風前線"]){
   const row=skillData.find(r=>r.名前===name);
   const radial=name==="山越風";
   const cast=await placement("魔法",gachaEffectCenter(caster),end,row,{inspect:true},
    {attackArea:true,attackerTile:caster,aimedTile:target,effectAreaTiles:cells,radialArea:radial});
   const source=cast.sequenceSources[0];
   assert.equal(!!source.stepTransform?.flipX,facing<0,name);
   if(radial){
    const [,start,hit]=beamPlanes(cast,key=>key);
    assert.ok(cast.stretchLengthPx>0&&start.y<end.y&&facing*(end.x-start.x)>0);
    assert.deepEqual([hit.x,hit.y],[end.x,end.y]);
   }else if(name==="風前線"){
    assert.ok(cast.stretchLengthPx>4*62);
   }else{
    assert.ok(Math.abs(cast.y+(source.sheet.anchorY-.5)*cast.fitDiameterPx-68)<.001,name);
    assert.equal(cast.stretchLengthPx,5*62);
   }
  }
 }
 // Fire front is a single travelling strip in either direction. Both
 // passes use the same scale and the floor covers -0.5 to +1 tile.
 const frontRow=skillData.find(r=>r.名前==="火勢前線");
 for(const facing of [-1,1]){
  const caster={x:facing>0?1:10,y:0,z:0};
  const cells=Array.from({length:6},(_,i)=>({...caster,x:caster.x+facing*(i+1)}));
  const target=cells.at(-1);
  const cast=await placement("魔法",gachaEffectCenter(caster),gachaEffectCenter(target),frontRow,{inspect:true},
   {attackArea:true,attackerTile:caster,aimedTile:target,effectAreaTiles:cells});
  const parts=groundPlanes(cast,key=>key);
  assert.equal(parts.length,2);
  assert.deepEqual(parts.map(p=>p.sequenceSources[0].src),["ground/火勢前線.floor.webp","ground/火勢前線.raised.webp"]);
  for(const part of parts){
   assert.equal(part.y,68);
   assert.equal(part.x,cast.x);
   assert.equal(part.fitDiameterPx,2*62/.88);
   assert.equal(part.stretchLengthPx,cast.stretchLengthPx/.88);
   assert.equal(!!part.sequenceSources[0].stepTransform?.flipX,facing<0);
  }
 }
 // A clipped circle must keep both its radius and a round charge on the caster tile.
 for(const x of [0,5,11]){
  const cell=x=>({x,y:0,z:0}),aim=cell(x),caster=cell(x<5?x+4:x-4);
  const cells=Array.from({length:12},(_,i)=>cell(i)).filter(t=>Math.abs(t.x-x)<=2);
  const cast=await placement("魔法",gachaEffectCenter(caster),gachaEffectCenter(aim),
   skillData.find(row=>row.名前==="氷震"),{inspect:true},
   {attackArea:true,attackerTile:caster,aimedTile:aim,effectAreaTiles:cells});
  const parts=groundPlanes(cast,key=>key);
  assert.equal(parts.length,2);
  for(const part of parts)assert.equal(part.x,gachaEffectCenter(aim).x);
  assert.equal(!!parts[0].frameWindowX,x!==5);
 }
 const burstRow=skillData.find(row=>row.名前==="火花放電");
 for(const x of [0,3,6,11]){
  const cell=x=>({x,y:0,z:0}),caster=cell(x);
  const cells=Array.from({length:12},(_,i)=>cell(i)).filter(t=>t.x!==x&&Math.abs(t.x-x)<=4);
  const target=cells.at(-1);
  const cast=await placement("魔法",gachaEffectCenter(caster),gachaEffectCenter(target),burstRow,{inspect:true},
    {attackArea:true,attackerTile:caster,aimedTile:target,radialArea:true,effectAreaTiles:cells});
  const [floor,charge]=groundPlanes(cast,key=>key);
  assert.equal(floor.sequenceSources[0].src,"ground/火花放電.floor.webp");
  assert.equal(charge.sequenceSources[0].src,"ground/火花放電.raised.webp");
  assert.equal(floor.x,gachaEffectCenter(caster).x);
  assert.equal(charge.x,floor.x);
  assert.equal(charge.y,68);
  assert.equal(charge.stretchLengthPx,charge.fitDiameterPx);
  assert.equal(floor.stretchLengthPx,10*62/.88);
  assert.equal(floor.fitDiameterPx,2*62/.88);
  const [lo,hi]=floor.frameWindowX;
  assert.ok(Math.abs(floor.x+(lo-.5)*floor.stretchLengthPx-(x===0?0:(Math.max(0,x-4)-.5)*62))<1e-5);
  assert.ok(Math.abs(floor.x+(hi-.5)*floor.stretchLengthPx-Math.min(12*62,(x+5.5)*62))<1e-5);
  if(x===0||x===11)assert.ok(charge.frameWindowX[0]<.5&&charge.frameWindowX[1]>.5);
 }
 const layers=groundPlanes(ground,key=>key);
 assert.equal(layers.length,2);
 for(const tiles of [1,4,8,12]){
  const burst=groundPlanes({...ground,stretchLengthPx:tiles*62,planeURLs:["floor","rocks"]},key=>key);
  assert.equal(burst.length,2);
  assert.equal(burst[0].stretchLengthPx,tiles*62);
  assert.equal(burst[1].x,ground.x);
  assert.equal(burst[1].stretchLengthPx,Math.min(tiles,3.6)*62);
  assert.equal(burst[1].sequenceSources[0].src,"rocks");
 }
 assert.equal(layers[0].fitDiameterPx,62*2.2);
 const {gachaGroundLayout}=await vite.ssrLoadModule('/src/lib/v39-gacha-field-artwork.js');
 const {projectV39GachaEffectCamera}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-effects.js');
 for(const tile of [24,59.4,100]){
  const {surfaceY,footY,front,back}=gachaGroundLayout(300,tile);
  assert.equal(surfaceY,300-1.5*tile);
  assert.equal(footY,300-tile);
  assert.ok(Math.abs(front-tile)<1e-6&&Math.abs(back-.5*tile)<1e-6);
  for(const artHeight of [tile*.84,tile*1.6]){
   const game={height:366,groundHeight:artHeight-back,verticalOffset:surfaceY+artHeight-366};
   const editor={height:300,groundHeight:front};
   for(const view of [game,editor]){
    const cam=projectV39GachaEffectCamera({...view,tileWidth:tile,tileHeight:tile,offset:0});
    assert.ok(Math.abs((68-cam.scrollY)*cam.zoomY-footY)<1e-6);
   }
  }
 }
 for(const [name,height] of [["大地震",2.2],["氷震",.94],["地面衝撃",.94]]){
  const split=groundPlanes({...ground,previewSheet:bundledSheetPlayback(name)},key=>key);
  assert.equal(split.length,name==="大地震"?2:3);
  assert.equal(split[0].fitDiameterPx,62*height);
 }
 assert.equal(layers[0].stretchLengthPx,310);
 for(const part of layers){
  assert.ok(Math.abs(part.y+(anchor-.5)*part.fitDiameterPx-68)<.001);
  if(part!==layers[0])assert.equal(part.stretchLengthPx,part.fitDiameterPx);
 }
 assert.equal(groundPlanes(ground,()=>null),null);
 assert.equal(groundPlanes({...ground,stretchLengthPx:undefined},key=>key),null);
 const areaPlayer=new V39AreaEffectPlayer({add:{},textures:{}});
 const proto=Object.getPrototypeOf(V39AreaEffectPlayer.prototype);
 const orig=proto.play;
 const starts=[],loads=[];
 try{
  areaPlayer.loadTexture=async src=>{loads.push(src);return "ok"};
  proto.play=async function(req){starts.push(req);return true};
  await areaPlayer.play({...pierced,onFrame:()=>{}});
  assert.equal(loads.length,3);
  assert.equal(starts.length,4);
  assert.equal(starts.filter(q=>q.onFrame).length,1);
  assert.equal(starts[0].stretchLengthPx,pierced.stretchLengthPx);
  starts.length=0;loads.length=0;
  await areaPlayer.play(ground);
  assert.equal(loads.length,2);
  assert.equal(starts.length,layers.length);
  assert.ok(loads[0].endsWith(".floor.webp")&&loads[1].endsWith(".raised.webp"));
  assert.equal(starts.filter(q=>q.onFrame).length,1);
  assert.ok(starts.every(q=>q.totalDurationMs===ground.totalDurationMs));
  starts.length=0;
  await areaPlayer.play({...ground,planeURLs:["blob:floor","blob:raised"]});
  assert.deepEqual(starts.map(q=>q.sequenceSources[0].src),["blob:floor","blob:raised"]);
  starts.length=0;
  const {shakeCues,shakeOffset}=await vite.ssrLoadModule('/src/lib/v39-screen-shake.js');
  const quake=ground.sequenceSources[0].sheet;
  assert.deepEqual(shakeCues(quake).map(c=>c.frame),[17]);
  assert.deepEqual(shakeCues(bundledSheetPlayback("大地震")).map(c=>c.frame),[16,25,33]);
  assert.deepEqual(shakeCues({...quake,shake:[]}),[]);
  assert.deepEqual(shakeCues(bundledSheetPlayback("氷震")),[]);
  assert.deepEqual(shakeOffset(shakeCues(quake),24,12,100),[0,0]);
  const children=[true,true,false].map(active=>({matches:()=>active,style:{translate:""}}));
  const stage={children,style:{getPropertyValue:()=>"50px"}};
  areaPlayer.scene.sys={game:{canvas:{closest:()=>stage}}};
  for(const previewSheet of [undefined,{...quake,shake:[{frame:17,seconds:.5,strength:10,hz:6,axis:"x"}]}]){
   proto.play=async req=>{
    if(req.onFrame){
     req.onFrame({frameIndex:15});
     assert.equal(children[0].style.translate,"");
     req.onFrame({frameIndex:16});
     const delta=previewSheet?"5px 0px":"0px 4px";
     assert.deepEqual(children.map(x=>x.style.translate),[delta,delta,""]);
    }
    return true;
   };
   await areaPlayer.play({...ground,previewSheet,onFrame:undefined});
   assert.ok(children.every(x=>!x.style.translate));
  }
  proto.play=async function(req){starts.push(req);return true};
  areaPlayer.loadTexture=async()=>{throw Error("missing plane")};
  await areaPlayer.play(ground);
  assert.equal(starts.length,1);
  assert.equal(starts[0].sequenceSources[0].src,ground.sequenceSources[0].src);
 }finally{proto.play=orig;areaPlayer.destroy()}
 assert.ok(!ground.flight);
 console.log('Contact reach, mirrored movement, ground anchor and excluded attacks passed');
}finally{await vite.close()}
