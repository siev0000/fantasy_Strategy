import { normalizeV39EffectTransform } from "./v39-effect-transform.js";
import { normalizeV39EffectSequence, resolveV39EffectSequence, migrateV39EffectTransformsToSteps, normalizeV39DecorationTransform } from './v39-effect-sequence.js';
const STORAGE_KEY = "v39-effect-settings-v1";
const SCHEMA_NAME = "v39-effect-settings";
const SCHEMA_VERSION = 12;
const SCALE_MIN = 10;
const SCALE_MAX = 400;
const GRADIENT_SPEED_MIN = 0;
const GRADIENT_SPEED_MAX = 500;
const GRADIENT_DIRECTIONS = Object.freeze(["up", "down", "left", "right"]);
const GRADIENT_MOTION_MODES = Object.freeze(["fixed", "scroll", "wave"]);
const DEFAULT_GRADIENT_COLOR_A = "#FF3B1F";
const DEFAULT_GRADIENT_COLOR_B = "#FFD54A";
const DEFAULT_GRADIENT_DIRECTION = "up";
const DEFAULT_GRADIENT_MOTION_MODE = "fixed";
const DEFAULT_GRADIENT_SPEED = 80;

let effectCatalog = [];
let effectCatalogSet = new Set();
let effectCatalogAliases = new Map();
const editorProxies = new Map();
let state = loadState();

function text(value, fallback = "") {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
}

function clampNumber(value, min, max, fallback) {
  const parsed = Number(value);
  const safe = Number.isFinite(parsed) ? parsed : fallback;
  return Math.max(min, Math.min(max, safe));
}

function normalizeTint(value) {
  const body = text(value).replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(body) ? `#${body.toUpperCase()}` : "";
}

function normalizeGradientColor(value, fallback) {
  return normalizeTint(value) || fallback;
}

function normalizeGradientDirection(value) {
  const direction = text(value, DEFAULT_GRADIENT_DIRECTION).toLowerCase();
  return GRADIENT_DIRECTIONS.includes(direction) ? direction : DEFAULT_GRADIENT_DIRECTION;
}

function normalizeGradientMotionMode(value) {
  const mode = text(value, DEFAULT_GRADIENT_MOTION_MODE).toLowerCase();
  return GRADIENT_MOTION_MODES.includes(mode) ? mode : DEFAULT_GRADIENT_MOTION_MODE;
}

function loadState() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { effects:{} };
    const effects = parsed.effects && typeof parsed.effects === "object" && !Array.isArray(parsed.effects)
      ? parsed.effects
      : {};
    return { effects:{ ...effects } };
  } catch {
    return { effects:{} };
  }
}

function persistState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version:SCHEMA_VERSION, effects:state.effects }));
  } catch (error) {
    console.warn("[エフェクト設定] localStorage保存に失敗しました", error);
  }
}

function defaultSetting(effectName) {
  const name = text(effectName, "斬撃");
  return {
    grayscaleBase:false,brightnessPercent:100,
    effectName:name,
    baseEffect:name,
    decorationEffect:"",
    sequenceSteps:[],
    tint:"",
    ...normalizeV39EffectTransform(),
    orientToAttack:false,
    gradientEnabled:false,
    gradientColorA:DEFAULT_GRADIENT_COLOR_A,
    gradientColorB:DEFAULT_GRADIENT_COLOR_B,
    gradientDirection:DEFAULT_GRADIENT_DIRECTION,
    gradientMotionMode:DEFAULT_GRADIENT_MOTION_MODE,
    gradientStartPercent:0,
    gradientEndPercent:100,
    colorStrengthPercent:100,
    gradientSpeedPercentPerSecond:DEFAULT_GRADIENT_SPEED,
    scaleMultiplierPercent:100,
    customized:false
  };
}

function normalizeSetting(effectName, rawSetting = {}) {
  const defaults = defaultSetting(effectName);
  const rawBase = text(rawSetting?.baseEffect, defaults.baseEffect);
  const rawDecoration = text(rawSetting?.decorationEffect);
  const baseEffect = effectCatalogSet.size > 0 && !effectCatalogSet.has(rawBase) ? defaults.baseEffect : rawBase;
  const decorationEffect = rawDecoration && effectCatalogSet.size > 0 && !effectCatalogSet.has(rawDecoration) ? "" : rawDecoration;
  const oldHeight = clampNumber(rawSetting?.gradientHeightPercent, 0, 100, 50);
  const start = clampNumber(rawSetting?.gradientStartPercent, 0, 100, Math.max(0, oldHeight - 50));
  const end = clampNumber(rawSetting?.gradientEndPercent, 0, 100, Math.min(100, oldHeight + 50));
  return migrateV39EffectTransformsToSteps({
    grayscaleBase:rawSetting?.grayscaleBase === true,
    brightnessPercent:Math.round(clampNumber(rawSetting?.brightnessPercent,0,200,100)),
    effectName:defaults.effectName,
    baseEffect,
    decorationEffect,
    sequenceSteps:normalizeV39EffectSequence(rawSetting.sequenceSteps,effectCatalog),
    decorationTransform:normalizeV39DecorationTransform(rawSetting.decorationTransform),
    tint:normalizeTint(rawSetting?.tint),
    ...normalizeV39EffectTransform(rawSetting),
    orientToAttack:rawSetting?.orientToAttack === true,
    gradientEnabled:rawSetting?.gradientEnabled === true,
    gradientColorA:normalizeGradientColor(rawSetting?.gradientColorA, DEFAULT_GRADIENT_COLOR_A),
    gradientColorB:normalizeGradientColor(rawSetting?.gradientColorB, DEFAULT_GRADIENT_COLOR_B),
    gradientDirection:normalizeGradientDirection(rawSetting?.gradientDirection),
    gradientMotionMode:normalizeGradientMotionMode(rawSetting?.gradientMotionMode),
    gradientStartPercent:Math.min(start, end),
    gradientEndPercent:Math.max(start, end),
    colorStrengthPercent:clampNumber(rawSetting?.colorStrengthPercent, 0, 100, 100),
    gradientSpeedPercentPerSecond:Math.round(clampNumber(
      rawSetting?.gradientSpeedPercentPerSecond,
      GRADIENT_SPEED_MIN,
      GRADIENT_SPEED_MAX,
      DEFAULT_GRADIENT_SPEED
    )),
    scaleMultiplierPercent:Math.round(clampNumber(rawSetting?.scaleMultiplierPercent, SCALE_MIN, SCALE_MAX, 100)),
    customized:true
  },effectCatalog);
}

function isDefaultSetting(setting) {
  return setting.brightnessPercent===100 && !setting.grayscaleBase && setting.hitEffectMode === 'none' && !setting.hitEffectName && setting.baseEffect === setting.effectName
    && setting.decorationEffect === ""
    && setting.sequenceSteps.length === 0
    && !setting.decorationTransform
    && setting.tint === ""
    && setting.rotationDeg === 0 && setting.offsetX === 0 && setting.offsetY === 0
    && setting.orientToAttack !== true
    && setting.placementMode === 'target'
    && setting.powerScaleAxis === 'both'
    && setting.areaDisplay === 'center'
    && setting.areaTiming === 'simultaneous'
    && setting.areaDelayMs === normalizeV39EffectTransform().areaDelayMs
    && setting.gradientEnabled !== true
    && setting.gradientStartPercent === 0
    && setting.gradientEndPercent === 100
    && setting.colorStrengthPercent === 100
    && setting.scaleMultiplierPercent === 100;
}

function serializableSetting(setting) {
  return {
    grayscaleBase:setting.grayscaleBase === true,brightnessPercent:setting.brightnessPercent,
    baseEffect:setting.baseEffect,
    decorationTransform:normalizeV39DecorationTransform(setting.decorationTransform),
    sequenceSteps:normalizeV39EffectSequence(setting.sequenceSteps,effectCatalog),
    decorationEffect:setting.decorationEffect,
    tint:setting.tint,
    ...normalizeV39EffectTransform(setting),
    orientToAttack:setting.orientToAttack === true,
    gradientEnabled:setting.gradientEnabled === true,
    gradientColorA:setting.gradientColorA,
    gradientColorB:setting.gradientColorB,
    gradientDirection:setting.gradientDirection,
    gradientMotionMode:setting.gradientMotionMode,
    gradientStartPercent:setting.gradientStartPercent,
    gradientEndPercent:setting.gradientEndPercent,
    colorStrengthPercent:setting.colorStrengthPercent,
    gradientSpeedPercentPerSecond:setting.gradientSpeedPercentPerSecond,
    scaleMultiplierPercent:setting.scaleMultiplierPercent
  };
}

export function normalizeV39EffectEditorSetting(baseEffect, setting) {
  return serializableSetting(normalizeSetting(baseEffect, setting));
}

function emitChanged(detail = {}) {
  window.dispatchEvent(new CustomEvent("v39:effect-settings-changed", {
    detail:{ ...detail, customizedCount:Object.keys(state.effects).length }
  }));
}

export function setV39EffectSettingsCatalog(names = [], aliases = []) {
  effectCatalog = [...new Set((Array.isArray(names) ? names : []).map(name => text(name)).filter(Boolean))];
  effectCatalogSet = new Set(effectCatalog);
  effectCatalogAliases = new Map();
  const ambiguous = new Set();
  for (const [rawAlias,name] of aliases) {
    const alias = text(rawAlias).replace(/\.webp$/i,"");
    if (!alias || !effectCatalogSet.has(name) || ambiguous.has(alias)) continue;
    if (effectCatalogAliases.has(alias) && effectCatalogAliases.get(alias) !== name) {
      ambiguous.add(alias);
      effectCatalogAliases.delete(alias);
    } else effectCatalogAliases.set(alias,name);
  }
  const sanitized = {};
  for (const [effectName, rawSetting] of Object.entries(state.effects || {})) {
    if (!effectCatalogSet.has(effectName)) continue;
    const normalized = normalizeSetting(effectName, rawSetting);
    if (!isDefaultSetting(normalized)) sanitized[effectName] = serializableSetting(normalized);
  }
  state = { effects:sanitized };
  persistState();
  return getV39EffectSettingsCatalog();
}

export function hasV39EffectCatalog() {
  return effectCatalogSet.size>0;
}

export function getV39EffectSettingsCatalog() {
  return [...effectCatalog];
}

export function registerV39EffectEditorProxy(name, baseEffect) {
  if (!editorProxies.has(name)) editorProxies.set(name, normalizeSetting(name, { baseEffect }));
  return name;
}

export function isV39EffectSettingsTarget(name) {
  return effectCatalogSet.has(name) || editorProxies.has(name);
}

export function resolveV39EffectCatalogName(rawName) {
  const name = text(rawName).replace(/\.webp$/i,"");
  return isV39EffectSettingsTarget(name) ? name : effectCatalogAliases.get(name) || "";
}

export function getV39EffectSetting(effectName) {
  const name = text(effectName, "斬撃");
  if (editorProxies.has(name)) return editorProxies.get(name);
  if (!effectCatalogSet.has(name)) return defaultSetting(name);
  const raw = state.effects?.[name];
  if (!raw) return defaultSetting(name);
  return normalizeSetting(name, raw);
}

export function updateV39EffectSetting(effectName, patch = {}) {
  const name = text(effectName);
  if (editorProxies.has(name)) {
    const setting = normalizeSetting(name, { ...editorProxies.get(name), ...patch });
    editorProxies.set(name, setting);
    emitChanged({ effectName:name, setting, reason:"update" });
    return setting;
  }
  if (!name || !effectCatalogSet.has(name)) return null;
  const current = getV39EffectSetting(name);
  const normalized = normalizeSetting(name, { ...current, ...patch });
  const nextEffects = { ...state.effects };
  if (isDefaultSetting(normalized)) delete nextEffects[name];
  else nextEffects[name] = serializableSetting(normalized);
  state = { effects:nextEffects };
  persistState();
  emitChanged({ effectName:name, setting:getV39EffectSetting(name), reason:"update" });
  return getV39EffectSetting(name);
}

export function resetV39EffectSetting(effectName) {
  const name = text(effectName);
  if (!name || !effectCatalogSet.has(name)) return false;
  if (!state.effects?.[name]) return true;
  const nextEffects = { ...state.effects };
  delete nextEffects[name];
  state = { effects:nextEffects };
  persistState();
  emitChanged({ effectName:name, setting:getV39EffectSetting(name), reason:"reset" });
  return true;
}

export function getV39EffectSettingsSnapshot() {
  return {
    schema:SCHEMA_NAME,
    version:SCHEMA_VERSION,
    effects:JSON.parse(JSON.stringify(state.effects || {}))
  };
}

export function importV39EffectSettings(input) {
  const parsed = typeof input === "string" ? JSON.parse(input) : input;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("エフェクト設定JSONの形式が正しくありません。");
  }
  if (parsed.schema && parsed.schema !== SCHEMA_NAME) {
    throw new TypeError(`対応していない設定形式です: ${parsed.schema}`);
  }
  const version = Number(parsed.version ?? 1);
  if (!Number.isFinite(version) || version > SCHEMA_VERSION) {
    throw new TypeError(`対応していないエフェクト設定バージョンです: ${parsed.version}`);
  }
  const rawEffects = parsed.effects;
  if (!rawEffects || typeof rawEffects !== "object" || Array.isArray(rawEffects)) {
    throw new TypeError("effects がありません。");
  }

  const imported = {};
  let importedCount = 0;
  let skippedCount = 0;
  for (const [effectName, rawSetting] of Object.entries(rawEffects)) {
    if (!effectCatalogSet.has(effectName)) {
      skippedCount += 1;
      continue;
    }
    const normalized = normalizeSetting(effectName, rawSetting);
    if (isDefaultSetting(normalized)) continue;
    imported[effectName] = serializableSetting(normalized);
    importedCount += 1;
  }
  state = { effects:imported };
  persistState();
  emitChanged({ reason:"import", importedCount, skippedCount });
  return { importedCount, skippedCount, customizedCount:Object.keys(imported).length };
}

export function resolveV39EffectPlaybackSettings(rawEffectName) {
  const rawName = text(rawEffectName, "斬撃");
  if (!isV39EffectSettingsTarget(rawName)) {
    return {
      grayscaleBase:false,brightnessPercent:100,
    requestedEffect:rawName,
      sequenceName:rawName,
      tint:"",
      ...normalizeV39EffectTransform(),
      orientToAttack:false,
      gradientEnabled:false,
      gradientColorA:DEFAULT_GRADIENT_COLOR_A,
      gradientColorB:DEFAULT_GRADIENT_COLOR_B,
      gradientDirection:DEFAULT_GRADIENT_DIRECTION,
      gradientMotionMode:DEFAULT_GRADIENT_MOTION_MODE,
      gradientStartPercent:0,
      gradientEndPercent:100,
      colorStrengthPercent:100,
      gradientSpeedPercentPerSecond:DEFAULT_GRADIENT_SPEED,
      scaleMultiplierPercent:100
    };
  }
  const setting = getV39EffectSetting(rawName);
  return {
    grayscaleBase:setting.grayscaleBase === true,brightnessPercent:setting.brightnessPercent,
    requestedEffect:rawName,
    sequenceName:resolveV39EffectSequence(setting).map(step=>step.effectName).join(":"),
    sequenceSteps:resolveV39EffectSequence(setting),
    tint:setting.tint,
    ...normalizeV39EffectTransform(setting),
    orientToAttack:setting.orientToAttack,
    gradientEnabled:setting.gradientEnabled,
    gradientColorA:setting.gradientColorA,
    gradientColorB:setting.gradientColorB,
    gradientDirection:setting.gradientDirection,
    gradientMotionMode:setting.gradientMotionMode,
    gradientStartPercent:setting.gradientStartPercent,
    gradientEndPercent:setting.gradientEndPercent,
    colorStrengthPercent:setting.colorStrengthPercent,
    gradientSpeedPercentPerSecond:setting.gradientSpeedPercentPerSecond,
    scaleMultiplierPercent:setting.scaleMultiplierPercent
  };
}

export const V39_EFFECT_SETTINGS_STORAGE_KEY = STORAGE_KEY;
export const V39_EFFECT_SETTINGS_SCHEMA = SCHEMA_NAME;
export const V39_EFFECT_SETTINGS_VERSION = SCHEMA_VERSION;
export const V39_EFFECT_SCALE_MIN = SCALE_MIN;
export const V39_EFFECT_SCALE_MAX = SCALE_MAX;
export const V39_EFFECT_GRADIENT_SPEED_MIN = GRADIENT_SPEED_MIN;
export const V39_EFFECT_GRADIENT_SPEED_MAX = GRADIENT_SPEED_MAX;
export const V39_EFFECT_GRADIENT_DIRECTIONS = GRADIENT_DIRECTIONS;
export const V39_EFFECT_GRADIENT_MOTION_MODES = GRADIENT_MOTION_MODES;
