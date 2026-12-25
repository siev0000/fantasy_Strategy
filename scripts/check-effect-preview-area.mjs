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
console.log("effect preview area OK");
}finally{await v.close()}
