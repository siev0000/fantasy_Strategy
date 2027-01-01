import { normalizeV39EffectTransform } from './v39-effect-transform.js';
import { resolveV39EffectSequence } from './v39-effect-sequence.js';
import weaponTypes from "../../../config/v39-weapon-effect-types.json";
import { hasV39EffectCatalog, isV39EffectSettingsTarget, resolveV39EffectCatalogName } from "./v39-effect-settings.js";
import { resolveV39BundledAttackEffect } from "./v39-bundled-attack-effects.js";
import { resolveV39DefenseKind } from "./v39-defense-rules.js";
import { isV39ExplicitSelfTarget } from "./v39-unit-guarding.js";
import { resolveV39BundledMagicEffect, resolveV39MagicEffectOverride } from "./v39-magic-effect-settings.js";
import { v39AttackEffectMethod } from "./v39-attack-count-effect-settings.js";
import { isV39InvalidDataToken } from "./v39-class-rules.js";

const DAMAGE_CATEGORIES = { 切断:"slash", 貫通:"thrust", 打撃:"strike" };
const PHYSICAL_METHODS = { 剣:"slash",槍:"thrust",角:"thrust",針:"thrust",蹴り:"strike",体当たり:"strike" };
const PHYSICAL_HITS = {
  slash:"ヒット単体＋金属火花（1回）",
  thrust:"ヒット単体＋貫通・衝突（1回）",
  strike:"ヒット単体＋重打・炸裂（1回）"
};
const HIT_METHODS = {...PHYSICAL_METHODS,斬撃:"slash",爪:"slash",刺突:"thrust",牙:"thrust",射撃:"thrust",
  弓:"thrust",銃:"thrust",銃器:"thrust",打撃:"strike",素手:"strike",尾:"strike",翼:"strike",鈍器:"strike",装甲:"strike"};

export function resolveV39PhysicalHitEffect(entry,method,categoryId){
  const type=entry.detail?.damageType;
  // ダメージ判定を優先。無属性の物理攻撃だけ攻撃手段と演出カテゴリで補う。
  if(type&&type!=="物理")return PHYSICAL_HITS[type==="射撃"?"thrust":DAMAGE_CATEGORIES[type]];
  const kind=HIT_METHODS[method];
  if(kind)return PHYSICAL_HITS[kind];
  // 未分類の演出も自動的にslashになるため、状態付与などには流用しない。
  if(type==="物理"||["武器","近接武器","肉体"].includes(method))return PHYSICAL_HITS[categoryId]??PHYSICAL_HITS.strike;
}
const text = value => String(value ?? "").trim();

function physicalCategory(row,method){
  if(PHYSICAL_METHODS[method])return PHYSICAL_METHODS[method];
  if(!["肉体","装甲","武器","近接武器"].includes(method))return "";
  let best=0,id="";
  for(const [key,category] of Object.entries(DAMAGE_CATEGORIES)){
    if(Number(row[key])>best){best=Number(row[key]);id=category;}
  }
  return id||({肉体:"strike",武器:"slash",近接武器:"slash"})[method];
}

function supportEffectCategory(row,selfSupport){
  if(text(row.効果).startsWith("召喚_"))return "summon_special";
  if(!selfSupport&&!isV39ExplicitSelfTarget(row))return "";
  if(resolveV39DefenseKind(row)||Number(row.ガード)>0)return "shield";
  if(Number(row.回復)>0)return "heal";
  return "buff";
}

// 設定を変更せず、今回の攻撃だけに使う形状と色を決定する。
export function resolveV39CombatEffect(skillRow = {}, attacker = {}, categories = [], attributes = [], {automatic = false, selfSupport = false, previewSheet, attackCount = Math.max(1,Math.floor(Number(skillRow.攻撃回数)||1))} = {}) {
  const specified=resolveV39EffectCatalogName(skillRow.アニメ)||text(skillRow.アニメ);
  const breath=v39AttackEffectMethod(skillRow.攻撃手段)==="ブレス";
  const missing=(breath||hasV39EffectCatalog())&&!categories.some(category=>category.id===specified)
    &&!specified.split(":").some(name=>isV39EffectSettingsTarget(name.trim()));
  const explicit=isV39InvalidDataToken(specified)||missing?"":specified;
  const supportId=supportEffectCategory(skillRow,selfSupport);
  const automaticEffect = resolveAutomaticEffect(skillRow,attacker,categories,attributes,explicit,supportId);
  const bundledMagic = !explicit && resolveV39BundledMagicEffect(skillRow);
  const category = categories.find(item=>item.id===automaticEffect.categoryId);
  // On a self buff the attack method names the part being enhanced.
  const bundledAttack = !explicit&&!bundledMagic&&!supportId
    ? resolveV39BundledAttackEffect(skillRow,automaticEffect.attributeName,isV39EffectSettingsTarget,attackCount,
      {categoryCustomized:category?.customized,categoryArtworkCustomized:category?.artworkCustomized,
        categoryEffect:automaticEffect.effectName,findName:resolveV39EffectCatalogName}) : null;
  const bundledEffect = bundledMagic || bundledAttack?.effectName;
  // The creator substitutes a dedicated WebP even before the game has its own copy.
  // Keep the automatic shape and timing, but do not recolor the painted sheet.
  const previewMagic = !explicit && /^(?:magic|thunder)-/.test(previewSheet?.id);
  const fallback = bundledEffect ? {
    ...automaticEffect,effectName:bundledEffect,
    ...(bundledAttack?.clips?{attackClips:bundledAttack.clips}:{}),
    ...(bundledAttack?.dedicated?{dedicated:true}:{}),
    reason:bundledMagic?"同梱の魔法エフェクト":"同梱の攻撃エフェクト",
    settings:{
      ...automaticEffect.settings,
      ...(bundledAttack?.breathStream
        ? {placementMode:category?.placementMode ?? "beam-x",powerScaleAxis:category?.powerScaleAxis ?? "x"}
        : bundledAttack?{rotationDeg:0,offsetX:0,offsetY:0,orientToAttack:true,
          ...(bundledAttack.breath?{placementMode:bundledAttack.placementMode}:{})}:{}),
      sequenceName:bundledEffect,sequenceSteps:resolveV39EffectSequence({baseEffect:bundledEffect})
    }
  } : automaticEffect;
  if((bundledMagic || bundledAttack?.breath || previewMagic) && fallback.settings){
    fallback.attributeName="";
    Object.assign(fallback.settings,{tint:"",gradientEnabled:false,grayscaleBase:false,brightnessPercent:100});
  }
  const spell = automatic ? null : resolveV39MagicEffectOverride(skillRow);
  if (!spell) return fallback;
  return {
    ...automaticEffect,attributeName:fallback.attributeName,effectName:spell.baseEffect,reason:"魔法別設定",
    defaultSpeedPercent:fallback.settings?.playbackSpeedPercent ?? 100,
    settings:{
      ...spell,
      sequenceSteps:resolveV39EffectSequence(spell),
      damageMomentPercent:fallback.settings?.damageMomentPercent ?? 75,
      shakeStartPercent:fallback.settings?.shakeStartPercent ?? 0,
      shakeEndPercent:fallback.settings?.shakeEndPercent ?? 15
    }
  };
}

export function resolveV39AttackAttribute(skillRow, attributes) {
  const method = text(skillRow.攻撃手段);
  let attribute = null;
  let strongest = 0;
  if (method !== "武器") {
    // 同値はスキル内の記載順。属性外のステータスや系統名から色を推測しない。
    for (const [name, raw] of Object.entries(skillRow)) {
      const value = Number(raw);
      const candidate = attributes.find(item => item.name === name);
      if (candidate && Number.isFinite(value) && value > strongest) {
        strongest = value;
        attribute = candidate;
      }
    }
  }
  return attribute;
}

function resolveAutomaticEffect(skillRow, attacker, categories, attributes, explicit, supportId) {
  const specifiedCategory=explicit?categories.find(item=>item.id===explicit):null;
  if (explicit&&!specifiedCategory) return { effectName:explicit, reason:"スキル指定" };
  if (!specifiedCategory&&!supportId&&resolveV39DefenseKind(skillRow)) return { effectName:"シールド", reason:"防御効果" };
  const method = text(skillRow.攻撃手段);
  let category=specifiedCategory||(supportId&&categories.find(item=>item.id===supportId));
  if (!category && method === "武器") {
    const weapon = skillRow.装備元 || attacker.equipment?.find(item => item.slot === "武器1")
      || attacker.equipment?.find(item => item.slot === "武器2");
    const source = weapon?.source || {};
    const type = text(weapon?.攻撃属性 || source.攻撃属性)
      || weaponTypes[text(source.装備名 || weapon?.name || weapon?.equipmentName)];
    const id=DAMAGE_CATEGORIES[type]||physicalCategory(skillRow,method);
    category = categories.find(item => item.id === id);
  } else if(!category) {
    category = categories.find(item => item.name === method || item.aliases?.includes(method)
      || item.id==="breath"&&v39AttackEffectMethod(method)==="ブレス");
    if(!category?.customized){
      const physical=physicalCategory(skillRow,method);
      if(physical)category=categories.find(item=>item.id===physical)??category;
    }
  }
  category ||= categories.find(item => item.id === (method === "武器" ? "weapon" : "slash"));
  const attribute = resolveV39AttackAttribute(skillRow,attributes);
  return {
    effectName:category?.baseEffect || "斬撃",
    reason:specifiedCategory?"スキル指定カテゴリ":"自動選択", categoryId:category?.id || "", attributeName:attribute?.name || "",
    settings:{
      grayscaleBase:!!attribute && attribute.grayscaleBase !== false,
      brightnessPercent:attribute?.brightnessPercent ?? 100,
      hitEffectMode:category?.hitEffectMode || 'none',hitEffectName:category?.hitEffectName || '',
      sequenceName:category?.baseEffect || "斬撃",
      sequenceSteps:resolveV39EffectSequence({...category,decorationEffect:attribute?.decorationEffect}),
      rotationDeg:category?.rotationDeg || 0, offsetX:category?.offsetX || 0, offsetY:category?.offsetY || 0,
      orientToAttack:category?.orientToAttack === true,
      placementMode:category?.placementMode || 'target',
      areaDisplay:category?.areaDisplay || 'center',
      areaTiming:category?.areaTiming || 'simultaneous',
      areaDelayMs:normalizeV39EffectTransform(category).areaDelayMs,
      powerScaleAxis:category?.powerScaleAxis || 'both',
      scaleMultiplierPercent:category?.scaleMultiplierPercent ?? 100,
      playbackSpeedPercent:category?.playbackSpeedPercent ?? 100,
      shakeStartPercent:category?.shakeStartPercent ?? 0,
      shakeEndPercent:category?.shakeEndPercent ?? 15,
      damageMomentPercent:category?.damageMomentPercent ?? 75,
      tint:attribute?.tint || "", gradientEnabled:attribute?.gradientEnabled === true,
      gradientColorA:attribute?.gradientColorA, gradientColorB:attribute?.gradientColorB,
      gradientDirection:attribute?.gradientDirection, gradientMotionMode:attribute?.gradientMotionMode,
      gradientStartPercent:attribute?.gradientStartPercent, gradientEndPercent:attribute?.gradientEndPercent,
      gradientSpeedPercentPerSecond:attribute?.gradientSpeedPercentPerSecond,
      colorStrengthPercent:attribute?.colorStrengthPercent ?? 100
    }
  };
}
