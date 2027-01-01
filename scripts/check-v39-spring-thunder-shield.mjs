import assert from 'node:assert/strict';
import {createServer} from 'vite';
globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage=window.localStorage={getItem(){return null},setItem(){}};
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
const originalRandom=Math.random;
try {
  const load=name=>vite.ssrLoadModule('/src/lib/'+name+'.js');
  const {createV39GachaMatch}=await vite.ssrLoadModule('/src/v39/combat/v39-gacha-match.js');
  const {buildV39UnitEntity}=await load('v39-unit-creation-rules');
  const {getGameDataRows}=await load('game-data-registry');
  const [storm,shield]=['春雷','放電の盾'].map(name=>getGameDataRows('スキル一覧').find(row=>row.名前===name));
  const build=(id,race)=>buildV39UnitEntity({id,race,className:race,raceOnly:true,level:10,isNamed:false});
  const start=savedMatch=>createV39GachaMatch([build('a','ライオン')],'a',build('b','ウルフ'),()=>{},{testMagic:new Set([storm,shield]),savedMatch});
  const setup=()=>{
    const m=start();
    for(const side of [0,1]){
      const u=m.active(side);
      u.status={...u.status,魔力:100,MP:100,HP:10000,回避:0,命中:1000};
      u.hp=u.currentHp=u.maxHp=10000;
      u.mp=u.currentMp=u.maxMp=100;
      u.ap=100;
    }
    return m;
  };
  Math.random=()=>0.2;
  const {createV39CombatRuntime}=await vite.ssrLoadModule('/src/v39/combat/v39-combat.js');
  const {inspectV39WeatherAt,resolveV39DisasterWeather}=await load('v39-weather');
  const {applyV39SkillTriggerCombat}=await load('v39-skill-triggers');
  const field=setup(),state=field.state,actor=field.active(0);
  const data={w:21,h:21,grid:Array.from({length:21},()=>Array(21).fill('平地')),worldWrapEnabled:false};
  actor.x=8;actor.y=10;
  const center={x:10,y:10};
  const combat=createV39CombatRuntime({getV39CombatMap:()=>data,getV39GameState:()=>state},document);
  const view=()=>combat.buildAreaScaleMap(data,actor,center,storm,0,state);
  assert.equal(view().size,91);
  data.grid[10][9]='森';
  data.lavaMap={10:{11:true}};
  assert.equal(view().size,89);
  data.springThunder={startedAtTurn:2,expiresAtTurn:5};
  assert.equal(inspectV39WeatherAt(data,{lastTurn:2},0,0).weather,'雷雨');
  assert(!resolveV39DisasterWeather({occurrenceCondition:'雷雨'},data,{lastTurn:3},center).allowed);
  assert(!inspectV39WeatherAt(data,{lastTurn:5},0,0).springThunder);

  const m=setup(), x=m.active(0).x+2;
  assert(m.attack(0,storm,x));
  m.nextTurn();
  assert.equal(m.previewArea(0,storm,5,0).cells.size,11);
  const area=m.previewArea(0,storm,x,0);
  assert(!area.has(m.active(1).x+',0'));
  assert.equal(area.footprintScale(m.active(1)),1);
  assert(m.attack(0,storm,x));
  assert.equal(m.previewArea(0,storm,x,0).size,0);
  const saved=m.snapshot();
  for(const battle of [m,start(saved)]){
    const first=10000-battle.active(1).hp;
    assert(first>0&&battle.active(1).controlStatuses.感電);
    const id=battle.active(0).id;
    for(let i=0;i<4;i++){
      if(i)battle.nextTurn();
      assert.equal(battle.map.grid[0].filter(t=>t==='森').length,area.size);
      assert.equal(battle.active(1).hp,10000-first*Math.min(i+1,3));
      assert.equal(battle.map.gachaWeather?.kind,i<3?'雷雨':undefined);
      assert.equal(battle.faction(0).combatRuntime.cooldownsByUnitId[id].春雷,12);
    }
    assert(!battle.map.springThunder);
  }

  const s=setup();
  assert(s.attack(0,shield,s.active(0).x));
  s.nextTurn();
  assert(s.attack(0,shield,s.active(0).x));
  assert.equal(s.active(0).hp,10000);
  assert.equal(s.active(0).shield.contactLightning,36);
  function strike(method,hit=1,distance=1,map=s.map){
    const t=s.active(0),a=s.active(1);
    a.x=t.x+distance;
    const row={名前:'接触テスト',行動:'A',攻撃手段:method,対象:'敵',射程:0,打撃:10};
    const entry={targetId:t.id,beforeHp:t.hp,afterHp:t.hp,hitCount:hit,total:0};
    const result=applyV39SkillTriggerCombat(s.state,s.state,a,row,[entry],{map,random:Math.random});
    return a.hp-result.state.players[1].factionState.units[0].hp;
  }
  assert(strike('剣')>0&&strike('素手')>0&&strike('爪',1,1,data)>0);
  for(const method of ['弓','魔法','投擲','魔法/声'])assert.equal(strike(method),0);
  assert.equal(strike('素手',0),0);
  assert.equal(strike('素手',1,6),0);
  s.active(0).shield.remaining=0;
  s.nextTurn();
  assert.equal(s.active(0).shield.remaining,s.active(0).shield.maximum);
  assert(strike('素手')>0);
  s.nextTurn();
  s.nextTurn();
  assert(!s.active(0).shield);
  assert.equal(strike('素手'),0);
  const {getV39GachaTestMagic,buildV39GachaBattleTest}=await load('v39-gacha-test');
  const testMagic=getV39GachaTestMagic();
  const forest=[...testMagic].find(row=>row.名前==='森羅');
  assert.equal(forest.効果,'森_変換');
  assert(![...testMagic].some(row=>row.名前==='急成長'));
  const battle=createV39GachaMatch([build('wolf','ウルフ')],'wolf',build('enemy','ウルフ'),()=>{},{testMagic,apOrder:true});
  battle.prepareStart();
  const ground=battle.map.grid[0].slice(),tile=battle.footprint(battle.active(0)).at(-1).x+1;
  const cost=battle.groundStepCosts(0).right;
  assert.deepEqual([...battle.range(0,forest).get(tile+',0').targetLevels],[0]);
  assert(!battle.attack(0,forest,tile,undefined,undefined,1));
  assert(battle.attack(0,forest,tile));
  assert.equal(battle.active(0).ap,40);
  assert.deepEqual(battle.map.grid[0],ground);
  for(let i=0;i<12;i++)if(battle.nextTurn().side===0)break;
  assert(battle.attack(0,battle.actions(0)[0],tile));
  ground[tile]='森';
  assert.deepEqual(battle.map.grid[0],ground);
  assert(!battle.range(0,forest).has(tile+',0'));
  assert(battle.groundStepCosts(0).right>cost);
  assert.deepEqual(start(battle.snapshot()).map.grid[0],ground);

  // 習得済みの術者が足元を変換。地形パッシブをその場で再判定する。
  const {techniqueFromRow}=await vite.ssrLoadModule('/src/v39/unit/v39-character-derived-rules.js');
  const {applyV39TerrainModifiers}=await load('v39-terrain-modifiers');
  const {allies,opponents}=buildV39GachaBattleTest('terrain',false);
  const hawk=allies[0];
  hawk.techniques.unshift(techniqueFromRow(forest.名前,forest));
  const learned=createV39GachaMatch(allies,hawk.id,opponents[0],()=>{});
  const skill=learned.actions(0).find(row=>row.名前==='森羅'),own=learned.active(0).x;
  const modifiers=()=>applyV39TerrainModifiers(learned.active(0),learned.map,learned.state);
  assert(modifiers().passiveContextSkillNames.includes('平地の適用Ⅰ'));
  assert(learned.attack(0,skill,own));
  learned.nextTurn();
  assert(learned.attack(0,skill,own));
  assert.equal(modifiers().terrainModifierSource,'森');
  assert(modifiers().passiveContextSkillNames.includes('森の適用Ⅰ'));
  assert(!modifiers().passiveContextSkillNames.includes('平地の適用Ⅰ'));
  console.log('春雷・放電の盾・森羅 OK');
}finally{
  Math.random=originalRandom;
  await vite.close();
}
