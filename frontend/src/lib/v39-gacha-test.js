import config from "../../../config/v39-gacha-test.json";
import triggerFixture from '../../../config/v39-skill-trigger-test.json';
import {createV39EquipmentEntry} from "./v39-equipment-rules.js";
import {resolveV39GachaEquipment} from "./v39-gacha-equipment.js";
import {normalizeV39GachaExploration} from "./v39-gacha-exploration.js";
import {buildV39UnitEntity} from "./v39-unit-creation-rules.js";
import {resolveV39UnitBodyShape} from "./v39-body-types.js";
import {gachaBodySize} from "./v39-gacha-field-rules.js";
import {classData,getGameDataRows} from "./game-data-registry.js";
import {describeV39TestSkillData,getV39TestSkillRows} from "./v39-test-skill-rules.js";
import {getV39MagicSkillRows} from "./v39-magic-skill-list.js";
import {isV39GachaForestTransform} from "./v39-tile-transform.js";
import {normalizeV39WeaponGenerationSkill} from "./v39-generated-weapon.js";
import {isV39DamagePlacement,touchesV39DamageZone} from "./v39-gacha-damage-zones.js";
import {applyV39TerrainModifiers} from "./v39-terrain-modifiers.js";
import {gachaWeatherAt,gachaWeatherCommand} from "./v39-gacha-weather-rules.js";
import {escapeHtml} from "./escape-html.js";
import {techniqueFromRow} from "../v39/unit/v39-character-derived-rules.js";
import {buildV39MonsterCatalog} from "../v39/ui/v39-monster-catalog.js";
import {resolveV39EnemyClassGrowth} from "./v39-enemy-class-composition.js";
import {isV39ProfessionClassRow} from "./v39-class-rules.js";
import {resolveV39FusionRequirementNames} from "./v39-fusion-material-types.js";
import {getV39FusionMainClassFailure,matchV39FusionMaterialRequirement,matchesV39FusionRecipeSlot} from "./v39-monster-fusion.js";

export * as testTerrain from "../v39/ui/v39-gacha-test-terrain.js";
export const V39_GACHA_TEST_PRESETS=config.presets;
export const V39_GACHA_TEST_TICKETS=99;

// 召喚テストの手動選択専用。習得一覧・AI・出現敵には登録しない。
const illusionTest=triggerFixture.actions.find(row=>row.名前==="検証・幻覚設置");
export const V39_GACHA_AREA_TESTS=[
  ["通常ブレス","ブレス","直線","line","炎","幅1マス・手前の敵で止まる"],
  ["拡散ブレス","ブレス","扇","fan","炎","距離に応じて広がり、偶数列の両端は威力50%"],
  ["熱線","ブレス","直線","line","炎","指定方向へ敵を貫通",{効果:"貫通",アニメ:"熱線"}],
  ["薙ぎ払い","爪","前方","front","切断","前方へ幅3マス"],
  ["尻尾回転","尾","周囲","around","打撃","自身中心・手前の敵が遮る"],
  ["咆哮","音","全体","all","音","自身中心・地上と空中"],
  ["地上限定・咆哮","音","全体","all","音","着地中の敵のみ。飛行能力の有無は問わない",{高度:"地上"}],
  ["空中限定・咆哮","音","全体","all","音","飛行中の敵のみ。地上の大型は対象外",{高度:"空中"}],
  ["地響き","肉体","円","ground","打撃","自身中心・地上のみ",{アニメ:"地震"}],
  ["爆裂弾","射撃","炸裂","circle","炎","着弾地点から半径1マス",{炸裂:10,アニメ:"火球"}],
  ["集中砲火","射撃","縦","column","貫通","指定列を地上から上空まで"],
  ["衝撃波","独立攻撃","横","row","打撃","指定した高度の射程内全域"],
  ["雷の壁","独立攻撃","ライン","segment","雷","始点、終点を選び、終点を再タップ",{アニメ:"前駆放電"}]
].map(([名前,攻撃手段,範囲,範囲検証,属性,検証説明,extra])=>{
  const row={名前,攻撃手段,範囲,テスト専用:true,行動:"A",対象:"敵",攻撃タイプ:"独立",
    判定:"攻撃",AP消費:10,射程:30,[属性]:10,...extra};
  return {...row,範囲検証,検証説明,詳細:describeV39TestSkillData(row)};
});
V39_GACHA_AREA_TESTS.push({...illusionTest,範囲検証:"circle",テスト専用:true,
  検証説明:illusionTest.詳細,詳細:describeV39TestSkillData(illusionTest)});

export function getV39GachaTestMagic(){
  const extra=getV39TestSkillRows().filter(row=>row.名前==="検証・扇形放電");
  // 森への単独変換は召喚戦場の地上マスでも処理できる。
  return new Set(getV39MagicSkillRows().concat(extra)
    .filter(row=>isV39GachaForestTransform(row)||!/_変換$|^(転移|蘇生|召喚|呼集|合体)(?:_|$)/.test(row.効果))
    // Keep selection identity separate from a learned copy of the same skill.
    .map(row=>gachaWeatherCommand({...normalizeV39WeaponGenerationSkill(row)})));
}

// 図鑑の最大Lv表示と同じ出現行を選び、素材専用の定義には適用しない。
let testCatalog;
function catalogDefinitions(){
  if(testCatalog)return testCatalog;
  const classes=new Set(classData.filter(row=>Number(row.HP)>0).map(row=>row.名前));
  const definitions=new Map();
  for(const entry of buildV39MonsterCatalog()){
    const {name,forms,maxFormIndex}=entry;
    const {composition}=forms[maxFormIndex];
    if(composition&&classes.has(composition.race)&&classes.has(composition.className)){
      const level=composition.maxLevel;
      const growth=resolveV39EnemyClassGrowth(composition,level);
      const levelsByClass=Object.fromEntries(composition.entries.filter(item=>item.max>0).map(item=>[item.name,item.max]));
      definitions.set(name,{name,race:composition.race,className:growth.className??composition.className,level,
        prerequisiteClassLevels:growth.prerequisiteClassLevels,
        fusionGrowth:{gachaCatalogName:name,baseLevel:level,levelsByClass}});
      continue;
    }
    // Lv表記が未完成の既存個体は、従来の検証用設定で残す。
    const variant=classes.has(name)?{race:name,className:name}:
      entry.artworkUnits.find(unit=>classes.has(unit.race)&&classes.has(unit.className));
    if(variant)definitions.set(name,{name,race:variant.race,className:variant.className,level:10});
  }
  testCatalog=definitions;
  return definitions;
}

function testDefinition(role){
  if(role.level!=null)return role;
  const name=role.catalogName??role.race;
  const definition=catalogDefinitions().get(name);
  if(!definition)throw new Error(`召喚バトル検証の出現敵が見つかりません：${name}`);
  return {...role,...structuredClone(definition),name:role.name??name};
}

function buildTestUnits(definitions,roster){
  const ids=new Set(roster.map(unit=>unit.id));
  let serial=0;
  return definitions.map(({race,className=race,name=race,level,requiredClass,requiredClasses=requiredClass?[requiredClass]:[],
    prerequisiteClassLevels=Object.fromEntries(requiredClasses.map(name=>[name,1])),fusionGrowth})=>{
    let id;
    do { id=`gacha-test-unit-${++serial}`; } while(ids.has(id));
    const raceOnly=race===className;
    const prerequisiteLevels=Object.values(prerequisiteClassLevels).reduce((sum,value)=>sum+value,0);
    const unit=buildV39UnitEntity({id,name,race,className,level,raceOnly,isNamed:false,
      isMob:raceOnly,unitType:raceOnly?"通常ユニット":"ヒーロー",fusionGrowth,
      equipment:resolveV39GachaEquipment({name,race,className,fusionGrowth}),
      ...(prerequisiteLevels?{prerequisiteClassLevels,
        classGrowthStart:{level,raceLevels:level-prerequisiteLevels,classLevels:0}}:{})});
    if(!unit.derivedCharacter?.ok)throw new Error(`召喚バトル検証用ユニットを生成できません: ${race} / ${className}`);
    return unit;
  });
}

const {defender,attacker,target}=config.defenseTest;
const {races,passives,placements}=config.terrainTest;
// CSの公開前でも、地形検証だけは原本の6件と同じ設定で操作できる。
const weatherTests=[
  ["雨雲","水",3,10,"雨",5],["雪曇","氷",3,10,"雪",5],["吹雪","氷",4,13,"吹雪",5],
  ["暴風雨","風",7,20,"暴風雨",6],["雲操作","風",3,10,"雲選択",5],["天候操作","風",4,13,"選択",6]
].map(([名前,系統,Rank,MP消費,kind,turns])=>({
  名前,系統,Rank,MP消費,行動:"A",AP消費:60,攻撃手段:"魔法",対象:"戦場",効果:"天候_"+kind,効果時間:turns+"t",
  詳細:`Rank:${Rank} 攻撃手段:魔法 対象:戦場 効果:天候_${kind} 効果時間:${turns}t`
}));
const rainPassive={名前:"検証・雨の加護",行動:"P",条件:"天候_雨",防御:10,詳細:"条件:天候_雨 防御+10"};
const terrainTeam=withPassives=>races.map(race=>({
  race,
  skills:[...weatherTests.map(row=>row.名前),"極渦",rainPassive.名前,...placements,...(withPassives?passives:[])]
}));
const illusionTeam=["スライム","ホーク","ウルフ"].map(race=>({
  race,skills:["検証・幻影","検証・通常攻撃","TEST_炸裂","検証・幻覚設置","虹の幻影"]
}));
export const V39_GACHA_BATTLE_TESTS={
  illusion:{label:"幻影検証",allies:illusionTeam,opponents:illusionTeam},
  defense:{label:"壁・柵・結界の検証",allies:[defender,attacker,target],opponents:[attacker,defender,target]},
  terrain:{label:"地形検証",allies:terrainTeam(true),opponents:terrainTeam(false)},
  flight:{label:"大型・飛行の検証",...config.flightTest},
  large:{label:"大型同士の検証",...config.largeTest,fixedMulti:true,
    formations:[...config.largeComparisons,{label:"従来の大型編成",...config.largeTest}]}
};

export function getV39GachaTestTeams(kind,multiBattle,formationIndex=0){
  const preset=V39_GACHA_BATTLE_TESTS[kind];
  const formation=preset.formations?.[formationIndex]??preset;
  const count=preset.fixedMulti||multiBattle?3:1;
  const team=roles=>roles.slice(0,count).map(testDefinition);
  return {allies:team(formation.allies),opponents:team(formation.opponents)};
}

export function previewV39GachaTestTeams(kind,multiBattle,formationIndex){
  const teams=getV39GachaTestTeams(kind,multiBattle,formationIndex);
  if(kind!=="large")return teams;
  const describe=roles=>buildTestUnits(roles,[]).map(unit=>{
    const siz=unit.status?.SIZ??unit.SIZ;
    const shape=resolveV39UnitBodyShape(unit)??unit.bodyShape;
    return {name:unit.name,level:unit.level,shape,siz,...gachaBodySize(siz,shape)};
  });
  return {allies:describe(teams.allies),opponents:describe(teams.opponents)};
}

export const buildV39GachaDefenseTest=multiBattle=>buildV39GachaBattleTest("defense",multiBattle);
export const buildV39GachaFlightTest=multiBattle=>buildV39GachaBattleTest("flight",multiBattle);

// Build temporary opponents and allies together so their IDs never collide.
export function buildV39GachaBattleTest(kind,multiBattle,formationIndex){
  const {allies,opponents}=getV39GachaTestTeams(kind,multiBattle,formationIndex);
  const roles=[...allies,...opponents];
  const rows=new Map([...getGameDataRows("スキル一覧"),...getV39TestSkillRows()].map(row=>[row.名前,row]));
  if(kind==="terrain"){
    rows.set(rainPassive.名前,rainPassive);
    for(const row of weatherTests)if(rows.get(row.名前)?.行動!=="A")rows.set(row.名前,row);
  }
  const fire=rows.get("炎の壁");
  if(fire&&!isV39DamagePlacement(fire)){
    rows.set(fire.名前,{...fire,対象:"地点",範囲:"単体",効果:"設置",効果時間:"2t",
      詳細:"検証用・1マスに2ターン設置。敵味方とも設置・進入時に1倍、ターン終了・開始時に各1.5倍。"});
  }
  // Only the temporary defense roster uses these two variants of the one-tile wall.
  const wall=rows.get("TEST_壁");
  if(wall)for(const [名前,素材] of [["石壁","石"],["溶岩の壁","溶岩"]]){
    rows.set(名前,{...wall,名前,素材,対象:"地点"});
  }
  const fighters=buildTestUnits(roles,[]).map((unit,index)=>{
    const {skills}=roles[index];
    if(!skills?.length)return unit;
    const extras=skills.map(name=>{
      const row=rows.get(name);
      if(!row)throw new Error(`検証スキルが見つかりません：${name}`);
      return techniqueFromRow(name,row.行動==="P"||row.対象?row:{...row,対象:row.効果==="結界"?"地点":"相手"});
    });
    const techniques=[...extras,...unit.techniques.filter(skill=>!skills.includes(skill.name))];
    return {...unit,...(kind==="illusion"?{illusionTest:true}:{}),techniques,derivedCharacter:{...unit.derivedCharacter,techniques}};
  });
  return {allies:fighters.slice(0,allies.length),opponents:fighters.slice(allies.length)};
}

// 検証画面も実戦と同じ地形補正と設置範囲を参照する。
export function renderV39TerrainTest(match,unit){
  const {map,state}=match;
  const adjusted=applyV39TerrainModifiers(unit,map,state);
  const signed=values=>Object.entries(values).filter(([,n])=>n)
    .map(([key,n])=>key+(n>0?"+":"")+n).join("　")||"なし";
  const held=unit.techniques.filter(skill=>passives.includes(skill.name));
  const active=held.filter(skill=>adjusted.passiveContextSkillNames.includes(skill.name));
  const total=Object.assign({},...Object.values(adjusted.terrainAdjustmentDeltas));
  const remaining=map.gachaWeather?.expiresAtTurn-match.turn();
  const weather=gachaWeatherAt(map)||"なし";
  const lines=[
    ["天候",remaining>0?`${weather}（残り${remaining}T → ${map.gachaBaseWeather||"なし"}）`:weather],
    ["天候パッシブ",adjusted.passiveContextSkillNames.includes(rainPassive.名前)?rainPassive.名前+" 防御+"+rainPassive.防御:"発動なし"],
    ["判定地形",map.isGachaAirborne(unit)?"飛行中（地形無効）":adjusted.terrainModifierSource],
    ["地形補正",signed(adjusted.terrainModifiers)],
    ["発動中",held.length?active.map(skill=>skill.name).join("・")||"該当なし":"地形パッシブなし"],
    ["補正合計",signed(total)]
  ];
  const deployed=[...match.deployed(0),...match.deployed(1)];
  const zones=map.damageZones.filter(zone=>zone.expiresAtTurn>match.turn());
  if(!zones.length)lines.push(["設置","なし"]);
  for(const zone of zones){
    const inside=deployed.filter(member=>member.hp>0&&touchesV39DamageZone(zone,member,map,state));
    lines.push([zone.name,`残り${zone.expiresAtTurn-match.turn()}T・${zone.columns.length}マス　範囲内 ${inside.map(member=>member.name).join("・")||"なし"}`]);
  }
  if(zones.length)lines.push(["倍率","設置・通過 ×1、手番終了・開始 各×1.5"]);
  return '<div class="v39-terrain-report">'+lines.map(([label,value])=>
    `<div><b>${escapeHtml(label)}</b> ${escapeHtml(value)}</div>`).join("")+'</div>';
}

export function createV39GachaTestProgress(){
  const starters=config.startingUnits.map(testDefinition);
  const seededNames=new Set(starters.map(unit=>unit.name??unit.race));
  const others=[...catalogDefinitions().values()].filter(unit=>!seededNames.has(unit.name));
  const units=buildTestUnits([...starters,...structuredClone(others)],[]);
  const selectedId=units[0].id;
  const inventory=config.equipment.map(({name,rarity,count})=>({item:createV39EquipmentEntry(name,rarity),count}));
  const exploration=normalizeV39GachaExploration({starterConfirmed:true,tickets:V39_GACHA_TEST_TICKETS,inventory},units,selectedId);
  return {units,selectedId,exploration,mixedFusionSpecies:[],battle:null,pendingReward:""};
}

export function buildV39GachaTestMaterials(id,roster){
  const preset=config.presets.find(row=>row.id===id);
  return preset?buildTestUnits(preset.units,roster):[];
}

function prepareSharedClassMaterials(race,roster,selectedIds,requiredClasses){
  const living=roster.filter(unit=>unit.hp>0);
  const prefer=id=>[...living].sort((a,b)=>Number(b.id===id)-Number(a.id===id));
  const recipe={sharedClasses:requiredClasses};
  const matchingMains=prefer(selectedIds[0]).filter(unit=>matchesV39FusionRecipeSlot(recipe,unit,0,race));
  const subs=prefer(selectedIds[1]);
  const covers=(main,sub)=>requiredClasses.every(name=>
    matchV39FusionMaterialRequirement(main,name)||matchV39FusionMaterialRequirement(sub,name));
  for(const main of matchingMains){
    const sub=subs.find(unit=>unit.id!==main.id&&covers(main,unit));
    if(sub)return {added:[],materialIds:[main.id,sub.id]};
  }
  const added=[];
  function addUnit(classes){
    const [unit]=buildTestUnits([{race,level:10,requiredClasses:classes}],[...roster,...added]);
    added.push(unit);
    return unit;
  }
  const main=matchingMains[0]??addUnit([requiredClasses[0]]);
  const missing=requiredClasses.filter(name=>!matchV39FusionMaterialRequirement(main,name));
  const sub=subs.find(unit=>unit.id!==main.id&&covers(main,unit))??addUnit(missing);
  return {added,materialIds:[main.id,sub.id]};
}

export function prepareV39GachaTestRecipeMaterials(slots,roster,selectedIds,mainSlot=0,sharedClasses=[],mainClassRequirement,recipe){
  if(slots.length<2||slots.length>12)return null;
  if(sharedClasses.length)return prepareSharedClassMaterials(slots[0],roster,selectedIds,sharedClasses);
  const added=[];
  const used=new Set();
  const requirements=recipe?.requirements?.flatMap(row=>Array(Math.min(13,row?.count??0)).fill(row))??[];
  const eligible=(unit,name,index)=>!used.has(unit.id)&&
    (recipe?matchesV39FusionRecipeSlot(recipe,unit,index,name):matchV39FusionMaterialRequirement(unit,name))
    &&(index!==mainSlot||unit.hp>0&&!getV39FusionMainClassFailure(mainClassRequirement,unit));
  const assigned=slots.map((name,index)=>{
    const unit=roster.find(unit=>unit.id===selectedIds[index]&&eligible(unit,name,index));
    if(unit)used.add(unit.id);
    return unit;
  });
  for(const [index,name] of slots.entries()){
    if(assigned[index])continue;
    let unit=roster.find(unit=>unit.hp>0&&eligible(unit,name,index));
    if(!unit){
      const names=resolveV39FusionRequirementNames(name);
      const rows=names.map(name=>classData.find(row=>row.名前===name)).filter(Boolean);
      const base=rows.find(row=>Number(row.HP)>0&&!isV39ProfessionClassRow(row));
      const testSpecies=requirements[index]?.testSpecies;
      const definition=testSpecies?{race:testSpecies,level:index===mainSlot?20:10}:
        base?{race:base.名前,level:10}:rows.length?{race:"ウルフ",level:10,requiredClass:rows[0].名前}:null;
      if(!definition)return null;
      if(index===mainSlot&&mainClassRequirement){
        const {className,level}=mainClassRequirement;
        definition.prerequisiteClassLevels={
          ...(definition.requiredClass?{[definition.requiredClass]:1}:{}),[className]:level
        };
        const reserved=Object.values(definition.prerequisiteClassLevels).reduce((sum,value)=>sum+value,0);
        definition.level=Math.max(definition.level,1+reserved);
        if(testSpecies)definition.fusionGrowth={baseLevel:definition.level,
          levelsByClass:{[definition.race]:definition.level-reserved,...definition.prerequisiteClassLevels}};
      }
      [unit]=buildTestUnits([definition],[...roster,...added]);
      if(!eligible(unit,name,index))return null;
      added.push(unit);
    }
    assigned[index]=unit;
    used.add(unit.id);
  }
  return {added,materialIds:assigned.map(unit=>unit.id)};
}
