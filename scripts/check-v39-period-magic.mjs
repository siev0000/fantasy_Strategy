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
  const {getV39GachaTestMagic}=await load('v39-gacha-test');
  const testMagic=getV39GachaTestMagic();
  const [sun,moon,solar,lunar]=['太陽は昇る','月は満ちる','太陽の金属','月の金属'].map(name=>{
    const row=[...testMagic].find(r=>r.名前===name);
    assert.ok(row&&!row.未完成,name);
    return row;
  });
  const engine=await load('v39-combat-engine');
  const {readV39NumericStatus}=await load('v39-control-status');
  const {resolveV39CurrentUnitAbilities:adjust}=await load('v39-current-unit-abilities');
  const {v39PeriodAt,placeV39PeriodZone,advanceV39PeriodZones}=await load('v39-period-zones');
  const {createV39CombatRuntime}=await vite.ssrLoadModule('/src/v39/combat/v39-combat.js');
  const build=(id,race='ウルフ')=>buildV39UnitEntity({id,race,className:race,raceOnly:true,level:10,isNamed:false});
  const start=savedMatch=>createV39GachaMatch([build('a')],'a',build('b'),()=>{},{testMagic,savedMatch});
  Math.random=()=>.2;
  const m=start(),caster=m.active(0),enemy=m.active(1);
  caster.x=4;
  enemy.x=7;
  enemy.hp=enemy.currentHp=enemy.maxHp=10000;
  m.map.basePeriod='夜';
  const current=(match,i)=>adjust(match.active(i),{mapData:match.map,state:match.state});
  const hp=caster.hp;
  caster.techniques.push({行動:'P',名前:'昼の確認',条件:'時間帯_昼',攻撃:5});
  const power=current(m,0).status.攻撃;
  assert.ok(m.attack(0,sun,enemy.x));
  assert.equal(m.map.periodZones?.length??0,0);
  m.nextTurn();
  assert.ok(m.attack(0,sun,enemy.x));
  const wounded=m.active(1).hp;
  assert.ok(wounded<10000);
  assert.ok(readV39NumericStatus(m.active(1),'盲目')>0);
  assert.equal(readV39NumericStatus(m.active(0),'盲目'),0);
  assert.equal(m.active(0).hp,hp);
  assert.equal(current(m,0).status.攻撃,power+5);
  assert.equal(current(m,1).currentPeriod,'昼');
  const resumed=start(m.snapshot());
  assert.equal(current(resumed,1).currentPeriod,'昼');
  for(let i=0;i<6;i++){
    assert.equal(current(resumed,0).currentPeriod,'昼');
    resumed.nextTurn();
    assert.equal(resumed.active(1).hp,wounded);
  }
  assert.equal(current(resumed,0).currentPeriod,'夜');
  assert.equal(current(resumed,0).status.攻撃,power);
  const map={w:25,h:25,grid:Array.from({length:25},()=>Array(25).fill('平地')),worldWrapEnabled:false};
  const combat=createV39CombatRuntime({getV39CombatMap:()=>map,getV39GameState:()=>m.state},document);
  const actor={...caster,x:8,y:12};
  const blast=row=>combat.buildAreaScaleMap(map,actor,{x:12,y:12},row,0,m.state);
  assert.equal(blast(sun).cells.size,91);
  placeV39PeriodZone(map,blast(sun),sun,1);
  assert.equal(v39PeriodAt(map,actor),'昼');
  assert.equal(v39PeriodAt(map,{...actor,x:6}),undefined);
  placeV39PeriodZone(map,blast(moon),moon,2);
  assert.equal(v39PeriodAt(map,actor),'夜');
  advanceV39PeriodZones(map,8);
  assert.equal(v39PeriodAt(map,actor),undefined);
  const giant={x:4,y:0,status:{SIZ:3000},bodyShape:'均整型'};
  const large={...m.map,basePeriod:'夜',periodZones:[{period:'昼',cells:{'5,1':true}}]};
  assert.equal(v39PeriodAt(large,giant),'昼');
  assert.equal(v39PeriodAt({...large,gachaAltitude:()=>2},giant),'夜');

  const {isV39CastingMagic}=await load('v39-casting-rules');
  assert.ok(isV39CastingMagic({Rank:4,攻撃手段:'翼'}));
  assert.ok(isV39CastingMagic({攻撃手段:'魔法'}));
  assert.ok(!isV39CastingMagic({攻撃手段:'武器'}));
  for(const [row,element] of [[solar,'炎'],[lunar,'氷']]){
    const match=start(),unit=match.active(0);
    assert.equal(row.攻撃手段,'武器');
    assert.equal(engine.hasV39SkillWeapon(unit,row),true);
    assert.equal(engine.resolveAttackPower(row,unit),0);
    assert.equal(engine.resolveAttackApCost(row,unit),60);
    assert.equal(engine.resolveAttackApCost(row,{...unit,equipment:[{slot:'武器1',name:'剣',attackAp:40}]}),60);
    assert.ok(match.attack(0,row,unit.x));
    assert.equal(current(match,0).timedWeaponEnhancements.length,0);
    match.nextTurn();
    assert.ok(match.attack(0,row,unit.x));
    const active=current(match,0);
    const sword=engine.buildWeaponAttackRow({slot:'武器1',name:'剣',source:{攻撃手段:'剣',切断:50}});
    const value=(skill,attacker,key)=>engine.resolveAttackPower(skill,attacker,{onlyDamageType:key,unrounded:true});
    const expected=row[element]*(1+active.status.魔力/100);
    assert.equal(value(sword,active,element),expected);
    assert.equal(value(sword,active,'光'),expected);
    assert.equal(value(engine.buildWeaponAttackRow({slot:'武器2',name:'弓',source:{武器分類:'弓',射撃:50}}),active,element),expected);
    assert.equal(value(sword,{...active,status:{...active.status,魔力:999}},element),expected);
    for(const skill of [sun,{攻撃手段:'牙',身体武器:true,貫通:10},{攻撃手段:'素手',打撃:10}]){
      assert.equal(value(skill,active,element),value(skill,unit,element));
    }
    for(let i=0;i<4;i++)match.nextTurn();
    assert.equal(value(sword,current(match,0),element),0);
  }
  const team=createV39GachaMatch([build('a'),build('c','ホーク')],'a',build('b'),()=>{},{multiBattle:true,testMagic});
  team.prepareStart();
  const ally=()=>team.deployed(0).find(t=>t.id!==team.active(0).id);
  const target=team.active(0).x;
  ally().x=target;
  team.map.gachaAltitudes[ally().id]=2;
  assert.ok(team.attack(0,solar,target));
  team.nextTurn();
  assert.equal(team.map.gachaAltitude(ally()),2);
  assert.ok(team.attack(0,solar,target,undefined,undefined,2));
  assert.equal(current(team,0).timedWeaponEnhancements.length,0);
  assert.equal(adjust(ally(),{state:team.state,mapData:team.map}).timedWeaponEnhancements[0].skillName,solar.名前);
  console.log('昼夜の着弾範囲・持続・保存復帰・装備武器の属性バフ OK');
} finally {
  Math.random=originalRandom;
  await vite.close();
}
