import { normalizeV39EffectTransform } from "./v39-effect-transform.js";
import { normalizeV39EffectSequence, normalizeV39DecorationTransform } from './v39-effect-sequence.js';
import categoryDefaults from "../../../config/v39-effect-categories.json";
import compositeDefaults from "../../../config/v39-effect-composite-defaults.json";
import { resolveV39CatalogEffect, normalizeV39CatalogSequence, migrateV39CatalogTransforms } from "./v39-effect-settings.js";
import { text, clamp, readEffectSettings, writeEffectSettings } from "./v39-effect-setting-values.js";

const STORAGE_KEY = "v39-effect-category-settings-v1";
const SCHEMA = "v39-effect-category-settings";
const VERSION = 13;
let customCategories = [];

function timingSetting(raw={}) {
  const shakeStartPercent=Math.round(clamp(raw.shakeStartPercent,0,100,0));
  return {
    playbackSpeedPercent:Math.round(clamp(raw.playbackSpeedPercent,25,400,100)),
    shakeStartPercent,
    shakeEndPercent:Math.round(clamp(raw.shakeEndPercent,shakeStartPercent,100,15)),
    damageMomentPercent:Math.round(clamp(raw.damageMomentPercent,0,100,75))
  };
}

const predefined = (Array.isArray(categoryDefaults) ? categoryDefaults : [])
    .map(item => ({
      id:text(item?.id),
      group:item?.group === "support" ? "support" : "attack",
      name:text(item?.name),
      aliases:Array.isArray(item?.aliases)?item.aliases.map(value=>text(value)).filter(Boolean):[],
      independent:item?.independent === true,
      defaultEffect:text(item?.defaultEffect)
    }))
    .filter(item => item.id && item.name && item.defaultEffect);

function defaults() {
  return [...predefined, ...customCategories];
}

function normalizeCustomCategories(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : []).map(item => ({
    id:text(item?.id), name:text(item?.name), group:item?.group === "support" ? "support" : "attack",
    defaultEffect:text(item?.defaultEffect ?? item?.baseEffect, "斬撃"), custom:true
  })).filter(item => {
    if (!item.id.startsWith("custom_") || !item.name || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function defaultSetting(category) {
  const saved = compositeDefaults.categories[category.id] || {};
  return {
    ...normalizeV39EffectTransform(saved),
    decorationTransform:normalizeV39DecorationTransform(saved.decorationTransform),
    sequenceSteps:normalizeV39CatalogSequence(saved.sequenceSteps),
    orientToAttack:saved.orientToAttack === true,
    baseEffect:text(saved.baseEffect, category.defaultEffect),
    scaleMultiplierPercent:Math.round(clamp(saved.scaleMultiplierPercent, 10, 400, 100)),
    ...timingSetting(saved)
  };
}

function normalizeSetting(raw, standard) {
  raw = { ...standard, ...raw };
  const rawBase = text(raw.baseEffect ?? raw.effectName, standard.baseEffect);
  return {
    ...normalizeV39EffectTransform(raw),
    decorationTransform:normalizeV39DecorationTransform(raw.decorationTransform),
    sequenceSteps:normalizeV39CatalogSequence(raw.sequenceSteps),
    orientToAttack:raw.orientToAttack === true,
    baseEffect:resolveV39CatalogEffect(rawBase, standard.baseEffect),
    scaleMultiplierPercent:Math.round(clamp(raw.scaleMultiplierPercent, 10, 400, 100)),
    ...timingSetting(raw)
  };
}

function sameSetting(a, b) {
  return a.hitEffectMode === b.hitEffectMode && a.hitEffectName === b.hitEffectName && JSON.stringify(a.decorationTransform) === JSON.stringify(b.decorationTransform) && JSON.stringify(a.sequenceSteps) === JSON.stringify(b.sequenceSteps) && a.rotationDeg === b.rotationDeg && a.offsetX === b.offsetX && a.offsetY === b.offsetY
    && a.orientToAttack === b.orientToAttack && a.baseEffect === b.baseEffect
    && a.scaleMultiplierPercent === b.scaleMultiplierPercent && a.playbackSpeedPercent===b.playbackSpeedPercent
    && a.shakeStartPercent===b.shakeStartPercent && a.shakeEndPercent===b.shakeEndPercent
    && a.damageMomentPercent===b.damageMomentPercent && a.placementMode === b.placementMode
    && a.powerScaleAxis === b.powerScaleAxis && a.areaDisplay === b.areaDisplay && a.areaTiming === b.areaTiming && a.areaDelayMs === b.areaDelayMs;
}

function splitLegacyClawFang(settings) {
  const next = { ...settings };
  if (next.claw_fang) {
    next.claw ??= { ...next.claw_fang };
    next.fang ??= { ...next.claw_fang };
    delete next.claw_fang;
  }
  return next;
}

function readState() {
  try {
    const parsed = readEffectSettings(STORAGE_KEY);
    customCategories = normalizeCustomCategories(parsed.customCategories);
    if (parsed.settings && typeof parsed.settings === "object" && !Array.isArray(parsed.settings)) {
      return splitLegacyClawFang(Object.fromEntries(Object.entries(parsed.settings).map(([id, raw]) => [id, {
        ...normalizeV39EffectTransform(raw),
        sequenceSteps:normalizeV39EffectSequence(raw?.sequenceSteps),
        decorationTransform:normalizeV39DecorationTransform(raw?.decorationTransform),
        orientToAttack:raw?.orientToAttack === true,
        baseEffect:raw?.baseEffect ?? raw?.effectName,
        scaleMultiplierPercent:raw?.scaleMultiplierPercent,
        ...timingSetting(raw)
      }])));
    }
    if (parsed.assignments && typeof parsed.assignments === "object" && !Array.isArray(parsed.assignments)) {
      return splitLegacyClawFang(Object.fromEntries(Object.entries(parsed.assignments).map(([id, baseEffect]) => [id, { baseEffect }])));
    }
    return {};
  } catch {
    return {};
  }
}

let overrides = readState();

function persist() {
  writeEffectSettings(STORAGE_KEY, { version:VERSION, settings:overrides, customCategories }, "エフェクトカテゴリ設定");
}

function categoryDefinition(categoryId) {
  const id = text(categoryId);
  return predefined.find(item => item.id === id) || customCategories.find(item => item.id === id) || null;
}

function resolveCategory(category, standard = defaultSetting(category)) {
  const setting = normalizeSetting(overrides[category.id], standard);
  return migrateV39CatalogTransforms({
    ...category, ...(category.aliases ? {aliases:[...category.aliases]} : {}),
    ...setting, effectName:setting.baseEffect,
    customized:!sameSetting(setting, standard),
    artworkCustomized:setting.baseEffect!==standard.baseEffect
      ||setting.sequenceSteps.some(step=>step.effectName!==setting.baseEffect)
  });
}

export function getV39EffectCategories() {
  return defaults().map(category => resolveCategory(category));
}

export function getV39EffectCategory(categoryId) {
  const category = categoryDefinition(categoryId);
  return category ? resolveCategory(category) : null;
}

export function addV39EffectCategory(baseEffect = "斬撃") {
  // LANのHTTP表示でも使える乱数APIでIDを作り、既存IDとの重複を避ける。
  let id;
  do {
    const values = crypto.getRandomValues(new Uint32Array(4));
    id = `custom_${[...values].map(value => value.toString(16).padStart(8, "0")).join("")}`;
  } while (defaults().some(category => category.id === id));
  let index = 1;
  while (defaults().some(category => category.name === `基本${index}`)) index += 1;
  customCategories.push({ id, name:`基本${index}`, group:"attack", defaultEffect:baseEffect, custom:true });
  persist();
  const category = getV39EffectCategory(id);
  window.dispatchEvent(new CustomEvent("v39:effect-category-settings-changed", { detail:{ category, reason:"add" } }));
  return category;
}

export function renameV39EffectCategory(id, name) {
  const category = customCategories.find(item => item.id === id);
  if (!category || !text(name)) return false;
  category.name = text(name);
  persist();
  window.dispatchEvent(new CustomEvent("v39:effect-category-settings-changed", { detail:{ category:getV39EffectCategory(id), reason:"rename" } }));
  return true;
}

export function updateV39EffectCategory(categoryId, patch = {}) {
  const category = categoryDefinition(categoryId);
  if (!category) return null;
  const rawPatch = typeof patch === "string" ? { baseEffect:patch } : (patch || {});
  const standard = defaultSetting(category);
  const current = resolveCategory(category, standard);
  const setting = normalizeSetting({ ...current, ...rawPatch }, standard);
  const next = { ...overrides };
  if (sameSetting(setting, standard)) delete next[category.id];
  else next[category.id] = setting;
  overrides = next;
  persist();
  const updated = resolveCategory(category, standard);
  window.dispatchEvent(new CustomEvent("v39:effect-category-settings-changed", { detail:{ category:updated, reason:"update" } }));
  return updated;
}

export function resetV39EffectCategory(categoryId) {
  const category = categoryDefinition(categoryId);
  if (!category) return false;
  const next = { ...overrides };
  delete next[category.id];
  overrides = next;
  persist();
  window.dispatchEvent(new CustomEvent("v39:effect-category-settings-changed", { detail:{ category:getV39EffectCategory(category.id), reason:"reset" } }));
  return true;
}

export function resetV39EffectCategories() {
  overrides = {};
  persist();
  window.dispatchEvent(new CustomEvent("v39:effect-category-settings-changed", { detail:{ reason:"reset-all" } }));
  return getV39EffectCategories();
}

export function getV39EffectCategorySettingsSnapshot() {
  const categories = {};
  for (const category of getV39EffectCategories()) {
    categories[category.id] = {
      group:category.group,
      name:category.name,
      ...(category.custom ? { custom:true, defaultEffect:category.defaultEffect } : {}),
      ...normalizeV39EffectTransform(category),
      orientToAttack:category.orientToAttack,
      baseEffect:category.baseEffect,
      decorationTransform:normalizeV39DecorationTransform(category.decorationTransform),
      sequenceSteps:normalizeV39CatalogSequence(category.sequenceSteps),
      scaleMultiplierPercent:category.scaleMultiplierPercent,
      ...timingSetting(category)
    };
  }
  return { schema:SCHEMA, version:VERSION, categories };
}

export function importV39EffectCategorySettings(input) {
  const parsed = typeof input === "string" ? JSON.parse(input) : input;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new TypeError("カテゴリ設定JSONの形式が正しくありません。");
  if (parsed.schema && parsed.schema !== SCHEMA) throw new TypeError(`対応していない設定形式です: ${parsed.schema}`);
  let source = parsed.categories;
  if (!source || typeof source !== "object" || Array.isArray(source)) throw new TypeError("categories がありません。");
  source = splitLegacyClawFang(source);
  customCategories = normalizeCustomCategories(Object.entries(source).filter(([, raw]) => raw?.custom === true).map(([id, raw]) => ({ ...raw, id })));
  const next = {};
  let importedCount = 0;
  let skippedCount = 0;
  for (const category of defaults()) {
    const raw = source[category.id];
    if (!raw) continue;
    const standard = defaultSetting(category);
    const setting = normalizeSetting(raw, standard);
    if (!sameSetting(setting, standard)) next[category.id] = setting;
    importedCount += 1;
  }
  for (const id of Object.keys(source)) if (!categoryDefinition(id)) skippedCount += 1;
  overrides = next;
  persist();
  window.dispatchEvent(new CustomEvent("v39:effect-category-settings-changed", { detail:{ reason:"import", importedCount, skippedCount } }));
  return { importedCount, skippedCount };
}

export function resolveV39EffectCategoryEffect(categoryId) {
  return getV39EffectCategory(categoryId)?.baseEffect || "";
}

export const V39_EFFECT_CATEGORY_SETTINGS_STORAGE_KEY = STORAGE_KEY;
export const V39_EFFECT_CATEGORY_SETTINGS_SCHEMA = SCHEMA;
export const V39_EFFECT_CATEGORY_SETTINGS_VERSION = VERSION;
