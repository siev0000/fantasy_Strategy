import assert from "node:assert/strict";
import {createServer} from "vite";
const vite=await createServer({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
try {
  const {buildV39GachaFusionPreview:build,projectV39GachaFusionBands:project,pickV39GachaFusionPreviewCandidate:pick,getV39GachaEnabledBoxTiers:boxTiers}=await vite.ssrLoadModule("/src/lib/v39-gacha-tier-lineup.js");
  const row=(名前,Tire,種類="粘体")=>({名前,Tire,種類,HP:50});
  const base=row("スライム",1), t2=row("試験上位",2), t3=row("試験最上位",3);
  const enemy=(種族名,種族,サブクラス)=>({種族名,種族,サブクラス,Lv_Min:70,Lv_Max:90});
  const recipe=(合成結果,Tier,状態="確定")=>({合成結果,Tier,状態});
  const recipeRows=[
    recipe("通常A",2),recipe("通常A",2),recipe("通常B",2,"候補"),recipe("当たりA",3,"未定"),recipe("当たりB",3),
    recipe("欠けあり",3),recipe("同名矛盾",2),recipe("端数あり",2),recipe("ショゴス",2),recipe("試験ゴーレム",2),
    recipe("構成未登録",2)
  ];
  const enemyRows=[
    enemy("通常A","スライム_10","試験上位_70"),enemy("通常A","スライム_20","試験上位_80"),
    enemy("通常B","スライム_10","試験上位_70"),enemy("当たりA","スライム_10","試験上位_20,試験最上位_40"),
    enemy("当たりB","スライム_10","試験上位_20,試験最上位_40"),
    enemy("欠けあり","スライム_10","試験最上位_60"),
    enemy("同名矛盾","スライム_10","試験上位_70"),enemy("同名矛盾","スライム_10","試験上位_60,もう一体_10"),
    enemy("端数あり","スライム_10","試験上位_60,もう一体_10")
  ];
  const classRows=[base,t2,t3,row("もう一体",2)];
  const data={recipeRows,enemyRows,classRows};
  const original=build(data);
  const bands=project(original,"slimes",2);
  assert.deepEqual(bands.normal.candidates.map(row=>row.name),["通常A","通常B","端数あり"]);
  assert.deepEqual(bands.normal.candidates[0].levels,[{name:"スライム",level:10},{name:"試験上位",level:5}]);
  assert.equal(bands.normal.perCandidateProbability,95/3);
  assert.deepEqual(bands.hit.candidates.map(v=>v.name),["当たりA","当たりB","欠けあり"]);
  assert.equal(bands.hit.perCandidateProbability,5/3);
  assert.deepEqual(bands.hit.candidates[0].levels.map(x=>x.level),[10,10,1]);
  assert.equal(pick(bands,0.94999).band,"normal");
  assert.equal(pick(bands,0.95).candidate.name,"当たりA");
  assert.equal(pick(bands,0.999999).candidate.name,"欠けあり");
  assert.deepEqual(bands.normal.candidates.find(x=>x.name==="端数あり").levels,
    [{name:"スライム",level:10},{name:"試験上位",level:3},{name:"もう一体",level:2}]);
  const smallBudget=build({...data,recipeRows:[recipe("通常A",2),recipe("先頭優先",3)],
    enemyRows:[...enemyRows,enemy("先頭優先","スライム_10","試験上位_10,後ろの最上位_10,試験最上位_10")],
    classRows:[...classRows,row("後ろの最上位",3)]});
  assert.deepEqual(project(smallBudget,"slimes",2).hit.candidates[0].levels,
    [{name:"スライム",level:10},{name:"試験上位",level:10},{name:"後ろの最上位",level:1},{name:"試験最上位",level:0}]);
  for(const [name,reason] of [
    ["同名矛盾","ambiguous-result-composition"],["ショゴス","excluded"],
    ["試験ゴーレム","excluded"],
    ["構成未登録","missing-result"]
  ])assert.equal(original.held.find(x=>x.name===name).reason,reason);

  assert.equal(original.candidates.find(x=>x.name==="欠けあり")?.resultTier,3);
  assert.deepEqual(bands.hit.candidates.find(x=>x.name==="欠けあり").levels,
    [{name:"スライム",level:10},{name:"試験最上位",level:11}]);
  const gapAtTier2={name:"次のTierを優先",groups:["slimes"],resultTier:4,members:[
    {name:"試験Tier1",tier:1},{name:"試験Tier3先頭",tier:3},{name:"試験Tier3次",tier:3},{name:"試験Tier4",tier:4}
  ]};
  const gapAtStart={name:"連続した欠け",groups:["slimes"],resultTier:4,members:[{name:"試験Tier4",tier:4}]};
  const gapBands=project({candidates:[...original.candidates,gapAtTier2,gapAtStart]},"slimes",3);
  assert.deepEqual(gapBands.hit.candidates.map(x=>x.levels.map(x=>x.level)),[[10,10,10,1],[31]]);
  const mismatch=build({
    ...data,recipeRows:[recipe("通常A",1),recipe("通常A",4),{合成結果:"当たりA"}]
  });
  assert.deepEqual(mismatch.candidates.map(x=>[x.name,x.resultTier]),[["通常A",2],["当たりA",3]]);
  const same=build({...data,recipeRows:recipeRows.map(row=>({...row,状態:"未定",Tier:"任意"}))});
  assert.deepEqual(same,original);
  const next=build({...data,
    recipeRows:[...recipeRows,{合成結果:"通常C",Tier:2}],
    enemyRows:[...enemyRows,enemy("通常C","スライム_10","試験上位_70")]
  });
  assert.equal(project(next,"slimes",2).normal.perCandidateProbability,95/4);
  assert.equal(bands.normal.perCandidateProbability,95/3);
  const noHit=project(original,"slimes",3);
  assert.equal(noHit.status,"normal-only");
  assert.equal(noHit.normal.probability,100);
  assert.equal(noHit.normal.perCandidateProbability,100/3);
  assert.equal(noHit.hit.probability,0);
  assert.equal(noHit.hit.perCandidateProbability,null);
  assert.equal(noHit.hit.status,"empty");
  assert.equal(pick(noHit,0).candidate.name,"当たりA");
  assert.equal(pick(noHit,0.5).candidate.name,"当たりB");
  assert.equal(pick(noHit,0.999999).band,"normal");
  for(const roll of [-1,1,NaN])assert.equal(pick(noHit,roll),null);
  const noNormal=project({candidates:original.candidates.filter(row=>row.resultTier===3)},"slimes",2);
  assert.equal(noNormal.status,"normal-empty");
  assert.equal(noNormal.normal.probability,0);
  assert.equal(noNormal.hit.probability,0);
  assert.equal(pick(noNormal,0.9),null);
  assert.equal(pick(project({candidates:[]},"slimes",2),0),null);
  // Families that used to be blocked now follow the same data-driven rule.
  for(const group of ["animals","insects","mythic","angels","demons"]){
    const normal={...original.candidates[0],groups:[group]};
    const otherFamily={...original.candidates[2],groups:["slimes"]};
    const only=project({candidates:[normal,otherFamily]},group,2);
    assert.equal(only.status,"normal-only");
    assert.equal(only.normal.probability,100);
    assert.equal(only.hit.probability,0);
    assert.equal(pick(only,0.99).candidate.name,normal.name);
    const hit={...original.candidates[2],groups:[group]};
    const added=project({candidates:[normal,otherFamily,hit]},group,2);
    assert.equal(added.status,"normal-and-hit");
    assert.equal(added.normal.probability,95);
    assert.equal(added.hit.probability,5);
    assert.deepEqual(added.hit.candidates.map(row=>row.name),[hit.name]);
    assert.equal(pick(added,0.95).candidate.name,hit.name);
    assert.equal(project({candidates:[hit]},group,2).status,"normal-empty");
  }
  const demonTest={candidates:[{name:"悪魔",group:"demons",resultTier:1,base:true},
    {...original.candidates[0],groups:["demons"]}]};
  const demonBands=project(demonTest,"demons",1);
  assert.equal(demonBands.normal.probability,95);
  assert.equal(demonBands.hit.probability,5);
  assert.equal(demonBands.hit.totalLevel,11);
  assert.equal(project({candidates:demonTest.candidates.slice(0,1)},"demons",1).normal.probability,100);
  assert.equal(project(demonTest,"demons",2).status,"normal-only");
  for(const group of ["animals","insects"]){
    assert.deepEqual(boxTiers(group),[1,2]);
    const data={candidates:original.candidates.map(row=>({...row,groups:[group]}))};
    assert.equal(project(data,group,3),null);
    assert.equal(project(data,group,2).hit.probability,5);
    const boxes={[group]:{1:true,2:true,3:true}};
    assert.deepEqual(boxTiers(group,boxes),[1,2,3]);
    assert.equal(project(data,group,3,{boxes}).normal.probability,100);
    assert.deepEqual(project(data,group,2,{boxes}),project(data,group,2));
  }
  const expectedTiers={
    standard:[1],animals:[1,2],insects:[1,2],mythic:[2,3],spirits:[1,2,3],
    angels:[1,2,3],demons:[1,2,3],slimes:[2,3],undead:[1,2,3],demihumans:[1,2,3]
  };
  for(const [group,tiers] of Object.entries(expectedTiers)){
    assert.deepEqual(boxTiers(group),tiers);
    for(const tier of [1,2,3]){
      assert.equal(project({candidates:[]},group,tier)!==null,tiers.includes(tier));
    }
  }
  assert.deepEqual(boxTiers("unknown"),[]);
  assert.equal(project({candidates:[]},"unknown",1),null);
  assert.deepEqual(boxTiers("angels"),[1,2,3]);
  assert.deepEqual(boxTiers("demons"),[1,2,3]);
  const slime={name:"スライム",box:"standard",base:true,resultTier:1};
  const other={name:"基本種",box:"standard",base:true,resultTier:1};
  const g=project({candidates:[other,slime,...original.candidates]},"standard",1);
  assert.equal(g.normal.probability,95);
  assert.deepEqual(g.normal.candidates.map(row=>[row.name,row.probability]),[["スライム",5],["基本種",90]]);
  assert.equal(pick(g,0.049999).candidate.name,"スライム");
  assert.equal(pick(g,0.05).candidate.name,"基本種");
  assert.equal(pick(g,0.95).band,"hit");
  const noStandardHit=project({candidates:[other,slime]},"standard",1);
  assert.deepEqual(noStandardHit.normal.candidates.map(row=>row.probability),[5,95]);
  assert.equal(pick(noStandardHit,0.99999).candidate.name,"基本種");
  const onlySlime=project({candidates:[slime]},"standard",1);
  assert.equal(onlySlime.status,"distribution-unavailable");
  assert.equal(pick(onlySlime,0),null);
  assert.equal(project({candidates:[other]},"standard",1).normal.candidates[0].probability,100);
  assert.equal(project(original,"slimes",4),null);
  assert.equal(project(original,"slimes","toString"),null);

  const {getGameDataRows}=await vite.ssrLoadModule("/src/lib/game-data-registry.js");
  const snapshot=build({
    recipeRows:getGameDataRows("モンスター合成"),enemyRows:getGameDataRows("出現敵"),
    classRows:getGameDataRows("クラス")
  });
  assert.ok(snapshot.candidates.length+snapshot.held.length>0);
  const expectedFamilies={
    "ビホルダー":["demons","undead"],"フェイズスパイダー":["insects","undead"],
    "サラマンダー":["animals","spirits"],"カズメ":["demons","insects"],
    "ベビリス":["mythic"],"応龍":["mythic"]
  };
  for(const [name,groups] of Object.entries(expectedFamilies)){
    const row=snapshot.candidates.find(row=>row.name===name);
    assert.deepEqual([...row.groups].sort(),groups);
  }
  const classifiedBase=build({
    recipeRows:[recipe("試験天使",1),recipe("試験吸血鬼",1),recipe("試験精霊",1)],
    enemyRows:[enemy("試験天使","エンジェル_10",""),enemy("試験吸血鬼","ヴァンパイア_10",""),enemy("試験精霊","ライトエレメンタル_10","")],
    classRows:[row("エンジェル",1,"魔族"),row("ヴァンパイア",1,"魔族"),row("ライトエレメンタル",1,"魔族")]
  });
  assert.deepEqual(classifiedBase.candidates.map(row=>row.groups),[["angels"],["undead"],["spirits"]]);
  const beholder=snapshot.candidates.find(row=>row.name==="ビホルダー");
  for(const group of ["undead","demons"]){
    assert.equal(project({candidates:[beholder]},group,2).normal.candidates[0]?.name,beholder.name);
  }
  const mixed={name:"試験複合種",resultTier:2,groups:["animals","spirits"],base:true};
  assert.equal(project({candidates:[mixed]},"standard",1).hit.candidates.length,1);
  const mammoth=snapshot.candidates.find(row=>row.name==="インペリアルマンモス");
  assert.equal(mammoth?.group,"animals");
  assert.equal(mammoth?.resultTier,3);
  assert.ok(project(snapshot,"animals",2).hit.candidates.some(row=>row.name===mammoth.name));
  assert.ok(!project(snapshot,"mythic",3).normal.candidates.some(row=>row.name===mammoth.name));
  assert.ok(!snapshot.candidates.some(row=>/ゴーレム/.test(row.name)));
  assert.ok(!snapshot.candidates.some(row=>["ショゴス","ニョグタ","ウボ・サスラ"].includes(row.name)));
  console.log("Gacha preview: data-driven deduplication, independent recipe status, separate equal shares, empty-band guard and fixed levels OK.");
  console.log("Exported data:",JSON.stringify({eligible:snapshot.candidates.length,held:snapshot.held.length,first:snapshot.candidates.slice(0,4).map(({name,group,resultTier})=>({name,group,resultTier}))}));
} finally {await vite.close();}
