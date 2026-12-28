import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window=globalThis.document={addEventListener(){},dispatchEvent(){},getElementById:()=>null,querySelector:()=>null};
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true}});
try {
  // このプロセス内だけ全候補を召喚限定にし、通常戦場への混入と召喚側の欠落を検出する。
  const {enemySpawnData}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
  for(const row of enemySpawnData)row.通常出現='OFF';
  const {getV39EnemySpawnDefinitions:pool}=await vite.ssrLoadModule('/src/v39/ai/v39-enemy-spawn.js');
  const {V39_GACHA_EXPLORATION:config,createV39GachaEncounter:roll}=await vite.ssrLoadModule('/src/lib/v39-gacha-exploration.js');
  for(const [region,{terrain,min,max}] of Object.entries(config.regions)){
    assert.deepEqual(pool(terrain),[],terrain);
    const candidates=pool(terrain,{gacha:true});
    assert(candidates.length&&candidates.every(row=>!row.explicitOnly),region);
    const grid=Array.from({length:16},()=>Array(16).fill(terrain));
    window.__v39FieldRuntime={mapData:{w:16,h:16,worldWrapEnabled:false,grid}};
    const area=window.inspectV39InitialPlacementArea({x:0,y:0});
    assert.deepEqual(area.beginnerSpecies,[],terrain);
    assert.equal(area.outerMaxLevel,null,terrain);
    for(let depth=min;depth<=max;depth++)for(const value of [.1,.8,.98]){
      assert(roll({region,depth},{},()=>value)?.enemies.length,region+' '+depth);
    }
  }
  for(const {id,stages} of config.shrines)for(let depth=1;depth<=stages.length;depth++){
    assert(roll({shrineId:id,shrineDepth:depth},{},()=>.2,{testMode:true})?.enemies.length,id+' '+depth);
  }
  console.log('PASS: 通常出現OFF / 地上・洞窟・地域探索・神域');
} finally {
  await vite.close();
}
