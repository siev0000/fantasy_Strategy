import assert from 'node:assert/strict';
import {createServer} from 'vite';

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage=window.localStorage={getItem(){return null},setItem(){}};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const originalRandom=Math.random;
try{
  const load=name=>vite.ssrLoadModule('/src/lib/'+name+'.js');
  const {createV39GachaMatch}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
  const {createV39CombatRuntime}=await vite.ssrLoadModule('/src/v39/combat/v39-combat.js');
  const {buildV39UnitEntity}=await load('v39-unit-creation-rules');
  const {getGameDataRows}=await load('game-data-registry');
  const {isV39SustainedTornado}=await load('v39-sustained-effects');
  const [bow,sand]=['月弓','砂竜巻'].map(name=>getGameDataRows('スキル一覧').find(row=>row.名前===name));
  const [wall,stone]=['塁壁','石壁'].map(name=>getGameDataRows('スキル一覧').find(row=>row.名前===name));
  assert.equal(bow.効果,'曲射');
  assert.equal(sand.効果,'竜巻');
  assert(!isV39SustainedTornado(sand));
  assert(isV39SustainedTornado({効果:'竜巻/吹き飛ばし',効果時間:'持続',範囲:'三角形'}));
  const unit=id=>buildV39UnitEntity({id,race:'スライム',className:'スライム',raceOnly:true,level:5,isNamed:false});
  Math.random=()=>0.2;
  function setup(){
    const m=createV39GachaMatch([unit('a')],'a',unit('b'),()=>{},{testMagic:new Set([bow,sand,wall,stone])});
    for(const side of [0,1]){
      const u=m.active(side);
      u.status={...u.status,魔力:100,MP:100,HP:10000,回避:0,命中:1000};
      u.hp=u.currentHp=u.maxHp=10000;
      u.mp=u.currentMp=u.maxMp=100;
      u.ap=100;
      u.x=4+side*2;
    }
    return m;
  }
  const m=setup();
  // Summon battles double reach. The first two of six tiles are skipped.
  m.active(1).x=7;
  assert(!m.range(0,bow).has('5,0'));
  assert(!m.range(0,bow).has('6,0'));
  assert(m.range(0,bow).has('7,0'));
  assert(!m.attack(0,bow,5));
  assert.equal(m.active(0).ap,100);
  m.map.defenseStructures=[{id:'wall',kind:'壁',hp:100,maxHp:100,height:1,tiles:[{x:6,y:0}]}];
  assert(m.attack(0,bow,7));
  m.nextTurn();
  assert(m.attack(0,bow,7));
  assert(m.active(1).hp<10000);
  assert.equal(m.map.defenseStructures[0].hp,100);

  const s=setup();
  const area=s.previewArea(0,sand,6,0);
  assert.equal(area.cells.size,25);
  for(let z=0;z<5;z++){
    for(let x=4;x<=8;x++)assert.equal(area.cells.get(x+','+z).scale,Math.abs(x-6)===2?0.5:1);
  }
  s.map.gachaAltitudes[s.active(1).id]=4;
  assert.equal(s.previewArea(0,sand,6,0).footprintScale(s.active(1)),1);
  assert.equal(s.previewArea(0,{...sand,高さ:2},6,1).cells.size,10);
  s.map.gachaAltitudes[s.active(1).id]=0;
  assert(s.attack(0,sand,6));
  s.nextTurn();
  assert(s.attack(0,sand,6));
  const hp=s.active(1).hp;
  assert(hp<10000&&s.active(1).numericStatuses?.盲目>0);
  assert.equal(s.active(1).x,6);
  assert.equal(s.map.gachaAltitude(s.active(1)),0);
  s.nextTurn();
  assert.equal(s.active(1).hp,hp);

  const field=setup(),state=field.state,actor=field.active(0);
  const data={w:21,h:21,grid:Array.from({length:21},()=>Array(21).fill('平地')),worldWrapEnabled:false};
  actor.x=8;actor.y=10;
  const combat=createV39CombatRuntime({getV39CombatMap:()=>data,getV39GameState:()=>state},document);
  const view=(row,x)=>combat.buildAreaScaleMap(data,actor,{x,y:10},row,0,state);
  const spear=getGameDataRows('スキル一覧').find(row=>row.名前==='悪魔の槍');
  assert.equal(spear.効果,'すり抜け/不意打ち');
  assert.deepEqual([spear.貫通,spear.闇,spear.AP消費],[24,24,60]);
  const duel=setup();
  for(const [battle,x,y,aim] of [[field,9,10,row=>view(row,10)],[duel,5,0,row=>duel.previewArea(0,row,6,0)]]){
    const blocker={...battle.active(1),id:'blocker',x,y,shield:null,techniques:[]};
    battle.state.enemies=[blocker];
    assert.equal(aim({...spear,効果:'不意打ち'}).impact.x,x);
    assert.equal(aim(spear).impact.x,x+1);
    blocker.shield={remaining:1};
    assert.equal(aim(spear).impact.x,x);
    blocker.shield.remaining=0;
    blocker.techniques=[{行動:'P',効果:'遮断'}];
    assert.equal(aim(spear).impact.x,x);
    battle.state.enemies=[];
  }
  console.log('PASS: 悪魔の槍は通常・召喚とも途中の通常ユニットだけを通過し、盾・遮断で停止');
  Math.random=()=>0.4; // 同値対抗の50%には成功し、通常命中の下限25%では外れる。
  for(const immune of [false,true]){
    const surprise=setup(),caster=surprise.active(0),defender=surprise.active(1);
    caster.skillLevels={騙す:75};
    caster.status.精神=1;
    defender.skillLevels={看破:50,索敵:100};
    defender.status.速度=10000;
    if(immune)defender.techniques=[{source:getGameDataRows('スキル一覧').find(row=>row.名前==='多方向警戒')}];
    caster.techniques=[{name:spear.名前,action:'A',source:spear}];
    assert(surprise.attack(0,spear,defender.x));
    surprise.nextTurn();
    assert(surprise.attack(0,spear,defender.x));
    assert.equal(surprise.active(1).hp<10000,!immune);
  }
  Math.random=()=>0.2;
  console.log('PASS: 召喚戦で悪魔の槍の不意打ち成功と多方向警戒による通常判定');
  const touch=getGameDataRows('スキル一覧').find(row=>row.名前==='闇の接触');
  assert.equal(touch.効果,'生命力吸収');
  const engine=await load('v39-combat-engine');
  for(const evade of [false,true]){
    const battle=setup(),source=battle.active(0),victim=battle.active(1);
    source.hp=source.currentHp=5000;
    source.techniques=[{name:touch.名前,action:'A',source:touch}];
    victim.x=source.x+1;
    victim.hp=victim.currentHp=8000;
    victim.status.速度=evade?10000:1;
    const heal=engine.resolveSkillHealing(touch,source);
    assert(heal>0&&!engine.isV39SupportSkill(touch,source));
    Math.random=()=>0.5;
    assert(battle.attack(0,touch,victim.x));
    assert.equal(battle.active(0).hp,5000+(evade?0:heal));
    assert.equal(battle.active(0).ap,100-touch.AP消費);
    if(evade)assert.equal(battle.active(1).hp,8000);
    else assert(battle.active(1).hp<8000);
  }
  Math.random=()=>0.2;
  console.log('PASS: 闇の接触は命中時に使用者だけを1回回復し、回避時には回復しない');
  assert.equal(view(bow,9).size,0);
  data.defenseStructures=[{id:'wall',kind:'壁',hp:100,maxHp:100,height:1,tiles:[{x:9,y:10}]}];
  assert.equal(view(spear,10).impact.x,9);
  assert.equal(view(bow,10).get('10,10'),1);
  data.defenseStructures[0].tiles=[{x:10,y:10}];
  assert(!view(bow,11).has('11,10'));
  assert.equal(combat.buildAreaScaleMap(data,actor,{x:11,y:10,segmentStart:{x:9,y:10}},wall,0,state).size,0);
  data.defenseStructures=[];
  assert.equal(view(sand,10).size,19);
  assert.equal(view(sand,10).get('12,10'),0.5);
  assert.equal(wall.効果,'壁');
  assert.equal(wall.ガード,170);
  assert.equal(wall.魔法,undefined);
  const hexLine=combat.buildAreaScaleMap(data,actor,{x:10,y:11,segmentStart:{x:9,y:9}},wall,0,state);
  assert.equal(hexLine.size,3);
  assert(hexLine.has('9,9')&&hexLine.has('10,11'));
  assert.equal(view(wall,10).size,0);
  assert.equal(view(stone,10).size,1);
  const w=setup();
  const start={x:7,y:0,z:0};
  assert(w.usesArea(0,wall));
  assert(w.attack(0,wall,w.active(0).x));
  assert.equal(w.map.defenseStructures.length,0);
  w.nextTurn();
  const release=(x,p,z=0)=>w.attack(0,wall,x,undefined,undefined,z,p);
  assert(!release(9,undefined));
  assert(!release(7,start));
  assert(!release(9,{...start,x:11}));
  assert(!release(9,start,1));
  assert(!release(9,{...start,z:1}));
  assert.equal(w.map.defenseStructures.length,0);
  const preview=w.previewArea(0,wall,9,0,start);
  assert.deepEqual([...preview.cells.keys()],['7,0','8,0','9,0']);
  const before=w.active(0).ap;
  assert(release(9,start));
  assert.equal(w.active(0).ap,before);
  const walls=w.map.defenseStructures;
  assert.deepEqual(walls.map(t=>t.x),[7,8,9]);
  assert.equal(new Set(walls.map(t=>t.id)).size,3);
  assert(walls.every(t=>t.hp===170&&t.kind==='壁'&&t.tiles.length===1&&t.expiresAtTurn===w.turn()+4));
  walls[1].hp=0;
  w.nextTurn();
  assert.deepEqual(w.map.defenseStructures.map(t=>t.x),[7,9]);
  for(let turn=0;turn<3;turn++)w.nextTurn();
  assert.equal(w.map.defenseStructures.length,0);
  const single=setup();
  assert(single.attack(0,stone,5));
  single.nextTurn();
  assert(single.attack(0,stone,5));
  assert.equal(single.map.defenseStructures.length,1);
  console.log('PASS: 塁壁の両端、範囲、詠唱、地上限定、個別耐久、失効と石壁の単体設置');
  console.log('PASS: 月弓の死角・詠唱、砂竜巻の柱・減衰・単発打撃と盲目、通常戦の射程と範囲');
}finally{
  Math.random=originalRandom;
  await vite.close();
}
