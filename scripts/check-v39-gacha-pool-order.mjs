import assert from "node:assert/strict";
import {createServer} from "vite";

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};

const vite=await createServer({root:"frontend",configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try{
  const {compareV39SummonCandidates}=await vite.ssrLoadModule("/src/v39/ui/v39-monster-order.js");
  const {v39GachaTicketGroups}=await vite.ssrLoadModule("/src/v39/ui/v39-gacha-tier-preview.js");
  const {getV39GachaTierTicketLineup,getV39GachaStarterBox,getV39GachaTierTicketBox}=
    await vite.ssrLoadModule("/src/lib/v39-gacha-tier-tickets.js");
  const lineup=getV39GachaTierTicketLineup();
  const pools=[getV39GachaStarterBox(lineup),...v39GachaTicketGroups.flatMap(({id,tiers})=>
    tiers.map(tier=>getV39GachaTierTicketBox(lineup,id,tier)))];
  let mixed=0;
  for(const {normal,hit} of pools){
    const rows=[normal,hit].flatMap(band=>band.candidates.map(({name,probability})=>({name,probability,tier:band.tier})));
    if(normal.candidates.length&&hit.candidates.length)mixed++;
    const byName=(a,b)=>a.name.localeCompare(b.name,"ja");
    const expected=[hit,normal].flatMap(band=>[...band.candidates].sort(byName)
      .map(({name,probability})=>({name,probability,tier:band.tier})));
    assert.deepEqual(rows.sort(compareV39SummonCandidates),expected);
  }
  assert(mixed>0);
  console.log(`Summon order and rates verified for ${pools.length} pools (${mixed} mixed).`);
}finally{await vite.close();}
