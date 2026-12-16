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
  console.log('Projectile direction checks passed');
} finally {await vite.close();}
