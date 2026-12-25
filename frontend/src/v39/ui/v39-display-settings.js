import {
  MAP_CAMERA_ZOOM_RULES,
  normalizeUserMaxZoomFactor,
  resolveAutoMaxZoomFactor,
  resolveEffectiveMaxZoomFactor
} from "../../lib/map-camera-zoom-rules.js";
import { runV39FieldUpdate } from "./v39-field-update-loading.js";
import {V39_MAP_QUALITY_OPTIONS,normalizeV39MapQuality} from '../../lib/v39-map-quality.js';
import {normalizeV39AtmosphereOpacity,V39_ATMOSPHERE_OPACITY_KINDS,v39AtmosphereOpacityPercent} from '../../lib/v39-atmosphere-opacity.js';
import {normalizeV39PlayerColors,resolveV39PlayerColor,v39PlayerColorHex} from '../../lib/v39-player-colors.js';
import {V39_EFFECT_POWER_DEFAULTS,V39_EFFECT_POWER_FIELDS,normalizeV39EffectPowerScale,resolveV39PowerEffectScale} from '../../lib/v39-effect-power-scale.js';

import {displayStorageKey as STORAGE_KEY,readV39DisplayPreferences} from "./v39-viewport-scale.js";
const DEFAULTS = Object.freeze({
  fontScalePercent: 100,
  mapQuality:'standard',
  heightOutlineOnly: true,
  heightShading: true,
  showZoomControls: true,
  showCoordinateRuler: true,
  showTerritoryOwnership: true,
  reduceMotion: false,
  screenIntensity: 1,
  focusUnactedUnits: true,
  precomputeEnemyAi: true,
  testMode: false,
  playerColors: {},
  atmosphereOpacityByKind:{},
  effectPowerScale:V39_EFFECT_POWER_DEFAULTS,
  maxZoomFactor: MAP_CAMERA_ZOOM_RULES.defaultUserMaxFactor
});

let settings = loadSettings();

function clamp(value, min, max, fallback) {
  const n = Number(value);
  return Math.max(min, Math.min(max, Number.isFinite(n) ? n : fallback));
}

function loadSettings() {
  try {
    const saved = readV39DisplayPreferences();
    return {
      ...DEFAULTS,
      ...saved,
      mapQuality:normalizeV39MapQuality(saved.mapQuality),
      precomputeEnemyAi:saved.precomputeEnemyAi !== false,
      maxZoomFactor: normalizeUserMaxZoomFactor(saved.maxZoomFactor),
      playerColors:normalizeV39PlayerColors(saved.playerColors),
      atmosphereOpacityByKind:normalizeV39AtmosphereOpacity(saved.atmosphereOpacityByKind),
      effectPowerScale:normalizeV39EffectPowerScale(saved.effectPowerScale)
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function ensureMapQualityControl(){
  const grid=document.querySelector('#v39-display-settings-panel .display-settings-grid');
  if(!grid||document.getElementById('v39-map-quality'))return;
  const label=document.createElement('label');label.className='display-setting';
  label.innerHTML=`<span class="display-setting-title">マップ画質</span><select id="v39-map-quality">${V39_MAP_QUALITY_OPTIONS.map(row=>`<option value="${row.id}">${row.label}</option>`).join('')}</select><small>軽量：半解像度で地形を画像化／標準：等倍で画像化／高画質：地形・境界線を直接描画。拡大時は高画質が鮮明ですが、描画負荷が増えます。初期値は標準。この端末に保存し、すぐに反映します。大きなマップで画像化の上限を超える場合は直接描画に切り替えます。ユニットなどの元画像の解像度は変わりません。</small>`;
  grid.prepend(label);
}

function ensurePowerScaleControls(){
  const grid=document.querySelector('#v39-display-settings-panel .display-settings-grid');
  if(!grid||document.getElementById('v39-effect-power-settings'))return;
  const section=document.createElement('section');section.className='display-setting';section.id='v39-effect-power-settings';
  section.innerHTML=`<strong>威力によるエフェクト拡大</strong>${V39_EFFECT_POWER_FIELDS.map(field=>`<label class="display-setting-title"><span>${field.label}</span><input type="number" id="v39-effect-power-${field.key}" min="${field.min}" max="${field.max}" step="${field.step}" value="${settings.effectPowerScale[field.key]}" aria-label="エフェクト ${field.label}"></label>`).join('')}<small>基準威力までは等倍。基準を超えた分は指定威力ごとに＋1倍。攻撃範囲やダメージは変わりません。この端末に保存します。</small><output id="v39-effect-power-example"></output>`;
  grid.insertBefore(section,grid.querySelector('#v39-display-settings-reset'));
}

function currentMapSize() {
  const runtime = window.__v39FieldRuntime;
  const w = Number(runtime?.settings?.w ?? runtime?.mapData?.w ?? runtime?.mapWidth) || 36;
  const h = Number(runtime?.settings?.h ?? runtime?.mapData?.h ?? runtime?.mapHeight) || 36;
  return { w, h };
}

function ensureMaxZoomControl() {
  if (document.getElementById("v39-max-zoom-factor")) return;
  const grid = document.querySelector("#v39-display-settings-panel .display-settings-grid");
  if (!(grid instanceof HTMLElement)) return;

  const label = document.createElement("label");
  label.className = "display-setting";
  label.innerHTML = `
    <span class="display-setting-title">
      最大拡大倍率
      <output id="v39-max-zoom-value"></output>
    </span>
    <input type="range" id="v39-max-zoom-factor"
      min="${MAP_CAMERA_ZOOM_RULES.minUserMaxFactor}"
      max="${MAP_CAMERA_ZOOM_RULES.maxUserMaxFactor}"
      step="1"
      value="${settings.maxZoomFactor}">
    <small id="v39-max-zoom-note">大きいマップでは、タイルが小さくなりすぎないよう自動で最大倍率を引き上げます。</small>`;

  const zoomControlSetting = grid.querySelector("#v39-show-zoom-controls")?.closest(".display-setting");
  if (zoomControlSetting?.nextSibling) grid.insertBefore(label, zoomControlSetting.nextSibling);
  else grid.appendChild(label);
}

function ensureTestModeControl() {
  if (document.getElementById("v39-test-mode")) return;
  const grid = document.querySelector("#v39-display-settings-panel .display-settings-grid");
  if (!(grid instanceof HTMLElement)) return;

  const label = document.createElement("label");
  label.className = "display-setting";
  label.innerHTML = `
    <span class="display-setting-title">テストモード</span>
    <input type="checkbox" id="v39-test-mode">
    <small>ON時はFog制限を解除し、管理タブからテスト操作を使用できます。</small>`;
  grid.appendChild(label);
}

function ensureCoordinateControl() {
  const grid = document.querySelector("#v39-display-settings-panel .display-settings-grid");
  if (!grid || document.getElementById("v39-show-coordinate-ruler")) return;
  const label = document.createElement("label");
  label.className = "display-setting";
  label.innerHTML = '<span class="display-setting-title">マップの座標目盛り</span><input type="checkbox" id="v39-show-coordinate-ruler"><small>下端に横座標、右端に縦座標を表示。選択マスの番号は黄色になります。</small>';
  grid.appendChild(label);
}

function ensureTerritoryControl(){
  const grid=document.querySelector('#v39-display-settings-panel .display-settings-grid');
  if(!grid||document.getElementById('v39-show-territory-ownership'))return;
  const label=document.createElement('label');label.className='display-setting';
  label.innerHTML='<span class="display-setting-title">領土の色分け</span><input type="checkbox" id="v39-show-territory-ownership"><small>勢力・村の所有マスを所有者の色で薄く表示します。未探索の領土は表示しません。</small>';
  grid.append(label);
}

function renderPlayerColors() {
  const host=document.getElementById('v39-player-colors');if(!host)return;
  const state=window.getV39GameState?.({includeWorlds:false})||{},players=state.players||[];
  const key=JSON.stringify(players.map(p=>[p.id,p.label,p.id===state.activePlayerId,settings.playerColors[p.id]]));
  if(host.dataset.key===key)return;
  host.dataset.key=key;host.replaceChildren();
  for(const player of players) {
    const label=document.createElement('label');label.className='display-setting-title';
    const name=document.createElement('span');name.textContent=`${player.label||player.id}${player.id===state.activePlayerId?'（操作中）':''}`;
    const input=document.createElement('input');input.type='color';input.dataset.playerColor=player.id;
    input.value=v39PlayerColorHex(resolveV39PlayerColor(state,player.id,settings.playerColors));
    input.setAttribute('aria-label',`${player.label||player.id}の色`);
    label.append(name,input);host.append(label);
  }
  if(!players.length)host.textContent='ゲーム開始後にプレイヤーの色を変更できます。';
}

function updateMaxZoomText() {
  const out = document.getElementById("v39-max-zoom-value");
  const note = document.getElementById("v39-max-zoom-note");
  const { w, h } = currentMapSize();
  const autoFactor = resolveAutoMaxZoomFactor(w, h);
  const effectiveFactor = resolveEffectiveMaxZoomFactor({
    w,
    h,
    userMaxZoomFactor: settings.maxZoomFactor
  });
  if (out) out.textContent = `${settings.maxZoomFactor}× / 実効 ${effectiveFactor}×`;
  if (note) {
    note.textContent = `設定値 ${settings.maxZoomFactor}×。${w}×${h}マップの自動下限は ${autoFactor}×、実際の最大倍率は ${effectiveFactor}×です。`;
  }
}

function effectiveTestMode() {
  return settings.testMode === true;
}

function applySettings({ emit = true, changedKeys } = {}) {
  const quality=document.getElementById('v39-map-quality');if(quality)quality.value=settings.mapQuality;
  const testModeEnabled = effectiveTestMode();
  document.documentElement.dataset.v39FontScale = String(settings.fontScalePercent / 100);
  document.documentElement.classList.toggle("v39-reduce-motion", !!settings.reduceMotion);
  document.documentElement.classList.toggle("v39-test-mode", testModeEnabled);

  const font = document.getElementById("v39-font-size");
  const fontOut = document.getElementById("v39-font-size-value");
  const outline = document.getElementById("v39-height-outline-only");
  const shading = document.getElementById("v39-height-shading");
  const showZoom = document.getElementById("v39-show-zoom-controls");
  const reduceMotion = document.getElementById("v39-reduce-motion");
  const testMode = document.getElementById("v39-test-mode");
  const maxZoom = document.getElementById("v39-max-zoom-factor");

  if (font) font.value = String(settings.fontScalePercent);
  if (fontOut) fontOut.textContent = `${Math.round(settings.fontScalePercent)}%`;
  if (outline) outline.checked = settings.heightOutlineOnly !== false;
  if (shading) shading.checked = settings.heightShading !== false;
  if (showZoom) showZoom.checked = settings.showZoomControls !== false;
  const ruler = document.getElementById("v39-show-coordinate-ruler");
  if (ruler) ruler.checked = settings.showCoordinateRuler !== false;
  const territory=document.getElementById('v39-show-territory-ownership');
  if(territory)territory.checked=settings.showTerritoryOwnership!==false;
  const intensity=[0,.5,1].includes(settings.screenIntensity)?settings.screenIntensity:1;
  document.documentElement.dataset.v39ScreenIntensity=String(intensity);
  const screenIntensity=document.getElementById("v39-screen-intensity");
  if(screenIntensity)screenIntensity.value=String(intensity);
  if (reduceMotion) reduceMotion.checked = !!settings.reduceMotion;
  const focusUnacted = document.getElementById("v39-focus-unacted-units");
  if (focusUnacted) focusUnacted.checked = settings.focusUnactedUnits !== false;
  const precomputeEnemyAi = document.getElementById("v39-precompute-enemy-ai");
  if (precomputeEnemyAi) precomputeEnemyAi.checked = settings.precomputeEnemyAi;
  if (testMode) {
    testMode.checked = testModeEnabled;
  }
  if (maxZoom) maxZoom.value = String(settings.maxZoomFactor);
  for(const {key}of V39_EFFECT_POWER_FIELDS){const input=document.getElementById(`v39-effect-power-${key}`);if(input)input.value=String(settings.effectPowerScale[key]);}
  const example=document.getElementById('v39-effect-power-example');
  if(example)example.textContent=[50,100,300,500].map(power=>`威力${power}：${Number(resolveV39PowerEffectScale(power,true,settings.effectPowerScale).toFixed(2))}倍`).join(' / ');

  const controls = document.getElementById("v39-map-camera-controls");
  if (controls) controls.style.display = settings.showZoomControls === false ? "none" : "grid";

  updateMaxZoomText();
  renderPlayerColors();
  if (emit) {
    window.dispatchEvent(new CustomEvent("v39:display-settings-changed", {
      detail: { ...settings, testMode:testModeEnabled, ...currentMapSize(), changedKeys }
    }));
    if(!changedKeys?.every(key=>['atmosphereOpacityByKind','effectPowerScale','mapQuality'].includes(key)))window.dispatchEvent(new Event("resize"));
  }
}

function updateSetting(key, value) {
  return updateSettings({ [key]:value });
}

function reportUpdateError(error) {
  console.error("[表示更新失敗]", error);
  window.showV39TurnBanner?.("表示更新に失敗しました");
}

function updateControlSetting(key, value) {
  void updateSetting(key, value).catch(reportUpdateError);
}

async function updateSettings(patch) {
  if (patch.testMode === true) await import("../bootstrap/v39-bootstrap-tests.js");
  const changedKeys = Object.keys(patch).filter(key => settings[key] !== patch[key]);
  if (!changedKeys.length) return Promise.resolve();
  const apply = () => {
    settings = { ...settings, ...patch };
    saveSettings();
    applySettings({ changedKeys });
  };
  if (changedKeys.some(key => ["testMode", "heightOutlineOnly", "heightShading", "mapQuality"].includes(key))) {
    return runV39FieldUpdate(apply, {
      controls:[...document.querySelectorAll("#v39-display-settings-panel input, #v39-display-settings-panel select, #v39-display-settings-reset")]
    });
  }
  apply();
  return Promise.resolve();
}

function bindPanelNavigation() {
  const open = document.getElementById("v39-manage-display-settings");
  const back = document.getElementById("v39-display-settings-back");
  const menu = document.getElementById("v39-manage-menu");
  const panel = document.getElementById("v39-display-settings-panel");
  if (!open || !back || !menu || !panel) return;

  open.addEventListener("click", () => {
    menu.hidden = true;
    panel.hidden = false;
    panel.setAttribute("aria-hidden", "false");
    updateMaxZoomText();
    renderPlayerColors();
  });
  back.addEventListener("click", () => {
    panel.hidden = true;
    panel.setAttribute("aria-hidden", "true");
    menu.hidden = false;
  });
}

function bindControls() {
  document.getElementById('v39-map-quality')?.addEventListener('change',event=>updateControlSetting('mapQuality',normalizeV39MapQuality(event.target.value)));
  for(const {key}of V39_EFFECT_POWER_FIELDS)document.getElementById(`v39-effect-power-${key}`)?.addEventListener('change',()=>{
    const raw=Object.fromEntries(V39_EFFECT_POWER_FIELDS.map(field=>[field.key,document.getElementById(`v39-effect-power-${field.key}`)?.value]));
    updateControlSetting('effectPowerScale',normalizeV39EffectPowerScale(raw));
  });
  document.getElementById('v39-show-territory-ownership')?.addEventListener('change',event=>updateControlSetting('showTerritoryOwnership',!!event.target.checked));
  document.getElementById('v39-player-colors')?.addEventListener('change',event=>{
    const id=event.target.dataset.playerColor;if(!id)return;
    updateControlSetting('playerColors',normalizeV39PlayerColors({...settings.playerColors,[id]:event.target.value}));
  });
  document.getElementById("v39-show-coordinate-ruler")?.addEventListener("change", event => {
    updateControlSetting("showCoordinateRuler", !!event.target.checked);
  });
  document.getElementById("v39-precompute-enemy-ai")?.addEventListener("change", event => {
    updateControlSetting("precomputeEnemyAi", event.target.checked);
  });
  document.getElementById("v39-focus-unacted-units")?.addEventListener("change", event => {
    updateControlSetting("focusUnactedUnits", !!event.target.checked);
  });
  document.getElementById("v39-font-size")?.addEventListener("input", event => {
    updateControlSetting("fontScalePercent", clamp(event.target.value, 80, 140, 100));
  });
  document.getElementById("v39-height-outline-only")?.addEventListener("change", event => {
    updateControlSetting("heightOutlineOnly", !!event.target.checked);
  });
  document.getElementById("v39-height-shading")?.addEventListener("change", event => {
    updateControlSetting("heightShading", !!event.target.checked);
  });
  document.getElementById("v39-show-zoom-controls")?.addEventListener("change", event => {
    updateControlSetting("showZoomControls", !!event.target.checked);
  });
  document.getElementById("v39-screen-intensity")?.addEventListener("change",event=>{
    updateControlSetting("screenIntensity",Number(event.target.value));
  });
  document.getElementById("v39-reduce-motion")?.addEventListener("change", event => {
    updateControlSetting("reduceMotion", !!event.target.checked);
  });
  document.getElementById("v39-test-mode")?.addEventListener("change", event => {
    updateControlSetting("testMode", !!event.target.checked);
  });
  document.getElementById("v39-max-zoom-factor")?.addEventListener("input", event => {
    updateControlSetting("maxZoomFactor", normalizeUserMaxZoomFactor(event.target.value));
  });
  document.getElementById("v39-display-settings-reset")?.addEventListener("click", () => {
    void updateSettings(DEFAULTS).catch(reportUpdateError);
  });
}

function installReduceMotionStyle() {
  if (document.getElementById("v39-reduce-motion-style")) return;
  const style = document.createElement("style");
  style.id = "v39-reduce-motion-style";
  style.textContent = `.v39-reduce-motion *, .v39-reduce-motion *::before, .v39-reduce-motion *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important}`;
  document.head.appendChild(style);
}

function install() {
  ensureMapQualityControl();
  ensureMaxZoomControl();
  ensureTestModeControl();
  ensureCoordinateControl();
  ensureTerritoryControl();
  ensurePowerScaleControls();
  installReduceMotionStyle();
  bindPanelNavigation();
  bindControls();
  applySettings({ emit: false });

  window.addEventListener("v39:field-generated", () => {
    updateMaxZoomText();
    requestAnimationFrame(() => applySettings({ emit: false }));
  });

  window.getV39DisplaySettings = () => ({ ...settings, effectPowerScale:{...settings.effectPowerScale},playerColors:{...settings.playerColors}, atmosphereOpacityByKind:{...settings.atmosphereOpacityByKind},testMode:effectiveTestMode() });
  window.setV39AtmosphereOpacity=(kind,percent)=>{
    if(kind==='reset')return updateSetting('atmosphereOpacityByKind',{});
    const ids=kind==='all'?V39_ATMOSPHERE_OPACITY_KINDS.map(row=>row.id):[kind];
    const values={...settings.atmosphereOpacityByKind};
    for(const id of ids)if(V39_ATMOSPHERE_OPACITY_KINDS.some(row=>row.id===id))values[id]=clamp(percent,0,100,v39AtmosphereOpacityPercent(id,settings));
    return updateSetting('atmosphereOpacityByKind',normalizeV39AtmosphereOpacity(values));
  };
  window.getV39PlayerColor = id => resolveV39PlayerColor(window.getV39GameState?.({includeWorlds:false}),id);
  window.addEventListener('v39:game-state-changed',()=>{
    const panel=document.getElementById('v39-display-settings-panel');if(panel&&!panel.hidden)renderPlayerColors();
  });
  window.isV39TestMode = () => effectiveTestMode();
  window.setV39TestMode = enabled => updateSetting("testMode", enabled === true);
}

install();
