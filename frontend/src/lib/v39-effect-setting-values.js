// 共通の入力処理。設定ごとの既定値、旧形式の移行、保存キーは呼び出し元が持つ。
export function text(value, fallback = "") {
  return String(value ?? "").trim() || fallback;
}

export function clamp(value, min, max, fallback) {
  const parsed = Number(value);
  return Math.max(min, Math.min(max, Number.isFinite(parsed) ? parsed : fallback));
}

export function color(value, fallback = "") {
  const body = text(value).replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(body) ? `#${body.toUpperCase()}` : fallback;
}

export const GRADIENT_DIRECTIONS = Object.freeze(["up", "down", "left", "right"]);
export const GRADIENT_MOTION_MODES = Object.freeze(["fixed", "scroll", "wave"]);

export function normalizeGradientDirection(value) {
  const direction = text(value).toLowerCase();
  return GRADIENT_DIRECTIONS.includes(direction) ? direction : "up";
}

export function normalizeGradientMotionMode(value) {
  const mode = text(value).toLowerCase();
  return GRADIENT_MOTION_MODES.includes(mode) ? mode : "fixed";
}

export function readEffectSettings(key) {
  try {
    const data = JSON.parse(window.localStorage.getItem(key) || "null");
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

export function writeEffectSettings(key, data, label) {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch (error) {
    console.warn(`[${label}] localStorage保存に失敗しました`, error);
  }
}
