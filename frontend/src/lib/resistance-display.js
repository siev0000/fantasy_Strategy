import { getIconSrcByName, hasIconName } from "./icon-library.js";
import sheet from "../../../assets/images/アイコン/シート/耐性アイコン.json";
import sheetUrl from "../../../assets/images/アイコン/シート/耐性アイコン.svg?no-inline";

export const RESISTANCE_ICON_NAME_MAP = Object.freeze({
  "物理軽減":"防御",
  "魔法軽減":"魔法",
  "遠隔軽減":"弓",
  "切断耐性":"切断耐性",
  "貫通耐性":"貫通耐性",
  "打撃耐性":"打撃耐性",
  "炎耐性":"炎",
  "氷耐性":"氷",
  "雷耐性":"雷",
  "毒耐性":"毒",
  "光耐性":"光",
  "闇耐性":"闇",
  "音耐性":"音波",
  "精神耐性":"精神",
  "盲目耐性":"盲目耐性",
  "怯み耐性":"怯み耐性",
  "出血耐性":"出血耐性",
  "拘束耐性":"拘束耐性",
  "幻覚耐性":"幻覚耐性",
  "Cr率耐性":"Cr率耐性",
  "Cr威力耐性":"Cr威力耐性"
});

function text(value) {
  return String(value ?? "").trim();
}

export function resolveResistanceIconName(resistanceKey) {
  return text(RESISTANCE_ICON_NAME_MAP[text(resistanceKey)]);
}

export function getResistanceIconSrc(resistanceKey) {
  const iconName = resolveResistanceIconName(resistanceKey);
  const number = sheet.numbers[iconName];
  if (Number.isInteger(number)) return `${sheetUrl}#icon-${number}`;
  if (!iconName || !hasIconName(iconName)) return "";
  return getIconSrcByName(iconName, iconName);
}

export function resistanceValueTone(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) return "neutral";
  return number > 0 ? "positive" : "negative";
}

export function formatResistanceValue(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "-";
  const rounded = Math.round(number);
  return rounded > 0 ? `+${rounded}` : String(rounded);
}
