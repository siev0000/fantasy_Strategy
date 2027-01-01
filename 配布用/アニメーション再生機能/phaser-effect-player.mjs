const DEFAULT_OPTIONS = Object.freeze({
  spriteUnit: 120,
  verticalSplitWidth: 320,
  verticalFrameHeight: 120,
  totalDurationMs: 1500,
  sequenceGapMs: 10,
  depth: 1000000,
  baseScalePercent: 100,
  softMaskSize: 256,
  softMaskInnerRatio: 0.58,
  ellipseRatioThreshold: 1.15,
  gradientRefreshMs: 50,
  blendMode: "SCREEN",
  crossOrigin: null
});

let instanceSerial = 0;

// A baked projectile already travels between two local anchors.
export function resolveSheetTravel(track,to,width,index,count){
  // The WebP already contains the local trajectory. Add only the missing distance,
  // so the projectile retains its shape and the vertical arc stays in the sheet.
  const dx=to.x-track.from.x,dy=to.y-track.from.y,length=Math.hypot(dx,dy);
  if(!length||count<2)return {x:0,y:0};
  const progress=count<=2?index/(count-1):Math.max(0,index-1)/(count-2);
  const t=track.returning?Math.sin(Math.PI*index/count):progress;
  const local=track.start+(track.end-track.start)*t;
  const delta=(t-1)*length-(local-.5)*width;
  return {x:dx/length*delta,y:dy/length*delta};
}

// Local image axes, before rotation. Beams keep their endpoint-fitted length.
export function resolveEffectPowerAxes(request = {}) {
  const power = Number(request.powerScale);
  const scale = Number.isFinite(power) && power > 0 ? power : 1;
  const stretched = Number(request.stretchLengthPx) > 0;
  return {
    x:request.powerScaleAxis === 'y' || (stretched && request.stretchAxis !== 'y') ? 1 : scale,
    y:request.powerScaleAxis === 'x' || (stretched && request.stretchAxis === 'y') ? 1 : scale
  };
}

function numberOr(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeAngle(value) {
  const normalized = numberOr(value, 0) % 360;
  return normalized < 0 ? normalized + 360 : normalized;
}

// Rotation affects the image only; position offsets use fixed screen/world axes.
// Image center relative to the fixed impact point after rotation and screen-axis scale.
export function resolveEffectImpactPlacement(bounds, step = {}) {
  const angle=numberOr(bounds.angleDeg,0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const dx=(clamp(numberOr(step.impactXPercent,50),0,100)/100-.5)*bounds.width*(step.flipX===true?-1:1);
  const dy=(clamp(numberOr(step.impactYPercent,50),0,100)/100-.5)*bounds.height*(step.flipY===true?-1:1);
  const sx=numberOr(bounds.screenScaleX,1),sy=numberOr(bounds.screenScaleY,1);
  return {...bounds,flipX:step.flipX===true,flipY:step.flipY===true,anchorX:bounds.x,anchorY:bounds.y,
    x:bounds.x-sx*(dx*c-dy*s),y:bounds.y-sy*(dx*s+dy*c)};
}

export function resolveEffectImpactPercent(bounds, point) {
  const a=numberOr(bounds.angleDeg,0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const dx=(point.x-bounds.x)/numberOr(bounds.screenScaleX,1),dy=(point.y-bounds.y)/numberOr(bounds.screenScaleY,1);
  return {impactXPercent:clamp(50+100*(dx*c+dy*s)/bounds.width*(bounds.flipX?-1:1),0,100),
    impactYPercent:clamp(50+100*(-dx*s+dy*c)/bounds.height*(bounds.flipY?-1:1),0,100)};
}

export function resolveEffectSourceTransform(source = {}, request = {}, position = {}) {
  const step=source.stepTransform || {};
  const angleDeg=normalizeAngle(numberOr(request.angleDeg,0)+numberOr(step.rotationDeg,0));
  const offsetScale=numberOr(request.positionOffsetScale,1);
  const x=numberOr(step.offsetX,0)*offsetScale,y=numberOr(step.offsetY,0)*offsetScale;
  return {angleDeg,x:numberOr(position.x,0)+x,
    y:numberOr(position.y,0)+y};
}

function normalizeTint(value) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return clamp(Math.floor(value), 0, 0xffffff);
  }
  const body = String(value).trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(body) ? Number.parseInt(body, 16) : null;
}

function rotateHue(color, degrees) {
  const shift = numberOr(degrees, 0);
  if (!shift) return color;
  const r = ((color >> 16) & 0xff) / 255;
  const g = ((color >> 8) & 0xff) / 255;
  const b = (color & 0xff) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs((2 * lightness) - 1));

  if (delta !== 0) {
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * (((b - r) / delta) + 2);
    else hue = 60 * (((r - g) / delta) + 4);
  }
  hue = ((hue + shift) % 360 + 360) % 360;

  const chroma = (1 - Math.abs((2 * lightness) - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - (chroma / 2);
  let rgb = [0, 0, 0];
  if (hue < 60) rgb = [chroma, x, 0];
  else if (hue < 120) rgb = [x, chroma, 0];
  else if (hue < 180) rgb = [0, chroma, x];
  else if (hue < 240) rgb = [0, x, chroma];
  else if (hue < 300) rgb = [x, 0, chroma];
  else rgb = [chroma, 0, x];

  const channels = rgb.map(channel => clamp(Math.round((channel + m) * 255), 0, 255));
  return (channels[0] << 16) | (channels[1] << 8) | channels[2];
}

function mixTintWithWhite(color, strengthPercent) {
  const ratio = clamp(numberOr(strengthPercent, 100), 0, 100) / 100;
  const mix = channel => Math.round(255 + (channel - 255) * ratio);
  return (mix((color >> 16) & 0xff) << 16)
    | (mix((color >> 8) & 0xff) << 8)
    | mix(color & 0xff);
}

function mixColors(colorA, colorB, ratioRaw) {
  const ratio = clamp(numberOr(ratioRaw, 0), 0, 1);
  const mix = shift => Math.round(((colorA >> shift) & 0xff) + ((((colorB >> shift) & 0xff) - ((colorA >> shift) & 0xff)) * ratio));
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

function gradientWave(positionRaw) {
  const position = numberOr(positionRaw, 0);
  const wrapped = ((position % 2) + 2) % 2;
  return wrapped <= 1 ? wrapped : 2 - wrapped;
}

function normalizeGradientDirection(value) {
  const direction = String(value || "up").trim().toLowerCase();
  return ["up", "down", "left", "right"].includes(direction) ? direction : "up";
}

function normalizeGradientMotionMode(value) {
  const mode = String(value || "wave").trim().toLowerCase();
  return ["fixed", "scroll", "wave"].includes(mode) ? mode : "wave";
}

function wait(ms) {
  const delay = Math.max(0, Math.floor(numberOr(ms, 0)));
  return delay > 0 ? new Promise(resolve => setTimeout(resolve, delay)) : Promise.resolve();
}

function nowMs() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

export const EFFECT_PLAYER_DEFAULTS = DEFAULT_OPTIONS;

export function resolveEffectSheetLayout(widthRaw, heightRaw, options = {}) {
  const settings = { ...DEFAULT_OPTIONS, ...options };
  const sourceWidth = Math.max(0, Math.floor(numberOr(widthRaw, 0)));
  const sourceHeight = Math.max(0, Math.floor(numberOr(heightRaw, 0)));
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return { sourceWidth, sourceHeight, frameWidth: 0, frameHeight: 0, frameCount: 0, horizontal: false };
  }

  const fixedVertical = sourceWidth === settings.verticalSplitWidth
    && sourceHeight >= settings.verticalFrameHeight * 2;
  const horizontal = !fixedVertical && sourceWidth > sourceHeight;
  let frameCount = 1;

  if (fixedVertical) {
    frameCount = Math.max(1, Math.floor(sourceHeight / settings.verticalFrameHeight));
  } else if (horizontal) {
    frameCount = sourceWidth % sourceHeight === 0
      ? Math.max(1, Math.floor(sourceWidth / sourceHeight))
      : Math.max(1, Math.floor(sourceWidth / settings.spriteUnit));
  } else {
    frameCount = sourceHeight % sourceWidth === 0
      ? Math.max(1, Math.floor(sourceHeight / sourceWidth))
      : Math.max(1, Math.floor(sourceHeight / settings.spriteUnit));
  }

  return {
    sourceWidth,
    sourceHeight,
    frameWidth: horizontal ? Math.max(1, Math.floor(sourceWidth / frameCount)) : sourceWidth,
    frameHeight: horizontal
      ? sourceHeight
      : fixedVertical
        ? settings.verticalFrameHeight
        : Math.max(1, Math.floor(sourceHeight / frameCount)),
    frameCount,
    horizontal,
    fixedVertical
  };
}

export function resolveEffectFrameRange(frameCount,source={},request={}){
  const last=Math.max(0,frameCount-1);
  const start=clamp(Math.floor(numberOr(request.frameStart??source.frameStart,0)),0,last);
  const end=clamp(Math.floor(numberOr(request.frameEnd??source.frameEnd,last)),start,last);
  return {start,end,count:end-start+1};
}

export class PhaserEffectPlayer {
  constructor(scene, options = {}) {
    if (!scene?.add || !scene?.textures) {
      throw new TypeError("Phaser.Scene を指定してください。");
    }
    this.scene = scene;
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.instanceId = ++instanceSerial;
    this.requestId = 0;
    this.textureKeys = new Map();
    this.gradientTextureKeys = new Set();
    this.effectImage = null;
    this.previousImage = null;
    this.maskImage = null;
    this.frameTimer = null;
    this.colorTimer = null;
    this.hideTimer = null;
    this.finishActivePlayback = null;
    this.destroyed = false;
  }

  async play(request = {}) {
    if (this.destroyed) return false;
    this.stop();
    const requestId = this.requestId;
    const x = numberOr(request.x ?? request.worldX, Number.NaN);
    const y = numberOr(request.y ?? request.worldY, Number.NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new TypeError("再生位置 x, y は数値で指定してください。");
    }

    const sources = this.resolveSources(request);
    if (!sources.length) return false;
    request.onStart?.({ x, y, sources });

    let played = false;
    do {
      let roundPlayed = false;
      for (let index = 0; index < sources.length; index += 1) {
        if (requestId !== this.requestId || this.destroyed) break;
        const source = sources[index];
        const clipRequest = source.durationShare > 0
          ? {...request,loop:sources.length===1&&request.loop===true,
            totalDurationMs:Math.round(numberOr(request.totalDurationMs,this.options.totalDurationMs)*source.durationShare)}
          : sources.length > 1 ? {...request,loop:false} : request;
        const didPlay = await this.playSingle(source, clipRequest, { x, y }, requestId);
        roundPlayed = didPlay || roundPlayed;
        played = didPlay || played;
        if (index < sources.length - 1 && requestId === this.requestId) {
          await wait(request.sequenceGapMs ?? this.options.sequenceGapMs);
        }
      }

      if (!roundPlayed) break;
    } while (request.loop === true && sources.length > 1 && requestId === this.requestId && !this.destroyed);

    if (requestId === this.requestId) request.onComplete?.({ x, y, played });
    return played;
  }

  stop() {
    this.requestId += 1;
    this.clearActiveObjects();
  }

  async showFrame(request = {}) {
    if (this.destroyed || !this.scene) return false;
    this.stop();
    const source = this.resolveSources(request)[0];
    if (!source) return false;
    return this.playSingle(source, { ...request, staticFrame:true, showPreviousFrameGhost:false }, {
      x:numberOr(request.x, 0), y:numberOr(request.y, 0)
    }, this.requestId);
  }

  destroy() {
    if (this.destroyed) return;
    this.stop();
    for (const key of this.gradientTextureKeys) this.scene.textures.remove(key);
    this.gradientTextureKeys.clear();
    this.destroyed = true;
    this.scene = null;
    this.textureKeys.clear();
  }

  resolveSources(request) {
    const rawSources = Array.isArray(request.sequenceSources) && request.sequenceSources.length
      ? request.sequenceSources
      : request.src
        ? [request.src]
        : [];
    return rawSources.map(item => {
      if (typeof item === "string") {
        return { src: item, sourceScaleMultiplier: numberOr(request.sourceScaleMultiplier, 1) };
      }
      return {
        src: String(item?.src || "").trim(),
        frameStart:item?.frameStart,frameEnd:item?.frameEnd,
        durationShare:item?.durationShare,
        stepTransform:item?.stepTransform,
        sourceScaleMultiplier: numberOr(item?.sourceScaleMultiplier ?? request.sourceScaleMultiplier, 1)
      };
    }).filter(item => item.src);
  }

  async loadTexture(src) {
    if (this.textureKeys.has(src)) return this.textureKeys.get(src);
    if(typeof this.options.textureLoader==='function'){
      const key=await this.options.textureLoader(src,this.scene);
      if(key&&!this.destroyed)this.textureKeys.set(src,key);
      return key;
    }
    const key = `portable-effect-${this.instanceId}-${this.textureKeys.size + 1}`;
    const image = await new Promise((resolve, reject) => {
      const element = new Image();
      if (this.options.crossOrigin) element.crossOrigin = this.options.crossOrigin;
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error(`エフェクト画像を読み込めません: ${src}`));
      element.src = src;
    });
    if (this.destroyed || !this.scene?.textures) return null;
    if (!this.scene.textures.exists(key)) this.scene.textures.addImage(key, image);
    this.textureKeys.set(src, key);
    return key;
  }

  ensureSoftMaskTexture() {
    const key = `portable-effect-soft-mask-${this.instanceId}`;
    if (this.scene.textures.exists(key)) return key;
    const size = Math.max(32, Math.floor(numberOr(this.options.softMaskSize, 256)));
    const texture = this.scene.textures.createCanvas(key, size, size);
    if (!texture?.context) return null;
    const context = texture.context;
    const center = size / 2;
    const outerRadius = size / 2;
    const innerRadius = outerRadius * clamp(numberOr(this.options.softMaskInnerRatio, 0.58), 0, 0.98);
    const gradient = context.createRadialGradient(center, center, innerRadius, center, center, outerRadius);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.clearRect(0, 0, size, size);
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
    texture.refresh();
    return key;
  }

  clearActiveObjects() {
    if (this.frameTimer) clearInterval(this.frameTimer);
    if (this.colorTimer) clearInterval(this.colorTimer);
    if (this.hideTimer) clearTimeout(this.hideTimer);
    this.frameTimer = null;
    this.colorTimer = null;
    this.hideTimer = null;

    const finish = this.finishActivePlayback;
    this.finishActivePlayback = null;
    for (const image of [this.effectImage, this.previousImage]) {
      if (!image) continue;
      image.clearMask?.(true);
      image.destroy?.();
    }
    for (const container of this.sourceContainers || []) container.destroy?.();
    this.sourceContainers = [];
    this.maskImage?.destroy?.();
    this.effectImage = null;
    this.previousImage = null;
    this.maskImage = null;
    finish?.();
  }

  applyGrayscale(image, enabled) {
    if (!image || !enabled) return;
    const colorMatrix = image.postFX?.addColorMatrix?.() || image.preFX?.addColorMatrix?.();
    colorMatrix?.grayscale?.(1);
  }

  async playSingle(source, request, position, requestId) {
    let textureKey;
    try {
      textureKey = await this.loadTexture(source.src);
    } catch (error) {
      request.onError?.(error);
      return false;
    }
    if (!textureKey || requestId !== this.requestId || !this.scene) return false;

    const sourceImage = this.scene.textures.get(textureKey)?.getSourceImage?.();
    const layout = resolveEffectSheetLayout(sourceImage?.width, sourceImage?.height, this.options);
    if (!layout.frameCount) return false;
    this.clearActiveObjects();

    const step=source.stepTransform || {};
    const transformed=resolveEffectSourceTransform(source,request,position);
    const angle=transformed.angleDeg;
    const angleRadians=angle*Math.PI/180;
    position={x:transformed.x,y:transformed.y};
    const stepScale=clamp(numberOr(step.scalePercent,100),10,400)/100;
    const screenX=clamp(numberOr(step.scaleXPercent,100),10,400)/100;
    const screenY=clamp(numberOr(step.scaleYPercent,100),10,400)/100;
    const screenScaled=screenX!==1 || screenY!==1;
    const placeImage=(image,x,y)=>image.setPosition(
      screenScaled?(x-position.x)/screenX:x,screenScaled?(y-position.y)/screenY:y);
    const scalePercent = clamp(numberOr(request.scalePercent, 50), 1, 1000);
    // 範囲を包む指定時は実コマ寸法から等倍拡縮。フォルダごとの倍率を重ねない。
    const scale = request.fitDiameterPx > 0
      ? request.fitDiameterPx / Math.min(layout.frameWidth,layout.frameHeight)
      : (scalePercent / this.options.baseScalePercent)
      * Math.max(0.01, numberOr(source.sourceScaleMultiplier, 1));
    const stretched=Number.isFinite(request.stretchLengthPx)&&request.stretchLengthPx>0;
    const powerAxes=resolveEffectPowerAxes(request);
    const marginX=Math.max(0,numberOr(request.drawMarginPx))*2;
    const marginY=Math.max(0,numberOr(request.drawMarginYPx,marginX/2))*2;
    const scaleX=(step.flipX===true?-1:1)*(stepScale*(stretched&&request.stretchAxis!=='y'?request.stretchLengthPx/layout.frameWidth:scale)*powerAxes.x+marginX/layout.frameWidth);
    const scaleY=(step.flipY===true?-1:1)*(stepScale*(stretched&&request.stretchAxis==='y'?request.stretchLengthPx/layout.frameHeight:scale)*powerAxes.y+marginY/layout.frameHeight);
    const impactBounds=resolveEffectImpactPlacement({x:position.x,y:position.y,
      width:layout.frameWidth*Math.abs(scaleX),height:layout.frameHeight*Math.abs(scaleY),
      angleDeg:angle,screenScaleX:screenX,screenScaleY:screenY},step);
    position={x:impactBounds.x,y:impactBounds.y};
    const tint = normalizeTint(request.tint);
    const tintStrength = clamp(numberOr(request.colorStrengthPercent, 100), 0, 100);
    const huePerFrame = clamp(numberOr(request.hueAnimationDegPerFrame, 0), -360, 360);
    const gradientColorA = normalizeTint(request.gradientColorA);
    const gradientColorB = normalizeTint(request.gradientColorB);
    const gradientEnabled = request.gradientEnabled === true && gradientColorA !== null && gradientColorB !== null;
    const gradientDirection = normalizeGradientDirection(request.gradientDirection);
    const gradientMotionMode = normalizeGradientMotionMode(request.gradientMotionMode);
    const oldHeight = clamp(numberOr(request.gradientHeightPercent, 50), 0, 100);
    const gradientStart = clamp(numberOr(request.gradientStartPercent, Math.max(0, oldHeight - 50)), 0, 100) / 100;
    const gradientEnd = clamp(numberOr(request.gradientEndPercent, Math.min(100, oldHeight + 50)), gradientStart, 100) / 100;
    const gradientSpeed = clamp(numberOr(request.gradientSpeedPercentPerSecond, 0), 0, 1000);
    const frameOffsets = request.frameOffsets && typeof request.frameOffsets === "object" ? request.frameOffsets : {};
    const depth = numberOr(request.depth, this.options.depth);
    const renderStyle = ["soft", "rect", "none"].includes(request.renderStyle) ? request.renderStyle : "soft";
    const playbackStartedAt = nowMs();
    const destinationX=numberOr(request.x??request.worldX,position.x);
    const destinationY=numberOr(request.y??request.worldY,position.y);
    const duration=Math.max(16,Math.floor(numberOr(request.totalDurationMs,this.options.totalDurationMs)));
    const range=resolveEffectFrameRange(layout.frameCount,source,request);
    const timeline=!request.staticFrame&&request.createTimeline?.(range,duration,playbackStartedAt);
    const elapsedTime=()=>{
      const ms=nowMs()-playbackStartedAt;
      if(!timeline)return ms;
      return timeline.sample(request.loop===true?ms%timeline.length:ms).elapsed;
    };
    const flight=request.staticFrame?null:request.flight;
    const flightDuration=flight?clamp(numberOr(flight.durationMs,duration),1,Math.max(1,duration-16)):0;
    const flightOffset=(elapsedMs,index)=>{
      if(request.sheetTravel)return resolveSheetTravel(request.sheetTravel,position,layout.frameWidth*Math.abs(scaleX),index,layout.frameCount);
      const remaining=flightDuration?1-clamp(elapsedMs/flightDuration,0,1):0;
      return {
        x:(numberOr(flight?.from?.x,destinationX)-destinationX)*remaining,
        y:(numberOr(flight?.from?.y,destinationY)-destinationY)*remaining
      };
    };

    const resolvePlacement = (frameIndexRaw,elapsedMs) => {
      const frameIndex = clamp(Math.floor(numberOr(frameIndexRaw, 0)), 0, layout.frameCount - 1);
      const cropX = layout.horizontal ? frameIndex * layout.frameWidth : 0;
      const cropY = layout.horizontal ? 0 : frameIndex * layout.frameHeight;
      const frameOffset = frameOffsets[frameIndex] || frameOffsets[String(frameIndex)] || {};
      const localX = ((layout.sourceWidth / 2) - cropX - (layout.frameWidth / 2)) * scaleX;
      const localY = ((layout.sourceHeight / 2) - cropY - (layout.frameHeight / 2)) * scaleY;
      const travel=flightOffset(elapsedMs,frameIndex);
      return {
        cropX,
        cropY,
        x: position.x + screenX*((localX * Math.cos(angleRadians)) - (localY * Math.sin(angleRadians))) + numberOr(frameOffset.x, 0)+travel.x,
        y: position.y + screenY*((localX * Math.sin(angleRadians)) + (localY * Math.cos(angleRadians))) + numberOr(frameOffset.y, 0)+travel.y
      };
    };

    const applyColor = (image, frameIndex, elapsedMs) => {
      if (!image?.scene || !image.frame?.data) return;
      const hueShift = huePerFrame * frameIndex;
      const brightness=clamp(numberOr(request.brightnessPercent,100),0,200);
      if (!gradientEnabled && request.grayscaleBase !== true && brightness===100) {
        if (tint === null) image.clearTint?.();
        else image.setTint(mixTintWithWhite(rotateHue(tint, hueShift), tintStrength));
        return;
      }

      const colorA = rotateHue(gradientEnabled?gradientColorA:(tint ?? 0xffffff), hueShift);
      const colorB = rotateHue(gradientEnabled?gradientColorB:(tint ?? 0xffffff), hueShift);
      const phase = Math.max(0, numberOr(elapsedMs, 0)) / 1000 * (gradientSpeed / 100);
      const ratioAt = (p, start = gradientStart, end = gradientEnd) => end === start
        ? (p >= end ? 1 : 0)
        : clamp((p - start) / (end - start), 0, 1);
      let stops;

      if (gradientMotionMode === "fixed" || gradientSpeed <= 0) {
        stops = [
          { p:0, ratio:ratioAt(0) },
          { p:gradientStart, ratio:0 },
          { p:gradientEnd, ratio:1 },
          { p:1, ratio:ratioAt(1) }
        ];
      } else if (gradientMotionMode === "scroll") {
        const directionSign = gradientDirection === "down" || gradientDirection === "right" ? 1 : -1;
        const shiftedStart = gradientStart + (phase * directionSign);
        const shiftedEnd = gradientEnd + (phase * directionSign);
        stops = [
          { p:0, ratio:ratioAt(0, shiftedStart, shiftedEnd) },
          { p:clamp(shiftedStart, 0, 1), ratio:ratioAt(clamp(shiftedStart, 0, 1), shiftedStart, shiftedEnd) },
          { p:clamp(shiftedEnd, 0, 1), ratio:ratioAt(clamp(shiftedEnd, 0, 1), shiftedStart, shiftedEnd) },
          { p:1, ratio:ratioAt(1, shiftedStart, shiftedEnd) }
        ];
      } else {
        const reverse = gradientDirection === "down" || gradientDirection === "right";
        const offset = (reverse ? -phase : phase) % 2;
        stops = [{ p:0, ratio:ratioAt(gradientWave(offset)) }];
        for (let cycle = -2; cycle <= 2; cycle++) {
          const base = cycle * 2 - offset;
          for (const [p, value] of [[base + gradientStart, 0], [base + gradientEnd, 1], [base + 2 - gradientEnd, 1], [base + 2 - gradientStart, 0]]) {
            if (p > 0 && p < 1) stops.push({ p, ratio:value });
          }
        }
        stops.push({ p:1, ratio:ratioAt(gradientWave(1 + offset)) });
      }
      stops.sort((a, b) => a.p - b.p);

      // Color only the selected frame; corner tints cannot represent a narrow band.
      const key = `portable-effect-gradient-${this.instanceId}-${image === this.previousImage ? "previous" : "current"}`;
      let texture = this.scene.textures.exists(key) ? this.scene.textures.get(key) : null;
      if (!texture) {
        texture = this.scene.textures.createCanvas(key, layout.frameWidth, layout.frameHeight);
        this.gradientTextureKeys.add(key);
      }
      if (texture.width !== layout.frameWidth || texture.height !== layout.frameHeight) texture.setSize(layout.frameWidth, layout.frameHeight);
      const context = texture.context;
      const placement = resolvePlacement(frameIndex,elapsedMs);
      const horizontal = gradientDirection === "left" || gradientDirection === "right";
      const multiplySource=request.grayscaleBase===true || !gradientEnabled;
      const gradient = context.createLinearGradient(0, 0, horizontal ? layout.frameWidth : 0, horizontal ? 0 : layout.frameHeight);
      for (const stop of stops) gradient.addColorStop(clamp(stop.p, 0, 1), `#${(multiplySource?mixTintWithWhite(mixColors(colorA,colorB,stop.ratio),tintStrength):mixColors(colorA,colorB,stop.ratio)).toString(16).padStart(6, "0")}`);
      const drawSource = () => context.drawImage(sourceImage, placement.cropX, placement.cropY, layout.frameWidth, layout.frameHeight, 0, 0, layout.frameWidth, layout.frameHeight);
      context.globalCompositeOperation = "source-over";
      context.clearRect(0, 0, layout.frameWidth, layout.frameHeight);
      context.filter=request.grayscaleBase===true?'grayscale(1)':'none';
      drawSource();context.filter='none';
      // source-atop preserves even partially transparent pixels at every strength.
      context.globalCompositeOperation = multiplySource?"multiply":"source-atop";
      context.globalAlpha = multiplySource?1:tintStrength / 100;
      context.fillStyle = gradient;
      if(gradientEnabled || tint!==null)context.fillRect(0, 0, layout.frameWidth, layout.frameHeight);
      context.globalAlpha = 1;
      if(multiplySource && (gradientEnabled || tint!==null)){context.globalCompositeOperation='destination-in';drawSource();}
      context.globalCompositeOperation = "source-over";
      if(brightness!==100){
        context.save();context.filter=`brightness(${brightness}%)`;context.globalCompositeOperation='copy';
        context.drawImage(context.canvas,0,0);context.restore();
      }
      texture.refresh();
      image.setTexture(key).setCrop(0, 0, layout.frameWidth, layout.frameHeight).clearTint();
      const frameOffset = frameOffsets[frameIndex] || frameOffsets[String(frameIndex)] || {};
      const travel=flightOffset(elapsedMs,frameIndex);
      placeImage(image,position.x+numberOr(frameOffset.x,0)+travel.x,position.y+numberOr(frameOffset.y,0)+travel.y);
    };

    const applyFrame = (image, frameIndex, elapsedMs = elapsedTime()) => {
      if (!image?.scene || !image.frame?.data) return;
      if(request.sourceFrameAdvance){
        frameIndex+=request.sourceFrameAdvance;
        image.setVisible(frameIndex<=range.end);
        if(frameIndex>range.end)return;
      }
      const placement = resolvePlacement(frameIndex,elapsedMs);
      const half=request.frameHalf;
      const cut=Math.floor(layout.frameHeight/2);
      const yOffset=half==="bottom"?cut:0;
      const windowX=request.frameWindowX;
      const left=windowX?Math.round((scaleX<0?1-windowX[1]:windowX[0])*layout.frameWidth):0;
      const right=windowX?Math.round((scaleX<0?1-windowX[0]:windowX[1])*layout.frameWidth):layout.frameWidth;
      image.setCrop(placement.cropX+left, placement.cropY+yOffset, right-left,
        half==="top"?cut:layout.frameHeight-yOffset);
      placeImage(image,placement.x,placement.y);
      applyColor(image, frameIndex, elapsedMs);
      if (image === this.effectImage) {
        const offset = frameOffsets[frameIndex] || frameOffsets[String(frameIndex)] || {};
        const travel=flightOffset(elapsedMs,frameIndex);
        if(flight||request.sheetTravel)this.maskImage?.setPosition(position.x+travel.x,position.y+travel.y);
        request.onFrame?.({ x:position.x+numberOr(offset.x,0)+travel.x, y:position.y+numberOr(offset.y,0)+travel.y,
          width:layout.frameWidth * Math.abs(scaleX), height:layout.frameHeight * Math.abs(scaleY), flipX:step.flipX===true, flipY:step.flipY===true, angleDeg:angle, screenScaleX:screenX, screenScaleY:screenY, anchorX:impactBounds.anchorX+numberOr(offset.x,0)+travel.x, anchorY:impactBounds.anchorY+numberOr(offset.y,0)+travel.y, frameIndex,
          ...(timeline?{timeline,playbackStartedAt,sourceFrame:range.start+elapsedMs/timeline.step}:{}) });
      }
    };

    const createImage = (imageDepth, alpha = 1) => {
      const image = this.scene.add.image(position.x, position.y, textureKey);
      if(screenScaled){
        // Parent scale is applied after the child's rotation, in screen axes.
        const container=this.scene.add.container(position.x,position.y);
        container.setScale(screenX,screenY);container.setDepth(imageDepth);container.add(image);
        (this.sourceContainers ||= []).push(container);
        image.setPosition(0,0);
      }
      image.setOrigin(0.5, 0.5);
      image.setScale(scaleX,scaleY);
      image.setDepth(imageDepth);
      image.setAngle(angle);
      image.setAlpha(alpha);
      image.setBlendMode(request.blendMode ?? this.options.blendMode);
      image.setName(String(request.displayName || "portable-effect-image"));
      // Monochrome conversion is applied to the source frame before attribute coloring.
      return image;
    };

    this.effectImage = createImage(depth);
    if (request.showPreviousFrameGhost && layout.frameCount > 1) {
      this.previousImage = createImage(depth - 1, 0.35);
    }

    if (renderStyle === "soft") {
      const maskKey = this.ensureSoftMaskTexture();
      if (maskKey) {
        this.maskImage = this.scene.make.image({ x: position.x, y: position.y, key: maskKey, add: false });
        const displayWidth = layout.frameWidth * Math.abs(scaleX);
        const displayHeight = layout.frameHeight * Math.abs(scaleY);
        const elliptical = stretched || displayWidth > displayHeight * this.options.ellipseRatioThreshold;
        const maskWidth = elliptical ? displayWidth : Math.min(displayWidth, displayHeight);
        const maskHeight = elliptical ? displayHeight : Math.min(displayWidth, displayHeight);
        this.maskImage.setOrigin(0.5, 0.5);
        this.maskImage.setDisplaySize(Math.max(1, maskWidth), Math.max(1, maskHeight));
        if(screenScaled){
          const c=Math.cos(angleRadians),s=Math.sin(angleRadians),a=maskWidth*maskWidth,b=maskHeight*maskHeight;
          const xx=screenX*screenX*(a*c*c+b*s*s),yy=screenY*screenY*(a*s*s+b*c*c);
          const xy=screenX*screenY*(a-b)*c*s,d=Math.hypot(xx-yy,2*xy);
          this.maskImage.setDisplaySize(Math.sqrt(Math.max(1,(xx+yy+d)/2)),Math.sqrt(Math.max(1,(xx+yy-d)/2)));
          this.maskImage.setAngle(Math.atan2(2*xy,xx-yy)*90/Math.PI);
        }else this.maskImage.setAngle(angle);
        this.effectImage.setMask(this.maskImage.createBitmapMask());
      }
    }

    let currentFrameIndex = request.staticFrame ? clamp(Math.floor(numberOr(request.frameIndex, range.start)), 0, layout.frameCount - 1) : range.start;
    applyFrame(this.effectImage, currentFrameIndex, 0);
    applyFrame(this.previousImage, range.start, 0);
    if (request.staticFrame) return true;

    if (gradientEnabled && gradientMotionMode !== "fixed" && gradientSpeed > 0) {
      const refreshMs = Math.max(16, Math.floor(numberOr(this.options.gradientRefreshMs, 50)));
      this.colorTimer = setInterval(() => {
        if (requestId !== this.requestId || !this.effectImage) return;
        const elapsedMs = elapsedTime();
        applyColor(this.effectImage, currentFrameIndex, elapsedMs);
        applyColor(this.previousImage, Math.max(range.start, currentFrameIndex - 1), elapsedMs);
      }, refreshMs);
    }

    await new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve(true);
      };
      this.finishActivePlayback = finish;

      if (range.count <= 1 && request.loop!==true && !flight && !timeline) {
        this.hideTimer = setTimeout(() => {
          if (requestId === this.requestId) this.clearActiveObjects();
          finish();
        }, duration);
        return;
      }

      const frameInterval = Math.max(16, Math.floor(duration / range.count));
      this.frameTimer = setInterval(() => {
        // セーブ読込等でSceneが先に破棄される場合、破棄済みFrameへ触れない。
        if (requestId !== this.requestId || !this.effectImage?.scene || !this.effectImage.frame?.data) {
          this.clearActiveObjects();
          finish();
          return;
        }
        const elapsed=elapsedTime();
        const elapsedMs=flight&&request.loop===true?elapsed%duration:elapsed;
        if(timeline)currentFrameIndex=elapsedMs>=duration?range.end+1:
          Math.min(range.end,range.start+Math.floor(elapsedMs/timeline.step+1e-8));
        else if(flight)currentFrameIndex=elapsedMs>=duration?range.end+1:
          Math.min(range.end,range.start+Math.floor(elapsedMs/frameInterval));
        else currentFrameIndex += 1;
        if(currentFrameIndex>range.end&&request.loop===true)currentFrameIndex=range.start;
        if (currentFrameIndex > range.end) {
          this.clearActiveObjects();
          finish();
          return;
        }
        applyFrame(this.effectImage, currentFrameIndex, elapsedMs);
        applyFrame(this.previousImage, Math.max(range.start, currentFrameIndex - 1), elapsedMs);
      }, flight||timeline?16:frameInterval);
    });
    return true;
  }
}

export default PhaserEffectPlayer;
