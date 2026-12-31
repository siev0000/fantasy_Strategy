import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createServer} from 'vite';

const vite = await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
try {
  const {createV39TitleMenu} = await vite.ssrLoadModule('/src/v39/core/v39-play-mode-select.js');
  const common = createV39TitleMenu('');
  const summon = createV39TitleMenu('?mode=summon');
  const strategy = createV39TitleMenu('?other=1&mode=strategy');
  assert.equal(common.title, 'プレイ形式を選択');
  assert.equal(summon.title, '召喚バトル');
  assert.equal(strategy.title, 'ストラテジー');
  assert.deepEqual(createV39TitleMenu('?mode=invalid'), common);
  for (const menu of [common,summon,strategy]) {
    assert(menu.html.includes('>'+menu.title+'</h2>'));
    assert(menu.html.includes('data-v39-update-history-open'));
    assert(menu.html.includes('id="v39-start-settings"'));
    for (const key of ['start-gacha','start-monster-catalog','start-gacha-test','start-ticket-preview']) {
      assert.equal(menu.html.includes('data-v39-'+key+'>'), menu !== strategy, key);
    }
    for (const key of ['start-load','play-mode="multiplayer"','play-mode="single-normal"','play-mode="single-test"',
      'start-fixed-map','edit-fixed-map','test-tools','cave-test']) {
      assert.equal(menu.html.includes('data-v39-'+key+'>'), menu !== summon, key);
    }
    assert.equal(menu.html.includes('data-v39-title-group="maps"'), menu !== summon);
  }
  assert(summon.html.includes('>ゲーム開始</button>'));
  const seal = summon.html.match(/<div class="summon-sigil">([\s\S]*?)<\/div>/)?.[1];
  assert(seal?.includes('data-seal="summon"'));
  assert.equal(seal.match(/class="v39-seal-rotate"/g)?.length, 3);
  assert.equal(seal.match(/<img src="[^"]+\.webp[^"]*"/g)?.length, 3);
  assert(summon.html.includes('>検証メニュー</summary>'));
  for (const menu of [common,strategy]) assert(!menu.html.includes('v39-summon-title'));

  const {chooseSummonScene} = await vite.ssrLoadModule('/src/v39/ui/v39-summon-title.js');
  const monsters = JSON.parse(readFileSync('data/source/export/json/出現敵.json','utf8'));
  const expected = new Map([['黄昏の樹','青龍'],['太陽の山','白虎'],['星の火口','朱雀'],['宇宙の海','玄武']]);
  const scenes = Array.from({length:4},(_,i)=>chooseSummonScene(null,()=>i/4));
  assert.deepEqual(new Map(scenes.map(s=>[s.name,s.guardian])),expected);
  for (const scene of scenes) {
    const guardian = monsters.find(row=>row.種族名===scene.guardian);
    assert.equal(guardian.画像ファイル,'妖怪_ユニット集2.webp');
    assert.equal(guardian.画像番号,5+scene.column);
    for (const src of [...scene.layers,scene.ground]) {
      const path = decodeURIComponent(src.slice(1));
      assert(path.includes(scene.name) && existsSync(path),path);
    }
    const next = [0,.4,.9].map(n=>chooseSummonScene(scene.id,()=>n).id);
    assert(!next.includes(scene.id));
    assert.equal(new Set(next).size,3);
  }
  console.log('Title menus, shrine artwork, guardian slots and no-repeat rotation passed');
} finally {
  await vite.close();
}
