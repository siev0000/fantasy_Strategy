import assert from "node:assert/strict";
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
  assert.match(html,/召喚候補と提供割合（開発用）/);
  assert.match(html,/<button type="button"[^>]*disabled>1体召喚<\/button>/);
  assert.doesNotMatch(html,/data-v39-gacha-(ticket|draw|save)|\d+枚|\d+%/);
  console.log("Ticket tier preview: 10 groups, 24 draft slots, valid tier fallback and draw controls disabled before selection.");
} finally {
  await vite.close();
}
