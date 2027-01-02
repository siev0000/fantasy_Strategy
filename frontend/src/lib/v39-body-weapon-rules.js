import {attackMethods} from "./v39-attack-methods.js";
import { getGameDataRows, findGameDataRow } from "./game-data-registry.js";
import { V39_BODY_WEAPON_BALANCE } from "./v39-gameplay-balance.js";
import {resolveV39WeaponPhysicalPower} from "./v39-weapon-physical-power.js";

const bodyEquipment = getGameDataRows("装備").filter(row => ["肉体", "肉体防具"].includes(row.装備箇所));
const bodyWeaponsByName = new Map(bodyEquipment.filter(row => row.装備箇所 === "肉体").map(row => [row.装備名,row]));
const qualities = getGameDataRows("消費量").filter(row => row.種別 === "装備" && row.品質名)
  .sort((a, b) => Number(a.品質倍率) - Number(b.品質倍率));

export function deriveV39BodyWeaponLevels(classRows) {
  return Object.fromEntries(bodyEquipment.map(row => [row.装備名,
    Math.max(0, ...classRows.filter(Boolean).map(source => Number(source[row.装備名]) || 0))
      / V39_BODY_WEAPON_BALANCE.levelDivisor
  ]));
}

export function resolveV39BodyWeaponMultiplier(level) {
  const points = V39_BODY_WEAPON_BALANCE.powerPoints;
  if (level <= points[0].level) return points[0].multiplier;
  for (let i = 1; i < points.length; i += 1) {
    const left = points[i - 1], right = points[i];
    if (level <= right.level) return left.multiplier
      + (right.multiplier - left.multiplier) * (level - left.level) / (right.level - left.level);
  }
  return points.at(-1).multiplier;
}

function bodyWeaponLevel(unit,method) {
  return Number((unit?.bodyWeaponLevels || unit?.derivedCharacter?.bodyWeaponLevels)?.[method]) || 0;
}

function bodyMethod(value) {
  const methods=attackMethods(value);
  return methods.find(part=>bodyWeaponsByName.has(part)) || methods[0] || "";
}

function offensiveMethod(row) {
  if (String(row?.行動 ?? "").trim().toUpperCase() !== "A"
    || ["自身", "自分", "味方"].includes(String(row?.対象 ?? "").trim())) return "";
  return bodyMethod(row?.攻撃手段);
}

function attackBodyPart(row) {
  const method = offensiveMethod(row);
  return !["素手", "蹴り"].includes(method) && bodyWeaponsByName.has(method) ? method : "";
}

export function resolveV39BodyAttackBaseAp(row) {
  const equipment = bodyWeaponsByName.get(attackBodyPart(row));
  return Math.max(0, Math.floor(Number(equipment?.攻撃AP) || 0));
}

function bodyAttackCooldownPart(row) {
  return offensiveMethod(row) === "素手" ? "爪" : attackBodyPart(row);
}

export function resolveV39AttackCooldownDeadline(cooldowns,row) {
  if(row?.範囲検証)return 0;
  const part = bodyAttackCooldownPart(row);
  const name=String(row?.名前 ?? "").trim();
  return Math.max(Number(cooldowns?.[row?.wishSource?"限られた願い":name]) || 0,Number(cooldowns?.[row?.無刀元||name+"（無刀）"])||0,
    part ? Number(cooldowns?.[`肉体:${part}`]) || 0 : 0);
}

export function bodyAttackTurnCooldown(row, turn) {
  const part = bodyAttackCooldownPart(row);
  return part ? {[`肉体:${part}`]:turn+1} : {};
}

export function resolveV39BodyWeaponAccuracy(method) {
  return bodyWeaponsByName.get(bodyMethod(method))?.命中補正??0;
}

function bodyWeaponBase(row,multiplier) {
  return {
    ...resolveV39WeaponPhysicalPower({source:row,rarityMultiplier:multiplier}),
    ガード:(Number(row.ガード)||0)*multiplier,
    AP消費:Number(row.攻撃AP)||0, 攻撃回数:Number(row.攻撃回数)||1
  };
}

export function resolveV39BodyWeaponBase(unit,value) {
  const method=bodyMethod(value);
  const row = bodyWeaponsByName.get(method);
  const level = bodyWeaponLevel(unit,method);
  return row && level > 0 ? bodyWeaponBase(row,resolveV39BodyWeaponMultiplier(level)) : null;
}

export function resolveV39BodyWeaponAttackRows(unit) {
  return [...bodyWeaponsByName.values()].filter(row => (row.装備名 !== "翼" || unit.hasWingAttack) && bodyWeaponLevel(unit,row.装備名) > 0).map(row => {
    const level = bodyWeaponLevel(unit,row.装備名);
    const multiplier = resolveV39BodyWeaponMultiplier(level);
    const quality = qualities.filter(value => Number(value.品質倍率) <= multiplier).at(-1) || qualities[0];
    const skill = findGameDataRow("スキル一覧", "名前", row.装備名);
    return {
      名前:row.装備名, 行動:"A", 対象:"相手", 攻撃手段:row.装備名, 判定:"攻撃",
      ...bodyWeaponBase(row,multiplier),
      射程:row.射程 ?? null, 範囲:null, 炸裂:null, アニメ:skill?.アニメ || "",
      装備攻撃:true, 身体武器:true, 身体武器Lv:level, 品質倍率:multiplier,
      詳細:`身体武器Lv${level} / ${quality?.品質名 || ""} / 性能${multiplier.toFixed(3)}倍`
    };
  });
}
