import { resolveV39CatalogEffect } from "./v39-effect-settings.js";
import { text, clamp, color, normalizeGradientDirection, normalizeGradientMotionMode,
  readEffectSettings, writeEffectSettings } from "./v39-effect-setting-values.js";
import compositeDefaults from "../../../config/v39-effect-composite-defaults.json";

const STORAGE_KEY = "v39-effect-attribute-settings-v1";
const SCHEMA = "v39-effect-attribute-settings";
const VERSION = 1;
const DEFAULT_GRADIENT_A = "#FFFFFF";
const DEFAULT_GRADIENT_B = "#FFFFFF";
const DEFAULT_COLOR_STRENGTH_PERCENT = 90;
const ATTRIBUTE_DEFAULT_COLORS = Object.freeze({
  "力場":["#7FD7FF", "#FFFFFF"],
  "防御":["#7FA8FF", "#DDE8FF"],
  "炎":["#FF3B1F", "#FFD54A"],
  "氷":["#7FDBFF", "#FFFFFF"],
  "雷":["#2F80FF", "#FFFFFF"],
  "酸":["#A6FF00", "#3FAE2A"],
  "音":["#D98CFF", "#FFFFFF"],
  "闇":["#151020", "#8E44AD"],
  "光":["#FFFFFF", "#FFD76A"],
  "治癒":["#55D98B", "#FFFFFF"],
  "風":["#B7F7D0", "#FFFFFF"],
  "水":["#258DFF", "#8FE7FF"],
  "地":["#8B5A2B", "#D0A35C"],
  "魔術":["#8E5CFF", "#E3D5FF"],
  "信仰":["#FFF3B0", "#FFFFFF"],
  "自然":["#4CAF50", "#CDEB8B"],
  "対魔":["#5B6470", "#D7DCE2"],
  "時間":["#6E5CCB", "#F4D6FF"],
  "空間":["#243B6B", "#9CCBFF"],
  "幻覚":["#FF7EDB", "#7EEBFF"],
  "呪い":["#4B1538", "#B33A7A"],
  "精神":["#7A5CFA", "#E4D7FF"],
  "物質":["#8C8C8C", "#E0E0E0"],
  "強化":["#FF9E3D", "#FFF1A8"]
});

let attributeNames = Object.keys(compositeDefaults.attributes);
let attributesLoaded = false;
let overrides = readState();

function defaultSetting(attributeName = "") {
  const [gradientColorA, gradientColorB] = ATTRIBUTE_DEFAULT_COLORS[attributeName]
    || [DEFAULT_GRADIENT_A, DEFAULT_GRADIENT_B];
  return {
    grayscaleBase:true,brightnessPercent:100,
    decorationEffect:"",
    tint:"",
    gradientEnabled:false,
    gradientColorA,
    gradientColorB,
    gradientDirection:"up",
    gradientMotionMode:"fixed",
    gradientStartPercent:0,
    gradientEndPercent:100,
    colorStrengthPercent:DEFAULT_COLOR_STRENGTH_PERCENT,
    gradientSpeedPercentPerSecond:80,
    ...compositeDefaults.attributes[attributeName]
  };
}

function normalizeSetting(raw, base) {
  raw = { ...base, ...raw };
  const rawDecoration = text(raw.decorationEffect);
  const start = clamp(raw.gradientStartPercent, 0, 100, base.gradientStartPercent);
  const end = clamp(raw.gradientEndPercent, 0, 100, base.gradientEndPercent);
  return {
    grayscaleBase:raw.grayscaleBase !== false,
    brightnessPercent:Math.round(clamp(raw.brightnessPercent,0,200,100)),
    decorationEffect:resolveV39CatalogEffect(rawDecoration),
    tint:color(raw.tint, ""),
    gradientEnabled:raw.gradientEnabled === true,
    gradientColorA:color(raw.gradientColorA, base.gradientColorA),
    gradientColorB:color(raw.gradientColorB, base.gradientColorB),
    gradientDirection:normalizeGradientDirection(raw.gradientDirection),
    gradientMotionMode:normalizeGradientMotionMode(raw.gradientMotionMode),
    gradientStartPercent:Math.min(start, end),
    gradientEndPercent:Math.max(start, end),
    colorStrengthPercent:Math.round(clamp(raw.colorStrengthPercent, 0, 100, base.colorStrengthPercent)),
    gradientSpeedPercentPerSecond:Math.round(clamp(raw.gradientSpeedPercentPerSecond, 0, 500, 80))
  };
}

function sameSetting(a, b) {
  return Object.keys(a).every(key => a[key] === b[key]);
}

function readState() {
  const { settings } = readEffectSettings(STORAGE_KEY);
  return settings && typeof settings === "object" && !Array.isArray(settings) ? settings : {};
}

function persist() {
  writeEffectSettings(STORAGE_KEY, { version:VERSION, settings:overrides }, "エフェクト属性設定");
}

function dataUrl() {
  const base = String(import.meta.env.BASE_URL || "/");
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  return `${normalizedBase}data/source/export/json/${encodeURIComponent("スキル一覧")}.json`;
}

function addConditionAttributes(target, rawCondition) {
  const raw = String(rawCondition ?? "");
  for (const match of raw.matchAll(/属性:([^\s]+)/g)) {
    const normalized = String(match[1] || "").replace(/\\\|/g, "|");
    for (const name of normalized.split("|").map(value => value.trim()).filter(Boolean)) target.add(name);
  }
}

function deriveAttributeNames(rows) {
  // スキル原本の変更で、標準属性や利用者の保存設定を削除しない。
  const names = new Set([...Object.keys(compositeDefaults.attributes), ...Object.keys(overrides)]);
  for (const row of Array.isArray(rows) ? rows : []) {
    const family = text(row?.系統);
    if (family) names.add(family);
    addConditionAttributes(names, row?.取得条件);
    addConditionAttributes(names, row?.条件);
  }
  return [...names];
}

export async function loadV39EffectAttributes() {
  if (attributesLoaded) return getV39EffectAttributes();
  const response = await fetch(dataUrl(), { cache:"no-store" });
  if (!response.ok) throw new Error(`属性一覧を読み込めません: ${response.status} ${response.statusText}`);
  const rows = await response.json();
  attributeNames = deriveAttributeNames(rows);
  attributesLoaded = true;
  return getV39EffectAttributes();
}

function resolveAttribute(name, standard = defaultSetting(name)) {
  const setting = normalizeSetting(overrides[name], standard);
  return { name, ...setting, customized:!sameSetting(setting, standard) };
}

export function getV39EffectAttributes() {
  return attributeNames.map(name => resolveAttribute(name));
}

export function getV39EffectAttribute(attributeName) {
  const name = text(attributeName);
  return attributeNames.includes(name) ? resolveAttribute(name) : null;
}

export function updateV39EffectAttribute(attributeName, patch = {}) {
  const name = text(attributeName);
  if (!attributeNames.includes(name)) return null;
  const standard = defaultSetting(name);
  const current = resolveAttribute(name, standard);
  const setting = normalizeSetting({ ...current, ...(patch || {}) }, standard);
  const next = { ...overrides };
  if (sameSetting(setting, standard)) delete next[name];
  else next[name] = setting;
  overrides = next;
  persist();
  const updated = resolveAttribute(name, standard);
  window.dispatchEvent(new CustomEvent("v39:effect-attribute-settings-changed", { detail:{ attribute:updated, reason:"update" } }));
  return updated;
}

export function resetV39EffectAttribute(attributeName) {
  const name = text(attributeName);
  if (!attributeNames.includes(name)) return false;
  const next = { ...overrides };
  delete next[name];
  overrides = next;
  persist();
  window.dispatchEvent(new CustomEvent("v39:effect-attribute-settings-changed", { detail:{ attribute:getV39EffectAttribute(name), reason:"reset" } }));
  return true;
}

export function getV39EffectAttributeSettingsSnapshot() {
  const attributes = {};
  for (const attribute of getV39EffectAttributes()) {
    attributes[attribute.name] = {
      grayscaleBase:attribute.grayscaleBase !== false,brightnessPercent:attribute.brightnessPercent,
      decorationEffect:attribute.decorationEffect,
      tint:attribute.tint,
      gradientEnabled:attribute.gradientEnabled,
      gradientColorA:attribute.gradientColorA,
      gradientColorB:attribute.gradientColorB,
      gradientDirection:attribute.gradientDirection,
      gradientMotionMode:attribute.gradientMotionMode,
      gradientStartPercent:attribute.gradientStartPercent,
      gradientEndPercent:attribute.gradientEndPercent,
      colorStrengthPercent:attribute.colorStrengthPercent,
      gradientSpeedPercentPerSecond:attribute.gradientSpeedPercentPerSecond
    };
  }
  return { schema:SCHEMA, version:VERSION, attributes };
}

export function importV39EffectAttributeSettings(input) {
  const parsed = typeof input === "string" ? JSON.parse(input) : input;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new TypeError("属性設定JSONの形式が正しくありません。");
  if (parsed.schema && parsed.schema !== SCHEMA) throw new TypeError(`対応していない設定形式です: ${parsed.schema}`);
  const source = parsed.attributes;
  if (!source || typeof source !== "object" || Array.isArray(source)) throw new TypeError("attributes がありません。");
  const valid = new Set(attributeNames);
  const next = {};
  let importedCount = 0;
  let skippedCount = 0;
  for (const [name, raw] of Object.entries(source)) {
    if (!valid.has(name)) {
      skippedCount += 1;
      continue;
    }
    const standard = defaultSetting(name);
    const setting = normalizeSetting(raw, standard);
    if (!sameSetting(setting, standard)) next[name] = setting;
    importedCount += 1;
  }
  overrides = next;
  persist();
  window.dispatchEvent(new CustomEvent("v39:effect-attribute-settings-changed", { detail:{ reason:"import", importedCount, skippedCount } }));
  return { importedCount, skippedCount };
}

export const V39_EFFECT_ATTRIBUTE_SETTINGS_STORAGE_KEY = STORAGE_KEY;
export const V39_EFFECT_ATTRIBUTE_SETTINGS_SCHEMA = SCHEMA;
export const V39_EFFECT_ATTRIBUTE_SETTINGS_VERSION = VERSION;
