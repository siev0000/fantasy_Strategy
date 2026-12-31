import assert from "node:assert/strict";
import {createServer} from "vite";

globalThis.window={addEventListener(){},dispatchEvent(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.HTMLElement=class {};
globalThis.localStorage={getItem:()=>null,setItem(){}};
const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false},
  optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try {
  const {createV39RosterPicker,renderV39PartySlots}=await vite.ssrLoadModule("/src/v39/unit/v39-roster-picker.js");
  const {drawV39GachaUnits}=await vite.ssrLoadModule("/src/lib/v39-gacha-rules.js");
  const [base]=drawV39GachaUnits({count:1,random:()=>.1});
  const units=[
    {...base,id:"a",name:"同名",gachaRarity:1,level:3},
    {...base,id:"b",name:"同名",gachaRarity:2,level:7,hp:0},
    {...base,id:"c",name:"長い名前のテスト<&>",gachaRarity:null,level:5,race:"ウルフ",className:"ウルフ"}
  ];
  const party=["c","a"],selected=["b","c"];
  const before=JSON.stringify({units,party,selected});
  const state={};
  const build=(state,locked=false)=>createV39RosterPicker(units,{
    state,party,isDead:u=>u.hp<=0,label:"素材候補",attribute:"data-fusion-candidate",
    options:u=>({selected:selected.includes(u.id),interactive:!locked,unavailableReason:u.id==="a"?"選択済み":""})
  });
  const picker=build(state);
  const html=picker.render();
  assert.match(html,/長い名前のテスト&lt;&amp;&gt;/);
  assert.match(html,/選択済み/);
  assert.match(html,/戦闘不能/);
  assert.equal(html.match(/aria-pressed="true"/g).length,2);
  assert.equal(html.match(/class="v39-unit-party-mark"/g).length,2);
  assert(!build({},true).render().includes("data-fusion-candidate"));
  const controls=["search","sort","race","className","star","life","state"].map(key=>({dataset:{rosterFilter:key}}));
  const details={},form={querySelector:()=>details,querySelectorAll:()=>controls};
  const grid={children:units.map(u=>({id:u.id})),replaceChildren(...children){this.children=children;}};
  const count={};
  const pane={querySelector:s=>({".v39-roster-filters":form,"[data-picker-grid]":grid,"[data-picker-count]":count})[s]};
  picker.bind(pane);
  const input=(rosterFilter,value)=>form.oninput({target:{dataset:{rosterFilter},value}});
  const ids=()=>grid.children.map(node=>node.id);
  input("search","同名");
  input("sort","level");
  assert.deepEqual(ids(),["b","a"]);
  input("life","dead");
  assert.deepEqual(ids(),["b"]);
  input("state","party");
  assert.equal(count.textContent,"0 / 3体");
  assert.match(grid.innerHTML,/条件に合うユニットがいません/);
  form.onreset();
  assert.deepEqual(ids(),["a","b","c"]);
  for(const [key,value] of Object.entries({star:"合体",className:"ウルフ",race:"ウルフ",state:"party"}))input(key,value);
  assert.deepEqual(ids(),["c"]);
  assert.deepEqual(build(state).rows.map(u=>u.id),["c"]);
  assert.equal(build({}).rows.length,3);
  const slots=renderV39PartySlots(party,new Map(units.map(u=>[u.id,u])));
  assert.equal(slots.match(/<li /g).length,6);
  assert.equal(slots.match(/aria-label="先発"/g).length,1);
  assert(slots.indexOf("長い名前")<slots.indexOf("同名"));
  assert.equal(JSON.stringify({units,party,selected}),before);
  console.log("Roster filtering, selection, ordering, locked cards and six party slots passed");
} finally {
  await vite.close();
}
