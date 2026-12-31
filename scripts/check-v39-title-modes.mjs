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
    assert.equal(menu.html.match(/data-v39-quick-settings/g)?.length,1,"one settings trigger per title");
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
  assert(!summon.html.includes('data-seal='));
  assert(summon.html.includes('class="summon-pulse"'));
  assert(summon.html.includes('data-audio-se="summonStart"'));
  assert(!common.html.includes('summonStart'));
  assert(summon.html.includes('>検証メニュー</summary>'));
  for (const menu of [common,strategy]) assert(!menu.html.includes('v39-summon-title'));

  const {chooseSummonScene,bindSummonTitle} = await vite.ssrLoadModule('/src/v39/ui/v39-summon-title.js');
  const classes = new Set();
  let finish, duration, launches = 0;
  const stage = {
    querySelectorAll:()=>[],addEventListener(){},
    classList:{add:key=>classes.add(key),remove:key=>classes.delete(key)},
    animate(_frames,options) {
      duration = options.duration;
      return {finished:new Promise(resolve=>{finish=resolve;}),cancel(){duration=0;}};
    }
  };
  const root = {querySelector:()=>stage};
  const title = bindSummonTitle(root);
  const launch = ()=>{assert(root.inert && classes.has("is-awakening")); launches++;};
  for (const reduced of [false,true]) {
    globalThis.window = {matchMedia:()=>({matches:reduced})};
    const before = launches;
    const pending = title.start(launch);
    await title.start(launch);
    assert.equal(launches,before);
    assert.equal(duration,reduced ? 140 : 600);
    finish();
    await pending;
    assert.equal(launches,before+1);
    assert(!root.inert && !classes.size && !duration);
  }
  delete globalThis.window;
  delete stage.animate;
  await assert.rejects(title.start(()=>{throw Error('load failed');}),/load failed/);
  assert(!root.inert && !classes.size);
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
