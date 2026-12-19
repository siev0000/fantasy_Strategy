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
  const groups={standard:[1],animals:[1,2],insects:[1,2],mythic:[2,3],spirits:[1,2,3],
    slimes:[2,3],undead:[1,2,3],demihumans:[1,2,3],angels:[1,2,3],demons:[1,2,3]};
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
  const demons=box(data,"demons",1);
  const devil=demons.normal.candidates.find(row=>row.name==="悪魔");
  assert.ok(devil?.variants.length>0);
  assert.ok(devil.variants.every(unit=>unit.gachaRarity===1&&unit.level===10));
  assert.equal(demons.ticketCost,1);
  assert.equal(demons.normal.tier,1);
  assert.equal(demons.hit.tier,2);
  const rollFor=(pool,name)=>{
    const index=pool.normal.candidates.findIndex(row=>row.name===name);
    assert.ok(index>=0);
    return (pool.normal.candidates.slice(0,index).reduce((sum,row)=>sum+row.probability,0)
      +pool.normal.candidates[index].probability/2)/100;
  };
  const devilDraw=draw(demons,wallet,roster,{count:1,random:()=>rollFor(demons,devil.name)});
  assert.equal(devilDraw.tickets,99);
  assert.equal(devilDraw.drawn[0].name,"悪魔");
  assert.equal(devilDraw.drawn[0].gachaRarity,1);
  const angelBox=box(data,"angels",1);
  const angelBase=data.candidates.find(row=>row.sourceClass==="エンジェル");
  assert.equal(angelBase?.resultTier,1);
  const angelDraw=draw(angelBox,wallet,roster,{count:1,random:()=>rollFor(angelBox,angelBase.name)});
  assert.equal(angelDraw.drawn[0].name,angelBase.name);
  assert.equal(angelDraw.drawn[0].gachaRarity,1);
  assert.equal(angelDraw.drawn[0].level,10);
  assert.equal(angelDraw.tickets,99);
  const premiumNames=new Set([angelBase.name,devil.name]);
  assert.ok(!box(data,"standard",1).normal.candidates.some(row=>premiumNames.has(row.name)));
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
  assert.ok(standard.hit.candidates.some(row=>row.name==="アークフレイムエレメンタル"));
  assert.equal(draw(standard,wallet,roster,{count:1,random:()=>0.049999}).drawn[0].name,"スライム");
  assert.notEqual(draw(standard,wallet,roster,{count:1,random:()=>0.05}).drawn[0].name,"スライム");
  assert.equal(draw(standard,wallet,roster,{count:1,random:()=>0.95}).drawn[0].gachaRarity,2);
  assert.equal(draw(standard,wallet,roster,{count:3,random:()=>0}).tickets,97);
  const demihumans=box(data,"demihumans",1);
  assert.ok(demihumans.normal.candidates.some(row=>row.variants.length>1));
  const animals=box(data,"animals",1);
  assert.ok(animals.normal.candidates.some(row=>row.name==="タイガー"));
  const {getGameDataRows}=await vite.ssrLoadModule("/src/lib/game-data-registry.js");
  const enemies=getGameDataRows("出現敵");
  const enemyNames=new Set(enemies.map(row=>row.種族名?.trim().normalize("NFC")));
  const animalBases=data.candidates.filter(row=>row.base&&row.groups.includes("animals"));
  assert.ok(animalBases.length>0);
  assert.ok(animalBases.every(row=>enemyNames.has(row.sourceClass.normalize("NFC"))));
  const otherEnemies=enemies.filter(row=>!["タイガー","キャット","オウル","試験雷キャット"].includes(row.種族名?.trim()));
  // Merely holding a class (even as an ingredient of another encounter) does not qualify its base unit.
  const notRegistered=lineup({enemyRows:otherEnemies});
  const registered=lineup({enemyRows:[...otherEnemies,
    {種族名:"キャット",種族:"キャット_1"}, {種族名:"キャット",種族:"キャット_2"},
    {種族名:"オウル",種族:"オウル_1"},
    {種族名:"試験雷キャット",種族:"キャット_1",サブクラス:"スパークアニマル_1"}]});
  for(const project of [data=>box(data,"animals",1),data=>box(data,"standard",1),starterBox]){
    const before=project(notRegistered).normal.candidates.map(row=>row.name);
    const after=project(registered).normal.candidates.map(row=>row.name);
    for(const name of ["タイガー","キャット","オウル"])assert.ok(!before.includes(name));
    for(const name of ["キャット","オウル"])assert.equal(after.filter(candidate=>candidate===name).length,1);
  }
  const promoted=registered.candidates.find(row=>row.name==="試験雷キャット");
  assert.equal(promoted?.resultTier,2);
  assert.deepEqual(promoted.members.map(row=>[row.name,row.tier]),[["キャット",1],["スパークアニマル",2]]);
  assert.ok(!box(registered,"animals",1).normal.candidates.some(row=>row.name===promoted.name));
  assert.ok(box(registered,"animals",1).hit.candidates.some(row=>row.name===promoted.name));
  assert.deepEqual(box(registered,"animals",2).normal.candidates.find(row=>row.name===promoted.name)?.levels,
    [{name:"キャット",level:10},{name:"スパークアニマル",level:5}]);
  assert.ok(!starterBox(registered).normal.candidates.some(row=>row.name===promoted.name));
  const slimes=box(data,"slimes",2);
  assert.equal(slimes.status,"normal-and-hit");
  assert.ok(slimes.normal.candidates.some(row=>row.name==="ポイズンスライム"));
  assert.equal(slimes.normal.probability,95);
  const topSlimes=box(data,"slimes",3);
  assert.equal(topSlimes.normal.probability,100);
  assert.equal(topSlimes.hit.probability,0);
  assert.equal(box(data,"spirits",3).hit.totalLevel,31);
  assert.ok(box(data,"spirits",3).hit.candidates.length>0);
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
  console.log("Tier ticket transactions, base/job and fusion candidates, tier costs, save round-trip and starter separation OK.");
}finally{
  await vite.close();
}
