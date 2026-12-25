import assert from "node:assert/strict";
import { mkdirSync,writeFileSync } from "node:fs";
import { chromium } from "file:///C:/Users/skkt3/.codex/skills/develop-web-game/node_modules/playwright/index.mjs";

const out="output/web-game/bow-skills";
mkdirSync(out,{recursive:true});
const browser=await chromium.launch();
try {
  for (const width of [1100,390]) {
    const page=await browser.newPage({viewport:{width,height:844}}),errors=[];
    page.on("pageerror",e=>errors.push(String(e)));
    await page.goto("http://127.0.0.1:3000",{waitUntil:"networkidle"});
    await page.locator("[data-v39-cave-test]").click();
    await page.getByRole("button",{name:"探索ゲーム",exact:true}).click();
    await page.getByRole("button",{name:"探索開始",exact:true}).click();
    await page.waitForTimeout(600);
    const report=await page.evaluate(async()=>{
      const combat=await import("/src/lib/v39-combat-engine.js");
      window.__v39SuppressCombatEffects=true;
      const map=window.__v39FieldRuntime.mapData;
      map.grid=map.grid.map(row=>row.map(()=>"洞窟"));map.worldWrapEnabled=false;
      map.heightLevelMap=map.grid.map(row=>row.map(()=>0));map.defenseStructures=[];
      const rows=window.getGameDataRows("スキル一覧"),find=name=>rows.find(row=>row.名前===name);
      const arrow=find("貫通矢"),passive=find("弓の使い手"),precision=find("精度");
      const weapon=name=>window.getGameDataRows("装備").find(row=>row.装備名===name);
      const bow={slot:"武器2",name:"弓",source:weapon("弓")};
      const gun={slot:"武器1",name:"銃",source:weapon("銃")};
      const sword={slot:"武器1",name:"剣",power:100,range:10};
      const actor={id:"bow-fixture",status:{攻撃:100,命中:100},equipment:[sword,bow],techniques:[]};
      const target={id:"bow-target",level:1,status:{防御:0,速度:100},resistances:{}};
      const damage=(skillRow,techniques=[])=>window.computeV39AttackDamage({attacker:{...actor,techniques},target,skillRow,random:()=>0.5});
      const arrowDamage=damage(arrow),swordDamage=damage(find("闘気撃"));
      const accuracy=damage(arrow,[{source:precision}]).detail.accuracy;
      const melee=find("闘気撃");
      const shotBonus={名前:"射撃強化",行動:"P",攻撃手段:"射撃",射撃:10};
      const psychic={名前:"念動武装",行動:"P"};
      const attack=(item,攻撃,skillRow=combat.buildWeaponAttackRow(item),techniques=[])=>{
        const attacker={...actor,equipment:[item],status:{攻撃,命中:100,精神:300},techniques};
        const {detail}=combat.computeAttackDamage({attacker,target,skillRow,random:()=>0.5});
        return {power:detail.power,type:detail.damageType,hits:detail.attackCount,
          critical:[detail.criticalRate,detail.criticalMultiplier],
          range:combat.resolveAttackRawRange(skillRow,attacker),melee:combat.isV39FenceMelee(skillRow,attacker)};
      };
      const typedGun={...gun,source:{...gun.source,打撃:8,特性1:"片手補正",特性2:"火器"},enchantAttackFields:{射撃:5}};
      const pierceBonus={名前:"貫通強化",行動:"P",条件系統:"貫通",貫通:10};
      const reduction=(item,skillRow,techniques=[])=>{
        const attacker={...actor,equipment:[item],techniques};
        const defender={...target,level:10,resistances:{遠隔軽減:5,貫通耐性:20}};
        const {detail}=combat.computeAttackDamage({attacker,target:defender,skillRow,random:()=>0.5});
        return [detail.damageType,detail.power,detail.rangedReduction,detail.levelReduction,detail.reducedPower,detail.resistanceRate];
      };
      const checks={
        shotReduction:reduction(bow,combat.buildWeaponAttackRow(bow),[shotBonus,pierceBonus]),
        gunReduction:reduction(gun,combat.buildWeaponAttackRow(gun)),
        arrowReduction:reduction(bow,arrow,[shotBonus,pierceBonus]),
        meleeReduction:reduction({...gun,source:{...gun.source,貫通:10}},melee,[shotBonus]),
        bowCritical:attack(bow,100).critical,
        skillCritical:attack({...gun,criticalRate:20,criticalPower:180},100,{...melee,Cr率:3,Cr威力:10},
          [{名前:"武器の会心",行動:"P",攻撃手段:"武器",Cr率:5,Cr威力:15}]).critical,
        swordCritical:attack({...sword,criticalRate:8,criticalPower:120},100,melee).critical,
        bows:[attack(bow,0).power,attack(bow,100).power],
        guns:[attack(gun,0).power,attack(gun,200).power,attack(gun,200,undefined,[psychic]).power],
        shot:attack(typedGun,100),strike:attack(typedGun,100,melee,[shotBonus]),
        bowStrike:attack(bow,100,melee,[passive,shotBonus]),gunStrike:attack(gun,100,melee),
        boosted:attack(bow,100,undefined,[shotBonus]).power,
        nonFirearm:attack({...gun,source:{...gun.source,特性1:null}},100).power,
        skill:attack(gun,200,{名前:"試験射撃",行動:"A",攻撃タイプ:"加算",攻撃手段:"射撃",判定:"攻撃",射撃:15})
      };
      const state=window.getV39GameState(),player=state.players[0],original=player.factionState.units[0];
      const setActor=(level,underground=true)=>{
        map.isUnderground=underground;
        window.setV39GameState({players:[{...player,factionState:{...player.factionState,squads:[],
          selectedUnitId:original.id,combatRuntime:{},units:[{...original,race:"只人",className:"アーチャー",level,
            x:5,y:10,equipment:[{slot:"武器1",name:"弓"}],ap:100,currentAp:100,testSkillNames:[]}]}}],
          neutralVillages:[],enemies:[],timeline:{...state.timeline,turnNumber:1,phase:"player"}});
        return window.getV39ActiveFactionState().units[0];
      };
      const first=setActor(1,false),fraction=window.buildV39AttackAreaScaleMap(first,{x:8,y:10},arrow);
      const next=setActor(9,false),full=window.buildV39AttackAreaScaleMap(next,{x:8,y:10},arrow);
      const underground=setActor(1,true),caveArea=window.buildV39AttackAreaScaleMap(underground,{x:10,y:10},arrow);
      const fixture={...first,techniques:[],equipment:[bow]};
      map.isUnderground=false;
      const basic={名前:"射程15",行動:"A",物理:100,射程:15};
      const fractional15=window.buildV39AttackAreaScaleMap(fixture,{x:7,y:10},basic);
      map.isUnderground=true;
      const final=setActor(9,true);
      window.dispatchEvent(new CustomEvent("v39:unit-selected",{detail:{unitId:final.id}}));
      return {checks,arrowPower:arrowDamage.detail.power,swordPower:swordDamage.detail.power,accuracy,
        rangeBonus:arrow.射程補正,passiveBonus:passive.射程補正,
        fraction:fraction.get("8,10"),full:full.get("8,10"),cave:caveArea.get("10,10"),fractional15:fractional15.get("7,10"),
        arrowData:arrow,passiveData:passive};
    });
    assert.deepEqual(report.checks,{
      shotReduction:["貫通",100,5,25,75,0.2],
      gunReduction:["貫通",40,5,25,15,0.2],
      arrowReduction:["貫通",130,5,25,105,0.2],
      meleeReduction:["貫通",60,0,20,40,0.2],
      bowCritical:[0.1,1.35],skillCritical:[0.13,1.4],swordCritical:[0.08,1.2],
      bows:[40,80],guns:[40,40,40],
      shot:{power:45,type:"貫通",hits:3,range:20,melee:false,critical:[0.1,1.4]},
      strike:{power:56,type:"打撃",hits:1,range:0,melee:true,critical:[0.05,1.15]},
      bowStrike:{power:90,type:"物理",hits:1,range:0,melee:true,critical:[0.05,1.15]},
      gunStrike:{power:60,type:"物理",hits:1,range:0,melee:true,critical:[0.05,1.15]},
      boosted:90,nonFirearm:80,
      skill:{power:45,type:"貫通",hits:3,range:20,melee:false,critical:[0.1,1.4]}
    });
    assert.equal(report.arrowPower,110);assert.equal(report.swordPower,240);assert.equal(report.accuracy,110);
    assert.equal(report.rangeBonus,5);assert.equal(report.passiveBonus,10);
    assert.equal(report.fraction,0.5);assert.equal(report.full,1);assert.equal(report.cave,1);assert.equal(report.fractional15,0.5);
    await page.locator('[data-foot="squad"]').click();
    await page.locator('[data-squad-detail-tab="action"]').click();
    assert.equal((await page.locator('[data-v39-technique-name="貫通矢"] .technique-range').textContent()).trim(),"射 35");
    assert.equal((await page.locator('[data-v39-technique-name="弓"] .technique-range').textContent()).trim(),"射 30");
    assert.equal((await page.locator('[data-v39-technique-name="弓の使い手"] .technique-range').textContent()).trim(),"射 +10");
    await page.locator('[data-v39-technique-name="貫通矢"]').click();
    const cast=await page.evaluate(()=>{
      const state=window.getV39GameState(),player=state.players[0],unit=player.factionState.units[0];
      const enemy={id:"bow-victim",name:"弓試験敵",worldId:state.activeWorldId,x:8,y:10,hp:5000,currentHp:5000,maxHp:5000,level:1,
        status:{防御:0,精神:0,速度:1},resistances:{}};
      window.setV39GameState({enemies:[enemy]});
      const row=window.getGameDataRows("スキル一覧").find(row=>row.名前==="貫通矢");
      const ok=window.executeV39FactionCombatAction({playerId:player.id,attackerId:unit.id,target:{x:8,y:10},skillRow:row});
      return {ok,hp:window.getV39GameState().enemies[0].hp,ap:window.getV39ActiveFactionState().units[0].ap};
    });
    assert.ok(cast.ok);assert.ok(cast.hp<5000);assert.equal(cast.ap,0);
    await page.screenshot({path:`${out}/${width}.png`});
    assert.deepEqual(errors,[]);writeFileSync(`${out}/${width}.json`,JSON.stringify({report,cast},null,2));
    console.log(`${width}: bow and firearm power, melee, offhand matching, passive +10, fractional range, AP100 and actual hit OK`);
    await page.close();
  }
} finally {await browser.close();}
