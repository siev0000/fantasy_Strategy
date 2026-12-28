import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window=globalThis.document={addEventListener(){},dispatchEvent(){},getElementById:()=>null,querySelector:()=>null};
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true}});
try {
  // このプロセス内だけ全候補を召喚限定にし、通常戦場への混入と召喚側の欠落を検出する。
  const {enemyCatalogData}=await vite.ssrLoadModule('/src/lib/game-data-registry.js');
  for(const row of enemyCatalogData)row.通常出現='OFF';
  const lord=enemyCatalogData.find(row=>row.種族名==='クリムゾンロード');
  lord.出現勢力+='/首領のみ';
  const {getV39EnemySpawnDefinitions:pool,getV39FactionEnemyDefinitions:members,
    getV39RegisteredEnemyDefinitions:registered}=await vite.ssrLoadModule('/src/v39/ai/v39-enemy-spawn.js');
  const {V39_GACHA_EXPLORATION:config,createV39GachaEncounter:roll}=await vite.ssrLoadModule('/src/lib/v39-gacha-exploration.js');
  const gacha={gacha:true};
  const undead=members('アンデッド',gacha);
  const shared=members('ヴァンパイア',gacha).filter(row=>undead.includes(row));
  assert.deepEqual(new Set(shared.map(row=>row.name)),new Set(['ゾンビ','スケルトン','グール','ワイト','ブラッディスケルトン',
    'クリムゾンスケルトン','クリムゾンナイト','クリムゾンロード']));
  assert(undead.some(row=>!row.terrain));
  assert(registered().every(row=>row.terrain));
  const factionsSeen=new Set();
  function draw(region,depth,threatRoll,factionRoll){
    const rolls=[threatRoll,.01,factionRoll];
    return roll({region,depth},{},()=>rolls.shift()??.25);
  }
  for(const [region,{terrain,min,max}] of Object.entries(config.regions)){
    assert.deepEqual(pool(terrain),[],terrain);
    const candidates=pool(terrain,{gacha:true});
    assert(candidates.length&&candidates.every(row=>!row.explicitOnly),region);
    const grid=Array.from({length:16},()=>Array(16).fill(terrain));
    window.__v39FieldRuntime={mapData:{w:16,h:16,worldWrapEnabled:false,grid}};
    const area=window.inspectV39InitialPlacementArea({x:0,y:0});
    assert.deepEqual(area.beginnerSpecies,[],terrain);
    assert.equal(area.outerMaxLevel,null,terrain);
    for(let depth=min;depth<=max;depth++){
      for(const value of [.1,.8,.98])assert(roll({region,depth},{},()=>value)?.enemies.length,region+' '+depth);
      const rate=depth<3||region==='海域' ? 0 : depth<6 ? .3 : .7;
      const [low,high,strong]=config.depths[depth];
      assert.equal(draw(region,depth,.1,rate).faction,undefined);
      if(!rate){
        assert.equal(draw(region,depth,.1,0).faction,undefined);
        continue;
      }
      const names=Object.keys(config.factionEncounters[region][depth].weights);
      assert(names.length);
      for(const [index,name] of names.entries()){
        factionsSeen.add(name);
        assert.deepEqual(members(name),[]);
        const rows=members(name,gacha);
        for(const value of [.1,.8,.98]){
          const fight=draw(region,depth,value,rate*(index+.5)/names.length);
          assert.equal(fight.faction,name,region+' '+depth);
          assert(fight.label.includes(name));
          assert(fight.enemies.length);
          for(const [i,enemy] of fight.enemies.entries()){
            const row=rows.find(row=>row.definitionId===enemy.sourceDefinitionId);
            assert(row&&enemy.level>=row.minLevel&&enemy.level<=row.maxLevel);
            assert(i===0&&fight.threat?enemy.level===strong:enemy.level>=low&&enemy.level<=high);
          }
        }
      }
    }
  }
  assert.deepEqual(factionsSeen,new Set(['アンデッド','悪魔','天使','ヴァンパイア']));
  // 深度7の強敵Lv33だけが組めても配下Lv24～30が足りなければ、全員を野生枠に戻す。
  config.factionEncounters.洞窟[7]={rate:70,weights:{首領のみ:2,悪魔:1}};
  const fallback=draw('洞窟',7,.8,.4);
  assert.equal(fallback.faction,undefined);
  assert.equal(fallback.threat,1);
  assert(fallback.enemies.every(unit=>pool('洞窟',gacha).some(row=>row.definitionId===unit.sourceDefinitionId)));
  assert.equal(draw('洞窟',7,.8,.5).faction,'悪魔');
  for(const {id,stages} of config.shrines)for(let depth=1;depth<=stages.length;depth++){
    const fight=roll({shrineId:id,shrineDepth:depth},{},()=>.2,{testMode:true});
    assert(fight?.enemies.length,id+' '+depth);
    assert.equal(fight.faction,undefined);
  }
  assert.equal(roll({final:true},{},()=>.2,{testMode:true}).faction,undefined);
  console.log('PASS: 通常出現OFF / 地上・洞窟・地域探索・勢力部隊・野生への復帰・神域・最終決戦');
} finally {
  await vite.close();
}
