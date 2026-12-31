import assert from "node:assert/strict";
import {createServer} from "vite";
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};

const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try{
  const load=name=>vite.ssrLoadModule(`/src/lib/v39-gacha-${name}.js`);
  const {getV39GachaTierTicketLineup:lineup,getV39GachaTierTicketBox:box,getV39GachaTierTicketLimit:limit,
    drawV39GachaTierTickets:draw,getV39GachaStarterBox:starterBox,drawV39GachaStarterUnits:drawStarter}=await load("tier-tickets");
  const {serializeV39GachaSave,parseV39GachaSave}=await load("save");
  const {drawV39GachaUnits}=await load("rules");
  const data=lineup();
  const wallet={tickets:100,drawBox:"beasts"};
  const roster=[{id:"gacha-ticket-unit-1",race:"タイガー"}];
  const {v39GachaTicketGroups}=await vite.ssrLoadModule("/src/v39/ui/v39-gacha-tier-preview.js");
  const groups=Object.fromEntries(v39GachaTicketGroups.map(({id,tiers})=>[id,tiers]));
  assert.deepEqual(groups,{standard:[1],animals:[1,2],insects:[1,2],mythic:[2,3],spirits:[1,2,3],
    slimes:[2,3],undead:[1,2,3],angels:[1,2,3],demons:[1,2,3]});
  for(const tier of [1,2,3])assert.equal(box(data,"demihumans",tier),null);
  const results=[];
  for(const [group,tiers] of Object.entries(groups))for(const tier of tiers){
    const pool=box(data,group,tier);
    results.push([group,tier,pool.status,pool.normal.candidates.length,pool.hit.candidates.length]);
    for(const band of [pool.normal,pool.hit]){
      if(band.perCandidateProbability!==null)
        assert.equal(band.perCandidateProbability,(band.probability-(band.fixedProbability??0))/
          (band.candidates.length-(band.fixedProbability===null?0:1)));
      if(band.probability!==null)
        assert.ok(Math.abs(band.candidates.reduce((sum,row)=>sum+(row.probability??0),0)-band.probability)<1e-9);
      assert.equal(new Set(band.candidates.map(row=>row.name)).size,band.candidates.length);
      for(const candidate of band.candidates){
        assert.doesNotMatch(candidate.name,/ゴーレム|ショゴス|ニョグタ|ウボ・サスラ|^(ドレイク|ワイバーン)$/);
        for(const unit of candidate.variants){
          assert.equal(unit.name,candidate.name);
          assert.equal(unit.gachaRarity,band.tier);
          assert.equal(unit.level,band.totalLevel);
          if(candidate.levels.length)assert.deepEqual(unit.fusionGrowth.levelsByClass,
            Object.fromEntries(candidate.levels.map(({name,level})=>[name,level])));
        }
      }
    }
    if(pool.status==="normal-only"||pool.status==="normal-and-hit"){
      assert.equal(pool.ticketCost,[0,1,10,30][tier]);
      const max=limit(pool,wallet,roster.length);
      assert.equal(max,Math.min(99,Math.floor(100/pool.ticketCost)));
      const one=draw(pool,wallet,roster,{count:1,random:()=>0});
      assert.equal(one.drawn[0].id,"gacha-ticket-unit-2");
      assert.equal(one.drawn[0].name,pool.normal.candidates[0].name);
      assert.equal(one.tickets,100-pool.ticketCost);
      const high=draw(pool,wallet,roster,{count:1,random:()=>0.999999});
      assert.equal(high.drawn[0].name,(pool.hit.candidates.length?pool.hit:pool.normal).candidates.at(-1).name);
    }else assert.equal(draw(pool,wallet,roster,{count:1,random:()=>0}),null);
  }
  for(const group of ["animals","insects"]){
    const pool=box(data,group,2);
    assert.ok(pool.normal.candidates.length>0);
    assert.equal(pool.hit.probability,pool.hit.candidates.length?5:0);
    assert.equal(pool.normal.probability,pool.hit.candidates.length?95:100);
    assert.equal(draw(pool,wallet,roster,{count:1,random:()=>0}).tickets,90);
  }
  // Angel and devil classes contribute only when encountered in a valid composition.
  const basicFixtures=lineup({enemyRows:[
    {種族名:"レムレ",種族:"デヴィル_1"},
    {種族名:"カッシシアン",種族:"エンジェル_1"},
    {種族名:"アアシマール",種族:"アアシマール_1"},
    {種族名:"試験悪魔",種族:"デヴィル_1"},
    {種族名:"試験天使",種族:"エンジェル_1"},
    {種族名:"スライム",種族:"スライム_1"}
  ]});
  for(const [group,name,missing] of [["demons","レムレ","試験悪魔"],["angels","カッシシアン","試験天使"]]){
    const boxWithBase=box(basicFixtures,group,1);
    assert.equal(boxWithBase.status,"normal-only");
    assert.deepEqual(boxWithBase.normal.candidates.map(row=>row.name),[name]);
    assert.deepEqual(boxWithBase.normal.held,[{name:missing,reason:"unit-not-usable"}]);
    const result=draw(boxWithBase,wallet,roster,{count:1,random:()=>0});
    assert.equal(result.tickets,99);
    assert.equal(result.drawn[0].name,name);
    assert.equal(result.drawn[0].gachaRarity,1);
    assert.equal(result.drawn[0].level,10);
    assert.ok(!box(basicFixtures,"standard",1).normal.candidates.some(row=>row.name===name));
  }
  const demi=basicFixtures.candidates.find(row=>row.name==="アアシマール");
  assert.ok(demi.standard&&demi.groups.includes("demihumans"));
  assert.ok(box(basicFixtures,"standard",1).normal.held.some(row=>row.name===demi.name));
  const initial=starterBox(data);
  assert.equal(initial.normal.probability,100);
  assert.equal(initial.hit.probability,0);
  assert.equal(initial.hit.candidates.length,0);
  assert.equal(initial.normal.candidates.find(row=>row.name==="スライム")?.probability,5);
  const starter=drawStarter(initial,20,{random:()=>0.999999});
  assert.equal(starter.length,20);
  assert.equal(new Set(starter.map(unit=>unit.id)).size,20);
  assert.ok(starter.every(unit=>unit.gachaRarity===1&&unit.level===10));
  assert.equal(drawStarter(box(data,"standard",1),20).length,0);
  const legacyDemon=drawV39GachaUnits({catalogDraw:true,forcedRarity:2,count:1,random:()=>0});
  assert.equal(legacyDemon[0].gachaRarity,2);
  const standard=box(data,"standard",1);
  assert.equal(standard.normal.candidates[0].name,"スライム");
  assert.equal(standard.normal.candidates[0].probability,5);
  assert.equal(standard.hit.probability,5);
  assert.ok(standard.hit.candidates.some(row=>row.name==="ポイズンスライム"));
  assert.equal(draw(standard,wallet,roster,{count:1,random:()=>0.049999}).drawn[0].name,"スライム");
  assert.notEqual(draw(standard,wallet,roster,{count:1,random:()=>0.05}).drawn[0].name,"スライム");
  assert.equal(draw(standard,wallet,roster,{count:1,random:()=>0.95}).drawn[0].gachaRarity,2);
  assert.equal(draw(standard,wallet,roster,{count:3,random:()=>0}).tickets,97);
  const animals=box(data,"animals",1);
  assert.ok(animals.normal.candidates.some(row=>row.name==="タイガー"));
  const {getGameDataRows}=await vite.ssrLoadModule("/src/lib/game-data-registry.js");
  const enemies=getGameDataRows("出現敵");
  const encounterName=row=>String(row.種族名??"").trim().normalize("NFC");
  const enemyNames=new Set(enemies.map(encounterName));
  assert.ok(data.candidates.every(row=>enemyNames.has(row.name)));
  const baseFixtures=[["クラブ","insects"],["アリ","insects"],["サソリ","insects"],["ウルフ","animals"],["オウル","animals"]];
  const fixtureNames=new Set(["タイガー",...baseFixtures.map(([name])=>name)]);
  const otherEnemies=enemies.filter(row=>!fixtureNames.has(encounterName(row)));
  const notRegistered=lineup({enemyRows:otherEnemies});
  assert.equal(lineup({enemyRows:[]}).candidates.length,0);
  const registered=lineup({enemyRows:[...otherEnemies,
    {種族名:"タイガー",種族:"タイガー_1",サブクラス:"スパークアニマル_1"},
    {種族名:"オウル",種族:"オウル_2"},
    ...enemies.filter(row=>baseFixtures.some(([name])=>name===encounterName(row)))]});
  for(const [name,group] of baseFixtures){
    for(const project of [data=>box(data,group,1),data=>box(data,"standard",1),starterBox]){
      assert.ok(!project(notRegistered).normal.candidates.some(row=>row.name===name));
      assert.equal(project(registered).normal.candidates.filter(row=>row.name===name).length,1);
    }
  }
  const promoted=registered.candidates.find(row=>row.name==="タイガー");
  assert.equal(promoted?.resultTier,2);
  assert.deepEqual(promoted.members.map(row=>[row.name,row.tier]),[["タイガー",1],["スパークアニマル",2]]);
  assert.ok(!box(registered,"animals",1).normal.candidates.some(row=>row.name===promoted.name));
  assert.ok(box(registered,"animals",1).hit.candidates.some(row=>row.name===promoted.name));
  assert.deepEqual(box(registered,"animals",2).normal.candidates.find(row=>row.name===promoted.name)?.levels,
    [{name:"タイガー",level:10},{name:"スパークアニマル",level:5}]);
  assert.ok(!starterBox(registered).normal.candidates.some(row=>row.name===promoted.name));
  const slimes=box(data,"slimes",2);
  assert.equal(slimes.status,"normal-and-hit");
  assert.ok(slimes.normal.candidates.some(row=>row.name==="ポイズンスライム"));
  assert.equal(slimes.normal.probability,95);
  const topSlimes=box(data,"slimes",3);
  assert.equal(topSlimes.normal.probability,97);
  assert.equal(topSlimes.hit.probability,3);
  assert.ok(topSlimes.hit.candidates.some(row=>row.name==="タイタンウーズ"));
  assert.equal(draw(topSlimes,wallet,roster,{count:1,random:()=>0.97}).drawn[0].gachaRarity,4);
  const noHit=box(lineup({enemyRows:enemies.filter(row=>row.種族名==="アダプティブスライム")}),"slimes",3);
  assert.equal(noHit.status,"normal-only");
  assert.equal(noHit.normal.probability,100);
  assert.equal(noHit.hit.probability,0);
  assert.equal(box(data,"spirits",3).hit.totalLevel,31);
  const spiritFixtures=lineup({enemyRows:enemies.filter(row=>
    ["グレーターフレイムエレメンタル","エルダーフレイムエレメンタル"].includes(row.種族名))});
  const spiritBox=box(spiritFixtures,"spirits",3);
  assert.equal(spiritBox.status,"normal-and-hit");
  assert.equal(draw(spiritBox,wallet,roster,{count:1,random:()=>0.99}).drawn[0].level,31);
  assert.deepEqual(data.candidates.find(row=>row.name==="カズメ")?.groups.slice().sort(),["demons","insects"]);
  const batch=draw(slimes,wallet,roster,{count:3,random:()=>0});
  assert.equal(batch.tickets,70);
  assert.deepEqual(batch.drawn.map(row=>row.id),["gacha-ticket-unit-2","gacha-ticket-unit-3","gacha-ticket-unit-4"]);
  assert.notEqual(batch.drawn[0].fusionGrowth,batch.drawn[1].fusionGrowth);
  assert.equal(draw(slimes,{...wallet,tickets:9},roster,{count:1}),null);
  assert.equal(draw(slimes,{...wallet,expedition:{}},roster,{count:1}),null);
  assert.equal(draw(slimes,wallet,new Array(100).fill(roster[0]),{count:1}),null);
  const seededTestRoster=new Array(120).fill(roster[0]);
  const freeTestDraw=draw(slimes,{...wallet,tickets:0},seededTestRoster,{count:1,testMode:true,random:()=>0});
  assert.equal(freeTestDraw.tickets,0);
  assert.equal(freeTestDraw.drawn[0].id,"gacha-ticket-unit-2");
  assert.equal(draw(slimes,wallet,roster,{count:11}),null);
  let calls=0;
  assert.equal(draw(slimes,wallet,roster,{count:2,random:()=>calls++?NaN:0}),null);
  assert.equal(draw(slimes,wallet,roster,{count:2,random:()=>0,testMode:true}).tickets,100);
  assert.equal(wallet.tickets,100);
  assert.equal(roster.length,1);

  const source={version:1,units:[...roster,...batch.drawn],mixedFusionSpecies:[],exploration:{...wallet,tickets:batch.tickets}};
  const saved=parseV39GachaSave(serializeV39GachaSave(source));
  assert.equal(saved.exploration.tickets,70);
  assert.equal(saved.exploration.drawBox,"beasts");
  assert.deepEqual(saved.units.slice(1).map(row=>row.fusionGrowth),batch.drawn.map(row=>row.fusionGrowth));
  assert.equal(drawV39GachaUnits({random:()=>0}).length,20);
  console.log(JSON.stringify(results));
  console.log("Tier ticket transactions, encounter-only candidates, tier costs, save round-trip and starter separation OK.");
}finally{
  await vite.close();
}
