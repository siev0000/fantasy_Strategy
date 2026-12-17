import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'vite';
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {resolveV39UnitAttributeAura:resolve,v39AuraFrameAt,V39_AURA_FRAMES,V39_AURA_ATTRIBUTES}=await vite.ssrLoadModule('/src/lib/v39-unit-attribute-aura.js');
  const {resolveMonsterSheetArtwork}=await vite.ssrLoadModule('/src/lib/monster-sheet-artwork.js');
  const {renderV39AuraLayers}=await vite.ssrLoadModule('/src/v39/unit/v39-attribute-aura-view.js');
  const unit={name:'グリフォン',race:'ライオン',fusionGrowth:{recipeName:'グリフォン',levelsByClass:{ライオン:3,ホーク:3,ミシカルビースト:3,フレイムアニマル:3},inheritedClassNames:['フレイムアニマル']}};
  const art=resolveMonsterSheetArtwork(unit);
  assert(art?.src);
  const aura=resolve(unit,art);
  assert.equal(aura?.attribute,'炎');
  assert.equal(resolve({...unit,fusionGrowth:{...unit.fusionGrowth,levelsByClass:{ライオン:3}}},art),null);
  assert.equal(resolve({...unit,state:'死亡'},art),null);
  assert.equal(resolve({...unit,fusionGrowth:{...unit.fusionGrowth,levelsByClass:{フレイムアニマル:3,ゴースト:2}}},art),null);
  assert.equal(resolve({...unit,fusionGrowth:{...unit.fusionGrowth,levelsByClass:{フレイムアニマル:3,フロストアニマル:2}}},art),null);
  const lion={name:'ライオン',race:'ライオン',className:'フレイムアニマル'};
  const lionArt=resolveMonsterSheetArtwork(lion);
  assert(lionArt?.src);
  assert.equal(resolve(lion,lionArt),null);
  assert.equal(resolve(lion,art)?.attribute,'炎');
  assert.equal(v39AuraFrameAt(0),0);assert.equal(v39AuraFrameAt(1000),12);assert.equal(v39AuraFrameAt(2600),0);
  assert(!renderV39AuraLayers(aura).front.includes('v39-aura-animated'));
  assert(renderV39AuraLayers(aura,true).front.includes('v39-aura-animated'));
  for(const name of new Set(Object.values(V39_AURA_ATTRIBUTES)))for(const side of ['前面','背面']){
    const b=fs.readFileSync('assets/effect/sheets/'+name+'オーラ・回転（'+side+'）.webp');
    assert.equal(b.toString('ascii',12,16),'VP8X');
    assert.equal(b.readUIntLE(24,3)+1,128*V39_AURA_FRAMES,name+side);
    assert.equal(b.readUIntLE(27,3)+1,128,name+side);
  }
  console.log('Attribute aura: actual assets, paired frame timing, selected attributes, dedicated-art suppression, static/animated markup passed.');
}finally{await vite.close();}
