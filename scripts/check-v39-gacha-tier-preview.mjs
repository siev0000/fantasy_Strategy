import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "vite";
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};

const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try {
  const {resolveV39GachaTierPreview:resolve,renderV39GachaTierPreview:render}=await vite.ssrLoadModule("/src/v39/ui/v39-gacha-tier-preview.js");
  const html=render();
  const ids=[...html.matchAll(/data-preview-group="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,10);
  assert.equal(new Set(ids).size,10);
  assert.deepEqual(ids.map(id=>resolve(id).group.tiers.length),[1,2,2,2,3,3,3,2,3,3]);
  assert.deepEqual([1,2,3].map(tier=>ids.filter(id=>resolve(id).group.tiers.includes(tier)).length),[8,9,7]);
  assert.equal(resolve("slimes",1).tier,2);
  assert.equal(resolve("slimes",3).tier,3);
  assert.equal(resolve("animals",3).tier,1);
  assert.equal(resolve("insects",2).tier,2);
  assert.equal(resolve("mythic",1).tier,2);
  assert.equal(resolve("ancients",3).group.id,"standard");
  assert.equal(resolve("standard",2).tier,1);
  assert.match(html,/v39-two-panes/);
  assert.match(html,/v39-gacha-banner/);
  assert.match(html,/召喚候補と提供割合/);
  assert.match(html,/<button type="button"[^>]*disabled>1体召喚<\/button>/);
  assert.doesNotMatch(html,/data-v39-gacha-(ticket|draw|save)|\d+枚|\d+%/);
  const screen=await readFile(new URL("../frontend/src/v39/ui/v39-gacha-screen.js",import.meta.url),"utf8");
  assert.match(screen,/v39-gacha-box-screen" data-v39-gacha-page="starter ticket"/);
  assert.match(screen,/v39-gacha-box-panes/);
  for(const control of ["box","tier","banner","pool-dialog","ticket","ticket-batch","batch-dialog"])
    assert.ok(screen.includes(`data-v39-gacha-${control}`),`missing ${control} on the original summon page`);
  assert.match(screen,/showGachaPage\("ticket"\)/);
  assert.match(screen,/drawV39GachaTierTickets\(getTicketBox\(\),exploration,units,\{count,testMode\}\)/);
  assert.doesNotMatch(screen,/openV39GachaTierPreview|drawV39GachaTicketUnits|getV39GachaPoolEntries/);
  console.log("Ticket gacha: old two-pane screen and controls connected to the new data-driven draws.");
} finally {
  await vite.close();
}
