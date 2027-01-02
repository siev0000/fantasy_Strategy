import { raceData, descriptionData } from "../lib/game-data-registry.js";
import { SCOUT_ALIASES } from "../composables/unitCoreUtils.js";

const raceClassEntries = raceData
  .flatMap(row => [row.key,row.name,...(Array.isArray(row.旧名称)?row.旧名称:[])]
    .map(name=>[String(name??'').trim(),String(row?.className??'').trim()]))
  .filter(([race, className]) => race && className);
const racesWithoutClassName = raceData
  .filter(row => row.使用可===true && String(row?.key ?? "").trim() && !String(row?.className ?? "").trim())
  .map(row => String(row.key).trim());
if (racesWithoutClassName.length) {
  throw new Error(`[ゲームデータ] 種族.json: classNameがありません (${racesWithoutClassName.join("、")})`);
}
export const RACE_CLASS_NAME_MAP = Object.freeze(Object.fromEntries(raceClassEntries));

export const STATUS_FIELDS = Object.freeze(["HP", "攻撃", "防御", "魔力", "精神", "速度", "命中", "SIZ", "APP"]);
export const STATUS_GROWTH_FIELDS = Object.freeze(["HP", "攻撃", "防御", "魔力", "精神", "速度", "命中", "APP"]);
export const COMBAT_STATUS_FIELDS = Object.freeze(["HP", "MP", "ST", "攻撃", "防御", "魔力", "精神", "速度", "命中", "SIZ", "APP", "Cr率", "Cr威力", "耐性貫通", "再生"]);
// 魔法+N は沈黙・強化解除などの効果威力。攻撃手段や判定とは独立して扱う。
export const DAMAGE_TYPE_FIELDS = Object.freeze(["物理", "射撃", "切断", "貫通", "打撃", "炎", "氷", "雷", "毒", "光", "闇", "音"]);
export const SKILL_STATE_KEYS = Object.freeze(["魔法", "精神", "盲目", "怯み", "出血", "拘束", "幻覚"]);

// Keep legacy mechanics until their replacement is specified; do not equate production or crafting skills by guesswork.
const skillNames=[...new Set([...descriptionData.map(row=>String(row.技能名||'').trim()).filter(Boolean),'技術','工業'])];
export const SKILL_FIELD_DEFS = Object.freeze(skillNames.map(key=>Object.freeze({key,label:key,
  ...(key==='魔術'?{aliases:Object.freeze(['魔法技術'])}:key==='索敵'?{aliases:SCOUT_ALIASES}:{})})));

export const SKILL_LEVEL_FIELDS = Object.freeze(SKILL_FIELD_DEFS.map(field => field.key));

export const RESISTANCE_FIELDS = Object.freeze([
  "物理軽減",
  "魔法軽減",
  "遠隔軽減",
  "切断耐性",
  "貫通耐性",
  "打撃耐性",
  "炎耐性",
  "氷耐性",
  "雷耐性",
  "毒耐性",
  "光耐性",
  "闇耐性",
  "音耐性",
  "精神耐性", "支配耐性", "石化耐性", "混乱耐性", "時空耐性", "体幹耐性",
  "盲目耐性",
  "怯み耐性",
  "出血耐性",
  "拘束耐性",
  "幻覚耐性",
  "Cr率耐性",
  "Cr威力耐性"
]);

export const EQUIPMENT_SLOT_KEYS = Object.freeze(["武器1", "武器2", "頭", "体", "足", "装飾1", "装飾2"]);

export const TIMED_EFFECT_FIELDS = Object.freeze([
  ...COMBAT_STATUS_FIELDS,
  "移動",
  ...SKILL_LEVEL_FIELDS,
  ...RESISTANCE_FIELDS
]);
