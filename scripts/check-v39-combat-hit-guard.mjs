import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {resolveV39SkillAttackCount as count,resolveV39AdditiveHitPower as split,resolveV39EquipmentAttackCount} from '../frontend/src/lib/v39-attack-count-rules.mjs';
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`expected ${b}, got ${a}`);
for(const base of [1,2,3,4]){
  assert.equal(count({},base),base);
  assert.equal(count({攻撃回数:2},base),2);
  assert.equal(count({攻撃回数:4,詳細:'攻撃回数:4'},base),4);
  assert.equal(count({攻撃回数:2,詳細:'攻撃回数+2'},base),base+2);
  assert.equal(count({攻撃回数:2,攻撃回数方式:'加算'},base),base+2);
  assert.equal(count({攻撃回数:'2倍'},base),base*2);
  assert.equal(count({攻撃回数:'3倍加'},base),base*3);
  near(split(20,30,base),20+30/base);
}
assert.equal(count({攻撃回数:2,__resolvedSkillAttackCount:true,詳細:'攻撃回数+2'},3),2);
assert.equal(resolveV39EquipmentAttackCount({source:{攻撃回数:3},enchantAttackCount:2}),5);
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
try{
  const {buildWeaponAttackRow,resolveAttackApCost,resolveAttackPower,resolveSkillGuard,resolveAttackRows,resolveV39SkillStatePower,computeAttackDamage,applyV39GuardToDamage}=await vite.ssrLoadModule('/src/lib/v39-combat-engine.js');
  const weapon={name:'テスト剣',slot:'武器1',rarityMultiplier:1.5,power:45,guard:35,enchantAttackCount:1,
    source:{装備名:'テスト剣',武器分類:'近接',威力:30,ガード:20,攻撃回数:3,攻撃AP:25}};
  const a={id:'atk',equipment:[weapon],techniques:[],level:1,status:{攻撃:0,防御:100,魔力:0,命中:100,精神:100}};
  const target={id:'def',equipment:[],techniques:[],level:1,status:{防御:100,精神:100,速度:100},guard:0};
  const basic=buildWeaponAttackRow(weapon);
  assert.equal(basic.攻撃回数,4);assert.equal(basic.ガード,35);
  assert.equal(resolveSkillGuard(basic,a),70);
  const skill={名前:'加算テスト',行動:'A',攻撃タイプ:'加算',攻撃手段:'武器',対象:'敵',判定:'攻撃',威力:60,効果:'必中'};
  const damage=(row,attacker=a,defender=target,random=()=>0)=>computeAttackDamage({attacker,target:defender,skillRow:row,state:{},mapData:null,gameSettings:{combatDamageMultiplier:1},random,deferRounding:true});
  for(const [spec,n] of [[{},4],[{攻撃回数:2},2],[{攻撃回数:4},4],[{攻撃回数:2,詳細:'攻撃回数+2'},6],[{攻撃回数:'2倍'},8],[{攻撃回数:'3倍加'},12]]){
    const row={...skill,...spec};
    near(resolveAttackPower(row,a,{unrounded:true}),45+60/n);
    const d=damage(row);
    assert.equal(d.hits.length,n);
    near(d.detail.power,45+60/n);
  }
  near(resolveAttackPower({...skill,攻撃回数:4,全威力:'-40%'},a,{unrounded:true}),(45+60/4)*.6);
  assert.equal(resolveSkillGuard({...skill,ガード:10},a),90);
  const army=damage(skill,{...a,combatProfile:{attackCount:3}});
  assert.equal(army.hits.length,12);near(army.detail.power,60);
  const timedRow={名前:'双竜テスト',行動:'A',攻撃手段:'武器',対象:'自身',効果時間:'1t',
    攻撃回数:'2倍加',全威力:'-40%',威力:10,追加威力:'早業'};
  const timed={...a,timedWeaponEnhancements:[{skillRow:timedRow,additionalPowerValue:100}]};
  for(const [spec,n] of [[{},8],[{攻撃回数:4},8],[{攻撃回数:2,詳細:'攻撃回数+2'},12],[{攻撃回数:'2倍'},16]]){
    const row={...skill,...spec};
    const result=damage(row,timed);
    assert.equal(result.hits.length,n);
    near(result.detail.power,(45+12+60/n)*.6);
  }
  near(damage({...skill,攻撃回数:4,全威力:'-40%'},timed).detail.power,(45+12+60/8)*.6*.6);
  assert.equal(damage(basic,timed).hits.length,8);
  assert.equal(resolveAttackPower(timedRow,timed),0);
  const body={...a,equipment:[],bodyWeaponLevels:{爪:10}};
  const claw={...skill,攻撃手段:'爪',威力:30,攻撃回数:'2倍'};
  const dc=damage(claw,body);assert.equal(dc.hits.length,4);
  const bodyBuff={...body,timedWeaponEnhancements:[{skillRow:{行動:'A',対象:'自身',攻撃手段:'爪',効果時間:'1t',攻撃回数:'2倍'}}]};
  assert.equal(damage(claw,bodyBuff).hits.length,8);
  assert.equal(damage(claw,{...body,timedWeaponEnhancements:timed.timedWeaponEnhancements}).hits.length,4);
  // P and timed body power must not be divided with the authored additive technique.
  const bear={...a,equipment:[],bodyWeaponLevels:{爪:13},status:{攻撃:247,防御:174,命中:100},
    techniques:[{名前:'熊爪',行動:'P',条件:'爪',打撃:2,怯み:10}]};
  const bearClaw=resolveAttackRows(bear).find(row=>row.名前==='爪');
  const bearStrong={名前:'熊の強打',行動:'A',攻撃タイプ:'加算',攻撃手段:'爪',怯み:20,判定:'攻撃',効果:'必中'};
  // Lv13 claw, attack 247. Typed passive grants use their own scaling and
  // the two-hit rate, independently of the active skill's attack multiplier.
  const clawPower=20*(1+12/34)*3.47;
  const withoutPassive={...bear,techniques:[]};
  for(const row of [bearClaw,bearStrong]){
    near(resolveAttackPower(row,withoutPassive,{unrounded:true}),clawPower);
    near(resolveAttackPower(row,bear,{unrounded:true}),clawPower+2*.6);
    assert.equal(resolveAttackPower(row,bear),95);
  }
  assert.equal(resolveV39SkillStatePower(bearClaw,bear),10*.6);
  assert.equal(resolveV39SkillStatePower(bearStrong,bear),Math.round(20*3.47+10*.6));
  near(damage(bearStrong,bear).detail.power,resolveAttackPower(bearStrong,bear,{unrounded:true}));
  const weaponPassive={...a,techniques:[{名前:'検証武器P',行動:'P',攻撃手段:'武器',威力:2}]};
  for(const n of [1,2,4]){
    const row={...skill,攻撃回数:n};
    near(resolveAttackPower(row,weaponPassive,{unrounded:true}),47+60/n);
    near(damage(row,weaponPassive).detail.power,47+60/n);
  }
  const boostedBody={...body,timedWeaponEnhancements:[{skillRow:{行動:'A',対象:'自身',攻撃手段:'爪',効果時間:'1t',威力:10}}]};
  near(resolveAttackPower(claw,boostedBody,{unrounded:true}),resolveAttackPower(claw,body,{unrounded:true})+10);
  near(damage(claw,boostedBody).detail.power,resolveAttackPower(claw,boostedBody,{unrounded:true}));
  const independent={名前:'独立テスト',行動:'A',攻撃タイプ:'独立',攻撃手段:'念動',対象:'敵',判定:'攻撃',物理:100,攻撃回数:2,効果:'必中'};
  const equipped={...a,equipment:[{...weapon,magicAp:20}]};
  for(const method of ['肉体','翼','爪','武器','魔法','念動','吐息']){
    const row={...independent,攻撃手段:method,AP消費:60};
    assert.equal(resolveAttackApCost(row,equipped),60,method);
    assert.equal(resolveAttackApCost(row),60,method);
  }
  assert.equal(resolveAttackApCost({...independent,攻撃手段:'肉体',AP消費:120},equipped),120);
  assert.equal(resolveAttackApCost({...independent,攻撃手段:'武器',AP消費:0},equipped),0);
  assert.equal(resolveAttackApCost({...skill,AP消費:60},equipped),85);
  assert.equal(resolveAttackApCost({...independent,攻撃タイプ:'魔法',攻撃手段:'魔法',AP消費:60},equipped),80);
  const baseline=damage(independent);assert.equal(baseline.hits.length,2);near(baseline.detail.power,100);
  const shielded={...target,guard:120,barrier:{remaining:10},shield:{remaining:4}};
  const guarded=damage(independent,a,shielded);
  assert.equal(guarded.guardAbsorbed,120);assert.equal(guarded.barrierAbsorbed,10);
  assert.equal(guarded.hits[0],0);near(guarded.hits[1],13.2);
  const applied=applyV39GuardToDamage(shielded,guarded);
  assert.deepEqual(applied.hits,[0,13]);assert.equal(applied.guardRemaining,0);
  assert.equal(applied.guardAbsorbed,120);assert.equal(applied.shieldAbsorbed,4);
  const {v39ConsumedGuardPatch}=await vite.ssrLoadModule('/src/lib/v39-defense-rules.js');
  assert.deepEqual(v39ConsumedGuardPatch(shielded,applied),{guard:0,guardExpiresAtTurn:0});
  const truncated=applyV39GuardToDamage(shielded,{...guarded,hits:guarded.hits.slice(0,1),hitResults:guarded.hitResults.slice(0,1)});
  assert.equal(truncated.guardRemaining,34);assert.equal(truncated.shieldRemaining,0);
  const resistant={...target,level:10,resistances:{炎耐性:25},barrier:{remaining:10},shield:{remaining:5},guard:20};
  const fire=damage({...independent,物理:0,炎:100,攻撃回数:1},a,resistant);
  near(fire.detail.levelReduction,25);near(fire.detail.resistanceRate,.25);
  near(fire.hits[0],4.25);near(fire.guardAbsorbed,20);near(fire.shieldAbsorbed,5);near(fire.barrierAbsorbed,10);
  const missed=damage({...independent,効果:undefined},a,shielded,()=>1);
  assert.equal(missed.guardAbsorbed,0);assert.equal(missed.barrierAbsorbed,0);
  assert.equal(applyV39GuardToDamage(shielded,missed).guardRemaining,120);
  console.log('Combat: fixed/add/multiply/inherit, base/skill split, army hits, guard, barrier/shield, truncation and miss passed.');
}finally{await vite.close();}
