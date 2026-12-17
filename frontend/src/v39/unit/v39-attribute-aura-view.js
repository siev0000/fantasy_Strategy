import {escapeHtml} from '../../lib/escape-html.js';
import {resolveV39UnitAttributeAura,V39_AURA_FRAMES,V39_AURA_FPS} from '../../lib/v39-unit-attribute-aura.js';
import './v39-attribute-aura-view.css';
export function renderV39AuraLayers(aura,animated=false){
  if(!aura)return {back:'',front:''};
  const layer=(side,src)=>`<span aria-hidden="true" class="v39-attribute-aura-layer v39-aura-${side}${animated?' v39-aura-animated':''}" style="background-image:url(&quot;${escapeHtml(src)}&quot;);--v39-aura-columns:${V39_AURA_FRAMES*100}%;--v39-aura-duration:${V39_AURA_FRAMES/V39_AURA_FPS}s"></span>`;
  return {back:layer('back',aura.back),front:layer('front',aura.front)};
}
export function renderV39AuraPortrait(unit,art,bodyStyle,{animated=true}={}){
  const aura=resolveV39UnitAttributeAura(unit,art);
  if(!aura)return '';
  const {back,front}=renderV39AuraLayers(aura,animated);
  return `${back}<span aria-hidden="true" class="v39-aura-body" style="${bodyStyle}"></span>${front}`;
}
