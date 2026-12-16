import { normalizeV39HitEffect } from './v39-effect-hit.js';
// 画像の初期向きと、画像の向きに連動する位置補正（ワールドpx）の共通設定。
export const V39_EFFECT_ROTATION_LIMIT = 180;
export const V39_EFFECT_OFFSET_LIMIT = 300;
export const V39_EFFECT_BASE_SCALE_PERCENT = 50; // 炸裂なしの実戦・プレビュー共通倍率。
export const V39_AREA_EFFECT_DEFAULT_DELAY_MS = 120;
export const V39_AREA_EFFECT_DELAY_LIMIT_MS = 1000;
const finite = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, finite(value)));

export function normalizeV39EffectTransform(setting = {}) {
  return {
    ...normalizeV39HitEffect(setting),
    areaDisplay:setting.areaDisplay === 'tiles' ? 'tiles' : 'center',
    areaTiming:setting.areaTiming === 'random' ? 'random' : 'simultaneous',
    areaDelayMs:Math.round(Math.min(V39_AREA_EFFECT_DELAY_LIMIT_MS,Math.max(0,
      setting.areaDelayMs != null && Number.isFinite(Number(setting.areaDelayMs))
        ? Number(setting.areaDelayMs) : V39_AREA_EFFECT_DEFAULT_DELAY_MS))),
    powerScaleAxis:['x','y'].includes(setting.powerScaleAxis) ? setting.powerScaleAxis : 'both',
    rotationDeg:clamp(setting.rotationDeg, V39_EFFECT_ROTATION_LIMIT),
    offsetX:clamp(setting.offsetX, V39_EFFECT_OFFSET_LIMIT),
    offsetY:clamp(setting.offsetY, V39_EFFECT_OFFSET_LIMIT),
    placementMode:['beam-x','beam-y'].includes(setting.placementMode) ? setting.placementMode : 'target'
  };
}

// Start a breath at the edge facing the target and preserve a short segment for adjacent targets.
export function resolveV39BreathOrigin(origin, target, tileWidth, frontTile = origin) {
  const dx=target.x-origin.x,dy=target.y-origin.y;
  const distance=Math.hypot(dx,dy);
  if (!distance) return origin;
  const directionX=dx/distance,directionY=dy/distance;
  const frontOffset=(frontTile.x-origin.x)*directionX+(frontTile.y-origin.y)*directionY;
  const halfTile=tileWidth/2;
  const advance=Math.min(Math.max(0,frontOffset)+halfTile, Math.max(distance/2,distance-halfTile/2));
  return {x:origin.x+directionX*advance,y:origin.y+directionY*advance};
}

// Fit length to the attack segment, then apply the same local transform as impacts.
export function resolveV39EffectBeam(setting = {}, origin, target) {
  const {placementMode:mode}=normalizeV39EffectTransform(setting);
  if(mode==='target'||!origin||!target)return null;
  const dx=target.x-origin.x,dy=target.y-origin.y,length=Math.hypot(dx,dy);
  if(!Number.isFinite(length)||length<.001)return null;
  const attackAngle=Math.atan2(dy,dx)*180/Math.PI-(mode==='beam-y'?90:0);
  return {...resolveV39EffectTransform({...setting,orientToAttack:true},
      {x:(origin.x+target.x)/2,y:(origin.y+target.y)/2},attackAngle),
    stretchLengthPx:length,stretchAxis:mode==='beam-y'?'y':'x'};
}

export function resolveV39EffectTransform(setting = {}, position = {}, attackAngle = 0, angleOverride) {
  const transform = normalizeV39EffectTransform(setting);
  const angleDeg = angleOverride !== undefined ? finite(angleOverride)
    : (setting.orientToAttack ? finite(attackAngle) : 0) + transform.rotationDeg;
  const radians = angleDeg * Math.PI / 180;
  const cosine = Math.cos(radians), sine = Math.sin(radians);
  return {
    x:finite(position.x) + transform.offsetX * cosine - transform.offsetY * sine,
    y:finite(position.y) + transform.offsetX * sine + transform.offsetY * cosine,
    angleDeg
  };
}

// Projectile art is authored facing right. Impact orientation remains independently configurable.
export function resolveV39ProjectileTransform(setting, position, origin, target) {
  const angle=Math.atan2(target.y-origin.y,target.x-origin.x)*180/Math.PI;
  return resolveV39EffectTransform({...setting,orientToAttack:true},position,angle);
}
