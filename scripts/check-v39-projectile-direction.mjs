import {resolveSheetTravel} from '../配布用/アニメーション再生機能/phaser-effect-player.mjs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const vite=await createServer({configFile:false,root:'frontend',server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:'custom'});
try {
  const {resolveV39ProjectileTransform,resolveV39EffectTransform}=await vite.ssrLoadModule('/src/lib/v39-effect-transform.js');
  const origin={x:0,y:0},position={x:100,y:100};
  assert.equal(resolveV39ProjectileTransform({},position,origin,{x:10,y:0}).angleDeg,0);
  assert.equal(resolveV39ProjectileTransform({},position,origin,{x:-10,y:0}).angleDeg,180);
  assert.equal(resolveV39ProjectileTransform({rotationDeg:15},position,origin,{x:-10,y:0}).angleDeg,195);
  assert.equal(resolveV39ProjectileTransform({},position,origin,{x:0,y:-10}).angleDeg,-90);
  assert.equal(resolveV39EffectTransform({},position,180).angleDeg,0);
  for(const direction of [-1,1]){
    const to={x:248*direction,y:0},track={from:origin,start:.25,end:.72};
    for(const width of [64,128]){
      const start=resolveSheetTravel(track,to,width,1,5);
      const end=resolveSheetTravel(track,to,width,4,5);
      assert.equal(to.x+start.x+direction*width*(track.start-.5),0);
      assert.equal(end.x+direction*width*(track.end-.5),0);
    }
  }
  console.log('Projectile direction checks passed');
} finally {await vite.close();}
