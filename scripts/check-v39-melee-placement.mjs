import {createServer} from 'vite';
import assert from 'node:assert/strict';
const vite=await createServer({root:'frontend',configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
await vite.ssrLoadModule('/src/lib/game-data-registry.js');
globalThis.window={localStorage:{getItem:()=>null,setItem(){}},dispatchEvent(){},addEventListener(){}};
try{
 const {playV39MapEffect}=await vite.ssrLoadModule('/src/v39/combat/v39-effect-player.js');
 async function placement(method,from,to,extra={},context={},options={}){
  let result;
  const player={play:async request=>{result=request;return true;}};
  const target={x:2,y:0,z:0};
  await playV39MapEffect({...target,worldX:to.x,worldY:to.y,attackerTile:{x:0,y:0,z:0},attacker:{id:"caster"},power:0,totalDurationMs:16,skillRow:{名前:"テスト",攻撃手段:method,...extra},...options},
    {player,getScene:()=>null,fighterGeometry:{torso:from,scale:1,mouthToward:()=>from},targetGeometry:{torso:to,spriteWidth:30},...context});
  return [result.x,result.y];
 }
 const a={x:15,y:80},b={x:175,y:20};
 for(const method of ["斬撃","刺突","刺突Ⅱ","剣","槍","打撃","武器","爪","触手攻撃"]){
  assert.deepEqual(await placement(method,a,b),[95,50],method);
  assert.deepEqual(await placement(method,b,a),[95,50],method+" reverse");
 }
 for(const method of ["射撃","投擲","斬撃波","魔法","ヒット","地面攻撃"]){
  assert.deepEqual(await placement(method,a,b),[175,20],method);
 }
 assert.deepEqual(await placement("武器",a,b,{射撃:1}),[175,20]);
 assert.deepEqual(await placement("牙",a,b),[15,80]);
 assert.deepEqual(await placement("刺突",a,b,{},{contactAttack:false}),[175,20]);
 assert.deepEqual(await placement("特殊攻撃",a,b,{},{contactAttack:true}),[95,50]);
 assert.deepEqual(await placement("刺突",a,b,{},{targetGeometry:null}),[175,20]);
 assert.deepEqual(await placement("刺突",a,b,{},{},{attackArea:true}),[175,20]);
 console.log('Melee midpoint and unchanged target placement passed');
}finally{await vite.close()}
