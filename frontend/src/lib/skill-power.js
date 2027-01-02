import { DAMAGE_TYPE_FIELDS, SKILL_STATE_KEYS } from "../constants/unitCommon.js";
import { normalizeScoutKey, resolveUnitScoutValue } from "../composables/unitCoreUtils.js";
import {V39_CONTROL_STATUS_FIELDS,V39_NUMERIC_STATUSES,resolveV39ControlStatusPower,resolveV39NumericStatusPower} from './v39-control-status.js';
import {abilityDamageTarget} from './v39-ability-damage.js';
import {V39_BODY_WEAPON_BALANCE} from './v39-gameplay-balance.js';

export const DAMAGE_SUM_KEYS = [...DAMAGE_TYPE_FIELDS,'力場'];
export { SKILL_STATE_KEYS };

export function toSafeNumber(value, fallback = null) {
  if (value === null || value === undefined || value === "") return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeText(value) {
  return String(value ?? "").trim();
}

function parseTokenList(text) {
  return normalizeText(text)
    .split(/[\s/／・,，]+/)
    .map(token => normalizeText(token))
    .filter(Boolean);
}

// 戦闘・ユニット表示では使用者全体、クラス選択では平坦なマスタ行を受け取る。
export function resolveStatusValue(source, key) {
  if (!source || !key) return 0;
  if (normalizeScoutKey(key) === "索敵") return resolveUnitScoutValue(source, {roundTo1: Number});
  const status = source.status ?? source;
  if (/^lv$/i.test(key)) return 10 * toSafeNumber(source.level ?? source.Lv ?? source.lv ?? status.Lv, 0);
  const field = key === "-APP" ? "APP" : key;
  let value = source.skillLevels?.[field] ?? status[field];
  if (value == null) {
    if (field === "魔法技術") value = source.skillLevels?.魔術 ?? status.魔術;
    if (field === "移動速度" || field === "移動") value = status.移動 ?? source.movement;
    if (field === "最大HP") value = status.HP ?? source.maxHp;
    // カードの肉体欄と同じ能力値を参照。攻撃の威力や武器の品質倍率は再計算しない。
    const level = source.bodyWeaponLevels?.[field] ?? source.derivedCharacter?.bodyWeaponLevels?.[field];
    if (value == null && level != null) value = toSafeNumber(level, 0) * V39_BODY_WEAPON_BALANCE.levelDivisor;
  }
  const num = toSafeNumber(value, 0);
  return key === "-APP" && num !== 0 ? -num : num;
}

export function resolveScaleStatValue(raw, statusSource) {
  const direct = toSafeNumber(raw, null);
  if (direct !== null) return direct;
  if (normalizeText(raw).startsWith('最大_')) return Math.max(0,...normalizeText(raw).slice(3).split('_').map(key=>resolveStatusValue(statusSource,key)));
  const tokens = parseTokenList(raw);
  if (!tokens.length) return 0;
  for (const token of tokens) {
    const stat = resolveStatusValue(statusSource, token);
    if (stat !== 0) return stat;
  }
  return 0;
}

export function resolveSkillBasePower(row) {
  const explicitPower = toSafeNumber(row?.全威力, null);
  if (explicitPower !== null) return explicitPower;
  let sum = 0;
  let found = false;
  for (const key of DAMAGE_SUM_KEYS) {
    const value = toSafeNumber(row?.[key], null);
    if (value === null) continue;
    sum += value;
    found = true;
  }
  // Generic additive power is authored separately from elemental allocation.
  if (row?.攻撃タイプ === "加算") sum += toSafeNumber(row?.威力, 0);
  return found || row?.攻撃タイプ === "加算" ? sum : 0;
}

export function resolveSkillAllPowerMultiplier(row) {
  if (row?.__allPowerMultiplier != null) return row.__allPowerMultiplier;
  const match = normalizeText(row?.全威力).match(/^([+-]?\d+(?:\.\d+)?)%$/);
  return match ? Math.max(0,1+Number(match[1])/100) : null;
}

// Use the same base on the skill card and on each successful hit.
export function resolveSkillBurnPower(row,effects) {
  const fixed=toSafeNumber(row.燃焼);
  if(fixed!==null)return Math.max(0,fixed);
  if(!effects.includes('燃焼'))return 0;
  if(row.名前==='雷火')return Math.round(Math.max(0,toSafeNumber(row.雷,0))*.30);
  return Math.max(0,toSafeNumber(row.炎,0));
}

export function resolveSkillBaseState(row) {
  if(!row)return 0;
  const effects=normalizeText(row.効果).split(/[\s/／,:：|]+/);
  const keys=new Set([...SKILL_STATE_KEYS,...V39_NUMERIC_STATUSES].filter(key=>!['疲労','麻痺'].includes(key)));
  if(!effects.includes('麻痺')||effects.includes('毒'))keys.add('毒');
  if(!effects.includes('麻痺')&&!effects.includes('疲労')&&!effects.includes('石化'))keys.add('呪い');
  const numeric=[...keys].reduce((sum,key)=>sum+Math.max(0,toSafeNumber(row[key],0)),0);
  const sourced=['疲労','麻痺'].reduce((sum,key)=>sum+resolveV39NumericStatusPower(row,effects,key),0);
  // 魔法は効果欄の有無によらず numeric で一度だけ表示する。
  const control=Object.keys(V39_CONTROL_STATUS_FIELDS).reduce((sum,key)=>
    key==='沈黙'?sum:sum+resolveV39ControlStatusPower(row,effects,key),0);
  const burn=resolveSkillBurnPower(row,effects);
  const knockdown=effects.some(effect=>effect==='転倒'||effect==='打ち倒し')?Math.max(0,toSafeNumber(row.体幹??row.ノックバック,0)):0;
  const ability=abilityDamageTarget(row)&&!row.呪い&&!row.毒?Math.max(0,resolveSkillBasePower(row)):0;
  return numeric+sourced+control+burn+knockdown+ability;
}

export function resolveSkillBaseGuard(row) {
  const guard = toSafeNumber(row?.ガード, null);
  return guard === null ? 0 : guard;
}

export function formatV39SkillCombatValues({power,guard,state,healing}) {
  return [['威',power],['守',guard],['状',state],['回',healing]]
    .filter(([,value])=>toSafeNumber(value,0)!==0)
    .map(([label,value])=>label+toSafeNumber(value,0))
    .join(' ');
}

export function resolveSkillPowerScale(row, statusSource = null) {
  const baseJudge = resolveScaleStatValue(row?.判定, statusSource);
  // 巨腕の補正はこの判定のみに適用し、本人のSIZや追加威力は変更しない。
  const judgeValue = row?.名前 === "悪魔の諸相:豪魔の巨腕" && row?.判定 === "SIZ" && statusSource
    ? (baseJudge + 150) * 1.25 : baseJudge;
  const bonusValue = resolveScaleStatValue(row?.追加威力, statusSource);
  const bonusMultiplier = 1 + bonusValue / 500;
  const multiplier = (1 + judgeValue / 100) * bonusMultiplier;
  return {judgeValue, bonusValue, bonusMultiplier, multiplier};
}

export function computeSkillScaledTriplet(row, statusSource = null) {
  const powerBase = resolveSkillBasePower(row);
  const stateBase = resolveSkillBaseState(row);
  const guardBase = resolveSkillBaseGuard(row);
  const {judgeValue, bonusValue, bonusMultiplier, multiplier} = resolveSkillPowerScale(row, statusSource);
  const guardMultiplier = (1 + resolveScaleStatValue("防御", statusSource) / 100) * bonusMultiplier;
  return {
    multiplier,
    judgeValue,
    bonusValue,
    powerBase,
    stateBase,
    guardBase,
    power: Math.round(powerBase * multiplier),
    state: Math.round(stateBase * multiplier),
    guard: Math.round(guardBase * guardMultiplier)
  };
}
