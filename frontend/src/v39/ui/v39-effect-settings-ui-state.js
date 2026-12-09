import { setV39EffectPreviewFrame } from "./v39-effect-settings.js";

const STORAGE_KEY = "v39-effect-settings-ui-state-v1";
const MODE_ID = "v39-effect-composite-mode";
const SELECT_ID = "v39-effect-composite-selector";

let installed = false;
let restoring = false;
let preservedFrameIndex = 0;

function element(id) {
  return document.getElementById(id);
}

function readState() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function currentMode() {
  const pressed = element(MODE_ID)?.querySelector?.('button[aria-pressed="true"]');
  return pressed?.dataset?.mode || "category";
}

function currentTab() {
  return document.querySelector('[data-v39-effect-tab][aria-selected="true"]')?.dataset?.v39EffectTab || "basic";
}

function writeState(patch = {}) {
  if (restoring) return;
  const previous = readState();
  const next = {
    ...previous,
    mode:currentMode(),
    view:element("v39-effect-editor-view")?.value || "common",
    magicSystem:element("v39-effect-magic-system")?.value ?? previous.magicSystem,
    magicSpell:element("v39-effect-magic-spell")?.value || previous.magicSpell,
    attackMethod:element("v39-effect-attack-method")?.value || previous.attackMethod,
    attackSkill:element("v39-effect-attack-skill")?.value || previous.attackSkill,
    selectedValue:element(SELECT_ID)?.value || previous.selectedValue || "",
    tab:currentTab(),
    playbackMode:element("v39-effect-playback-mode")?.value || previous.playbackMode || "once",
    frameIndex:Number(element("v39-effect-frame-slider")?.value ?? previous.frameIndex ?? 0),
    ...patch
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn("[エフェクト設定] UI状態キャッシュ保存に失敗しました", error);
  }
}

function restoreFrameIndex(frameIndex) {
  const value = Math.max(0, Math.floor(Number(frameIndex) || 0));
  setV39EffectPreviewFrame(value);
  preservedFrameIndex = value;
}

function preserveFrameAcrossSelectorChange(select) {
  select.addEventListener("change", () => {
    preservedFrameIndex = Math.max(0, Number(element("v39-effect-frame-slider")?.value || 0));
  }, true);
  select.addEventListener("change", () => {
    writeState({ selectedValue:select.value, frameIndex:preservedFrameIndex });
    window.setTimeout(() => restoreFrameIndex(preservedFrameIndex), 0);
  });
}

function bindCacheEvents() {
  element(MODE_ID)?.addEventListener("click", () => window.setTimeout(() => writeState(), 0));
  const select = element(SELECT_ID);
  if (select instanceof HTMLSelectElement) preserveFrameAcrossSelectorChange(select);
  for (const id of ["v39-effect-editor-view","v39-effect-magic-system","v39-effect-magic-spell","v39-effect-attack-method","v39-effect-attack-skill"]) {
    element(id)?.addEventListener("change",()=>writeState());
  }

  element("v39-effect-playback-mode")?.addEventListener("change", () => writeState());
  element("v39-effect-frame-slider")?.addEventListener("input", event => {
    preservedFrameIndex = Math.max(0, Number(event.target.value || 0));
    writeState({ frameIndex:preservedFrameIndex });
  });
  for (const id of ["v39-effect-frame-prev", "v39-effect-frame-next"]) {
    element(id)?.addEventListener("click", () => window.setTimeout(() => {
      preservedFrameIndex = Math.max(0, Number(element("v39-effect-frame-slider")?.value || 0));
      writeState({ frameIndex:preservedFrameIndex });
    }, 0));
  }
  for (const tab of document.querySelectorAll("[data-v39-effect-tab]")) {
    tab.addEventListener("click", () => window.setTimeout(() => writeState(), 0));
  }
}

function restoreState() {
  const state = readState();
  restoring = true;
  try {
    const modeButton = element(MODE_ID)?.querySelector?.(`button[data-mode="${state.mode || "category"}"]`);
    if (modeButton instanceof HTMLButtonElement && modeButton.getAttribute("aria-pressed") !== "true") modeButton.click();

    const select = element(SELECT_ID);
    if (select instanceof HTMLSelectElement && state.selectedValue && [...select.options].some(option => option.value === state.selectedValue)) {
      select.value = state.selectedValue;
      select.dispatchEvent(new Event("change", { bubbles:true }));
    }
    const viewSelectors = {
      magic:[["v39-effect-magic-system",state.magicSystem],["v39-effect-magic-spell",state.magicSpell]],
      attack:[["v39-effect-attack-method",state.attackMethod],["v39-effect-attack-skill",state.attackSkill]]
    };
    if (Object.hasOwn(viewSelectors,state.view)) {
      for (const [id,value] of [["v39-effect-editor-view",state.view],...viewSelectors[state.view]]) {
        const input = element(id);
        if (!(input instanceof HTMLSelectElement) || ![...input.options].some(option=>option.value===value)) continue;
        input.value = value;
        input.dispatchEvent(new Event("change",{bubbles:true}));
      }
    }

    const playback = element("v39-effect-playback-mode");
    if (playback instanceof HTMLSelectElement && state.playbackMode && [...playback.options].some(option => option.value === state.playbackMode)) {
      playback.value = state.playbackMode;
      playback.dispatchEvent(new Event("change", { bubbles:true }));
    }

    const tab = document.querySelector(`[data-v39-effect-tab="${state.tab || "basic"}"]`);
    if (tab instanceof HTMLButtonElement && !tab.hidden) tab.click();

    preservedFrameIndex = Math.max(0, Number(state.frameIndex || 0));
    window.setTimeout(() => restoreFrameIndex(preservedFrameIndex), 0);
  } finally {
    window.setTimeout(() => { restoring = false; }, 0);
  }
}

export function installV39EffectSettingsUiState() {
  if (installed) return;
  const select = element(SELECT_ID);
  const slider = element("v39-effect-frame-slider");
  if (!(select instanceof HTMLSelectElement) || !(slider instanceof HTMLInputElement)) {
    return;
  }
  installed = true;
  bindCacheEvents();
  restoreState();
}

export const V39_EFFECT_SETTINGS_UI_STATE_STORAGE_KEY = STORAGE_KEY;
