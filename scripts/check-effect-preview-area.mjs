import assert from "node:assert/strict";
import {createServer} from 'vite';
const v=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
globalThis.window={setTimeout(){},localStorage:{getItem:()=>null},dispatchEvent(){},addEventListener(){}};globalThis.document={querySelector:()=>null,getElementById:()=>null,addEventListener(){}};
globalThis.HTMLElement=class {};globalThis.localStorage=window.localStorage;try{
const {skillData}=await v.ssrLoadModule('/src/lib/game-data-registry.js');
const {createV39GachaMatch}=await v.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
const {createAreaPreview}=await v.ssrLoadModule('/@fs/'+process.cwd().replaceAll('\\','/')+'/scripts/effect-preview/area.mjs');

const api=createAreaPreview(),row=skillData.find(x=>x.名前==="地震");
assert.ok(row);
const before=JSON.stringify(row),caster={x:3,z:0},target={x:5,z:0};
const unit=id=>({id,name:id,SIZ:170,hp:100,maxHp:100,status:{SIZ:170,HP:100}});
const match=createV39GachaMatch([unit("caster")],"caster",unit("defender"),()=>{});
for(const [side,{x,z}] of [caster,target].entries()){
  const u=match.active(side);
  Object.assign(u,{x,position:[x,0]});
  match.map.gachaAltitudes[u.id]=z;
}
const expected=match.previewArea(0,row,target.x,target.z);
const auto=api.resolve(row,caster,target);
assert.deepEqual(auto.geometry.effectAreaTiles,[...expected.cells.values()].filter(c=>!c.blocked||c.structure).map(({x,y,z})=>({x,y,z})));
const manual=(shape,opts={})=>api.resolve(row,caster,target,{shape,...opts});
for(const shape of ["single","ground","around","all","line","fan","front","column","row","segment"]){
  assert.ok(manual(shape,{start:{x:4,z:0}}).cells.length,shape);
}
const net={...skillData.find(r=>r.名前==="雷網"),範囲:"ライン"};
assert.equal(api.isSegment(net),true);
assert.equal(api.isSegment({...net,名前:"前駆放電"}),false);
const start={x:4,y:0,z:2};
assert.deepEqual([...match.previewArea(0,net,6,0,start).cells.values()].map(({x,z})=>[x,z]),[[4,2],[5,1],[6,0]]);
assert.equal(match.previewArea(0,net,6,0).size,0);
assert.equal(match.previewArea(0,net,6,0,{...start,x:10}).size,0);
assert.ok(manual("ground").cells.every(c=>c.z===0));
assert.ok(manual("single",{reach:1}).error);
assert.ok(api.resolve(row,caster,{x:5,z:2},{shape:"ground"}).error);
for(const radius of [.5,1.5]){
  const cells=manual("circle",{radius}).cells;
  assert.equal(cells.find(c=>c.x===5&&c.z===0).scale,1);
  assert.equal(cells.find(c=>c.x===5+Math.ceil(radius)&&c.z===0).scale,.5);
}
assert.equal(api.resolve(null,caster,target).cells.length,1);
assert.deepEqual(api.resolve(row,caster,target),auto);
const far={x:8,z:0};
for(const name of ["雷雨","地震","毒霧","暗闇"]){
  const magic=skillData.find(r=>r.名前===name&&r.行動==="A");
  assert.ok(magic,name);
  const preview=api.resolve(magic,caster,far);
  assert.ok(preview.redirected,name);
  assert.equal(preview.hit,false,name);
  assert.equal(preview.geometry.aimedTile.x,caster.x+api.range(magic),name);
  if(name==="地震"||name==="雷雨")assert.deepEqual(preview.geometry.effectAreaTiles,api.resolve(magic,caster,target).geometry.effectAreaTiles);
}
const self=api.resolve(skillData.find(r=>r.名前==="再誕の炎"&&r.対象==="自身"),caster,far);
assert.equal(self.self,true);
assert.deepEqual(self.geometry.aimedTile,{...caster,y:0});
assert.equal(self.hit,false);
assert.deepEqual(far,{x:8,z:0});
assert.equal(JSON.stringify(row),before);
{
  const {createV39CombatRuntime}=await v.ssrLoadModule('/src/v39/combat/v39-combat.js');
  const combat=createV39CombatRuntime(window,document);
  const map={w:20,h:20,grid:Array.from({length:20},()=>Array(20).fill("洞窟")),isUnderground:true,defenseStructures:[],worldWrapEnabled:false};
  map.heightLevelMap=map.grid.map(row=>row.map(()=>0));
  const unit=(id,x)=>({id,name:id,hp:100,maxHp:100,x,y:8,level:1,status:{SIZ:15},techniques:[]});
  const hero=unit('caster',4),front=unit('front',5),target=unit('target',7);
  const state={players:[{id:"p",factionState:{units:[hero],squads:[]}}],enemies:[front,target],neutralVillages:[],timeline:{turnNumber:1}};
  const skill={名前:'雷誘導',行動:'A',攻撃手段:'魔法',対象:'敵',射程:30,雷:55,範囲:'単体',判定:'魔力'};
  const ray=row=>combat.buildAreaScaleMap(map,hero,target,row,0,state);
  const guide={...skill,効果:"すり抜け"};
  assert.deepEqual([...ray(skill).keys()],['5,8']);
  assert.deepEqual([...ray(guide).keys()],['7,8']);
  front.shield={remaining:10};
  assert.deepEqual([...ray(guide).keys()],['5,8']);
  front.shield.remaining=0;
  assert.deepEqual([...ray(guide).keys()],['7,8']);
  front.rayBlockExpiresAtTurn=3;
  assert.equal(ray(guide).ray.reason,"遮断");
  delete front.rayBlockExpiresAtTurn;
  map.defenseStructures=[{id:'wall',kind:'壁',hp:100,tiles:[{x:6,y:8}]}];
  const stopped=ray(guide);
  assert.equal(stopped.ray.reason,"壁");
  assert.ok(!stopped.has('7,8'));
}
console.log("effect preview area OK");
}finally{await v.close()}
