import { PhaserEffectPlayer, resolveEffectSheetLayout, resolveEffectFrameRange } from "../../../../配布用/アニメーション再生機能/phaser-effect-player.mjs";

const FRAME_DURATION_MS = 100;
const MAX_TOTAL_DURATION_MS = 1500;
const PATCH_FLAG = "__v39FixedFrameTimingPatched";

// 通常マップ・設定画面で使ってきた上限は、召喚単独で起動した場合には追加しない。
let useLegacyLimits = false;
export function enableV39LegacyFrameLimits() {
  useLegacyLimits = true;
}

function finiteNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

// 単発の攻撃・被弾・プレビューだけが速度を渡す。10コマで従来の100ms/コマに接続。
export function shortEffectDurationMs(count, speedPercent, maxDuration) {
  if (count < 2 || count >= 10 || !(speedPercent > 0)) return null;
  const frameMs = 50 + count * 5;
  return Math.max(16, Math.min(maxDuration, Math.round(count * frameMs * 100 / speedPercent)));
}

function installFixedFrameTiming() {
  const prototype = PhaserEffectPlayer?.prototype;
  if (!prototype || prototype[PATCH_FLAG]) return;

  const originalPlaySingle = prototype.playSingle;
  prototype.playSingle = async function playSingleWithFixedFrameTiming(source, request = {}, position, requestId) {
    const adjustShort = !request.loop && request.shortEffectSpeedPercent > 0;
    if (request?.staticFrame === true || !source?.src || (!useLegacyLimits && !adjustShort)) {
      return originalPlaySingle.call(this, source, request, position, requestId);
    }

    const requestedMax = Math.max(16, Math.floor(finiteNumber(
      request.totalDurationMs,
      finiteNumber(this.options?.totalDurationMs, MAX_TOTAL_DURATION_MS)
    )));
    const maxDuration = Math.min(MAX_TOTAL_DURATION_MS, requestedMax);

    let frameCount = 0;
    try {
      const textureKey = await this.loadTexture(source.src);
      const sourceImage = textureKey ? this.scene?.textures?.get(textureKey)?.getSourceImage?.() : null;
      frameCount = resolveEffectSheetLayout(sourceImage?.width, sourceImage?.height, this.options).frameCount;
    } catch {
      // Preserve the shared player's existing load/error handling.
    }

    const shortMs = adjustShort && frameCount > 1
      ? shortEffectDurationMs(resolveEffectFrameRange(frameCount, source, request).count, request.shortEffectSpeedPercent, maxDuration)
      : null;
    if (shortMs == null && !useLegacyLimits) {
      return originalPlaySingle.call(this, source, request, position, requestId);
    }
    const totalDurationMs = shortMs ?? (frameCount > 1 ? Math.min(maxDuration, FRAME_DURATION_MS * frameCount) : maxDuration);
    const clip = { ...request, totalDurationMs };
    if (shortMs != null) {
      if (request.flight) clip.flight = { ...request.flight, durationMs:Math.min(request.flight.durationMs, shortMs * .75) };
      if (request.onFrame) clip.onFrame = frame => request.onFrame({
        ...frame, shortClipMs:shortMs, flightMs:clip.flight?.durationMs
      });
    }
    return originalPlaySingle.call(this, source, clip, position, requestId);
  };

  Object.defineProperty(prototype, PATCH_FLAG, { value:true, configurable:false, enumerable:false });
}

installFixedFrameTiming();

export const V39_EFFECT_FRAME_DURATION_MS = FRAME_DURATION_MS;
export const V39_EFFECT_MAX_TOTAL_DURATION_MS = MAX_TOTAL_DURATION_MS;
