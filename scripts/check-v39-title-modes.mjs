import assert from 'node:assert/strict';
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
  console.log('Common, summon, strategy and fallback title menus passed');
} finally {
  await vite.close();
}
