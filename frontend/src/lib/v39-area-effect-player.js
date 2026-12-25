import { PhaserEffectPlayer } from '../../../配布用/アニメーション再生機能/phaser-effect-player.mjs';
import { normalizeV39EffectTransform } from './v39-effect-transform.js';

import {battleShake} from './v39-screen-shake.js';
import {groundPlanes} from './v39-ground-planes.js';

const planeAssets=import.meta.glob("../../../assets/effect/ground/*.webp",{eager:true,query:"?url",import:"default"});
const planeSources=new Map(Object.entries(planeAssets).map(([path,url])=>[path.split("/effect/").at(-1),url]));

export function resolveV39AreaEffectDelays(count, setting = {}, random = Math.random) {
  const maximum = normalizeV39EffectTransform(setting).areaDelayMs;
  if (setting.areaTiming !== 'random' || count < 2 || maximum === 0) return Array(count).fill(0);
  const delays = Array.from({ length:count }, (_, index) => index === 0 ? 0 : index === 1 ? maximum
    : Math.floor(random() * (maximum + 1)));
  // Shuffle the guaranteed endpoints too, so no particular map cell always starts first.
  for (let index = delays.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [delays[index], delays[other]] = [delays[other], delays[index]];
  }
  return delays;
}

// One portable player owns each position; all positions share textures and cancellation.
export class V39AreaEffectPlayer extends PhaserEffectPlayer {
  async loadTexture(src) {
    this.pendingTextures ||= new Map();
    if (!this.pendingTextures.has(src)) {
      this.pendingTextures.set(src, super.loadTexture(src).finally(() => this.pendingTextures.delete(src)));
    }
    return this.pendingTextures.get(src);
  }

  stop() {
    this.endShake?.();
    for (const cancel of this.areaDelayCancels || []) cancel();
    this.areaDelayCancels?.clear();
    for (const child of this.areaPlayers || []) child.destroy();
    this.areaPlayers = [];
    super.stop();
  }

  async play(request = {}) { return this.playInstances('play', request); }
  async showFrame(request = {}) { return this.playInstances('showFrame', request); }

  waitForAreaStart(delay) {
    if (!delay) return Promise.resolve(true);
    this.areaDelayCancels ||= new Set();
    return new Promise(resolve => {
      const cancel = () => { clearTimeout(timer); resolve(false); };
      const timer = setTimeout(() => { this.areaDelayCancels.delete(cancel); resolve(true); }, delay);
      this.areaDelayCancels.add(cancel);
    });
  }

  async playInstances(method, request) {
    if (this.destroyed || !this.scene) return false;
    this.stop();
    const { instances, ...base } = request;
    let planes=!instances?.length&&groundPlanes(base,path=>planeSources.get(path));
    if(planes){
      // Allocate texture keys in sequence, then start every layer together.
      const generation=this.requestId;
      for(const url of new Set(planes.map(layer=>layer.sequenceSources[0].src))){
        try{
          if(!await this.loadTexture(url))planes=null;
        }catch{planes=null}
        if(this.destroyed||generation!==this.requestId)return false;
        if(!planes)break;
      }
    }
    const positions = planes||(instances?.length ? instances : [{}]);
    const delays = resolveV39AreaEffectDelays(positions.length, method === 'play' && !planes ? base : {});
    const children = positions.map(() => {
      const child = new PhaserEffectPlayer(this.scene, { ...this.options, textureLoader:src => this.loadTexture(src) });
      child.ensureSoftMaskTexture = () => this.ensureSoftMaskTexture();
      return child;
    });
    this.areaPlayers = children;
    // Only the first player drives the camera, including split floor/rock passes.
    const sheet=base.previewSheet??base.sequenceSources?.[0]?.sheet;
    const shake=battleShake(this.scene,sheet);
    if(shake){
      const notify=base.onFrame;
      const interval=Math.max(16,Math.floor(base.totalDurationMs/sheet.frames))||1000/sheet.fps;
      let timer;
      this.endShake=()=>{
        clearInterval(timer);
        shake.reset();
        this.endShake=null;
      };
      base.onFrame=data=>{
        clearInterval(timer);
        const start=performance.now(),frame=data.frameIndex+1;
        shake.draw(frame);
        if(method==="play")timer=setInterval(()=>{
          const fraction=(performance.now()-start)/interval;
          if(fraction<1)shake.draw(frame+fraction);
        },16);
        notify?.(data);
      };
    }
    try {
      const results = await Promise.all(children.map(async (child, index) => {
        if (!await this.waitForAreaStart(delays[index]) || child.destroyed) return false;
        return child[method]({ ...base, ...positions[index], onFrame:index === 0 ? base.onFrame : undefined });
      }));
      return results.some(Boolean);
    } catch (error) {
      for (const child of children) child.destroy();
      if (this.areaPlayers === children) this.stop();
      throw error;
    } finally {
      if (method === 'play') {
        for (const child of children) child.destroy();
        if (this.areaPlayers === children) {
          this.endShake?.();
          this.areaPlayers = [];
        }
      }
    }
  }
}