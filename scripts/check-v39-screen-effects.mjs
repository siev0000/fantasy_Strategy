import assert from "node:assert/strict";
import {createServer} from "vite";
const vite=await createServer({root:"frontend",configFile:false,server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]}});
const {screenTimeline}=await vite.ssrLoadModule("/src/lib/v39-screen-time.js");
const {bundledSheetPlayback}=await vite.ssrLoadModule("/src/lib/v39-sheet-playback.js");
const {battleScreenEffects,screenCues,screenPulses,colorFilter}=await vite.ssrLoadModule("/src/lib/v39-screen-effects.js").finally(()=>vite.close());

for(const [name,expected] of [
 ["雷雨（発動）",[["flash",7,14,19,25,31]]],
 ["停止",[["invert",1],["mono",3]]],
 ["暗闇（発動）",[["dark",3]]],
 ["毒霧（発動）",[["tint",4]]],
 ["隕石軍",[["shake",28,32,36,40],["flash",28,32,36,40]]]
]){
 const s=bundledSheetPlayback(name);
 assert.deepEqual(screenCues(s).map(c=>[c.type,...screenPulses(c,s.frames,s.fps).map(p=>p.frame)]),expected);
 assert.deepEqual(screenCues({...s,screenEffects:[]}),[]);
}
assert.equal(bundledSheetPlayback("雷雨（持続）")?.screenPreset,undefined);
const range={start:0,count:10};
const timing=[{type:"slow",frame:3,seconds:.4,strength:50},{type:"stop",frame:5,seconds:.12,strength:100}];
const map=screenTimeline(timing,range,1000,10);
assert.equal(map.length,1520);
assert.equal(map.realAt(400),600);
assert.deepEqual(map.sample(610),{elapsed:400,rate:0});
assert.deepEqual(map.sample(820),{elapsed:450,rate:.5});
assert.deepEqual(map.sample(1220),{elapsed:700,rate:1});
assert.equal(map.realAt(750),1270);
const overlay=map.follow(640,200,4);
assert.equal(overlay.length,480);
assert.deepEqual(overlay.sample(40),{elapsed:0,rate:0});
assert.deepEqual(overlay.sample(180),{elapsed:50,rate:.5});
assert.equal(screenTimeline(timing,range,500,10).length,760);
assert.equal(screenTimeline(timing,{start:6,count:4},400,10),undefined);
assert.equal(screenTimeline([{type:"stop",frame:1,seconds:.1}],range,1000,10,.5).length,1050);
const base={frames:40,fps:12,shakePreset:"地震"};
assert.equal(screenCues(base)[0].frame,17);
assert.deepEqual(screenCues({...base,screenEffects:[]}),[]);
const cue=(type,target="all")=>({type,target,seconds:1,frame:3,strength:50});
const repeated={...cue("flash"),count:3,interval:.5,trend:"up"};
const sample=c=>screenPulses(c,40,12);
assert.deepEqual(sample(repeated).map(p=>[p.frame,p.strength]),[[3,25],[9,37.5],[15,50]]);
assert.deepEqual(sample({...repeated,trend:"down"}).map(p=>p.strength),[50,37.5,25]);
assert.deepEqual(sample({...repeated,trend:"flat"}).map(p=>p.strength),[50,50,50]);
assert.deepEqual(sample({...repeated,frame:39,interval:.01}).map(p=>p.frame),[39,40]);
assert.equal(sample({...repeated,count:1})[0].strength,50);
assert.deepEqual(sample({...repeated,interval:.2,count:6}).map(p=>p.frame),[3,5,8,10,13,15]);
const random={...repeated,seed:42,intervalRandom:50,strengthRandom:30};
assert.deepEqual(sample(random),sample(JSON.parse(JSON.stringify(random))));
assert.notDeepEqual(sample(random),sample({...random,seed:18}));
assert.deepEqual(sample(random).map(p=>p.frame),sample({...random,strengthRandom:0}).map(p=>p.frame));
assert.deepEqual(sample(random).map(p=>p.strength),sample({...random,intervalRandom:0}).map(p=>p.strength));
assert.ok(sample({...random,type:"shake",strength:25}).every(p=>p.strength<=25));
const dark={...cue("dark","background"),fadeIn:.25,fadeOut:.25};
assert.equal(colorFilter(dark,3,12,1),"");
assert.equal(colorFilter(dark,6,12,1),"brightness(0.5)");
assert.equal(colorFilter(dark,13.5,12,1),"brightness(0.75)");
assert.equal(colorFilter(dark,15,12,1),"");
assert.equal(colorFilter(cue("flash"),3,12,1),"invert(1) brightness(0.5) invert(1)");
const blueFlash={...cue("flash"),color:"#b8eaff"};
assert.deepEqual(colorFilter(blueFlash,3,12,1,(color,amount)=>[color,amount]),["#b8eaff",.5]);
assert.equal(colorFilter({...blueFlash,color:"invalid"},3,12,1,()=>assert.fail()),colorFilter(cue("flash"),3,12,1));
assert.equal(colorFilter(cue("invert"),3,12,1),"invert(0.5)");
assert.deepEqual(screenCues({...base,screenEffects:[null,cue("tint"),cue("unknown"),{...dark,frame:41}]}),[]);

let svg;
const doc={documentElement:{dataset:{},classList:{contains:()=>false}},body:{append(node){svg=node}},
 createElementNS(){return {style:{},append(child){this.child=child},setAttribute(key,v){this[key]=v},remove(){svg=null}}}};
const layer=name=>({style:{translate:"",filter:""},matches:sel=>sel.split(",").includes(name)});
const bg=layer("#battleGrid"),units=layer("#battleUnits"),fx=layer("#battleLayer"),ui=layer("output");
const stage={ownerDocument:doc,children:[bg,units,fx,ui],style:{getPropertyValue:()=>"100px"}};
const scene={sys:{game:{canvas:{closest:()=>stage}}}};
Object.assign(stage,{clientWidth:360,clientHeight:240});
for(const el of stage.children)Object.assign(el,{offsetLeft:0,offsetTop:0,offsetWidth:360,offsetHeight:240});
scene.cameras={main:{scrollX:10,scrollY:0,zoomX:2,zoomY:2}};
const anim={playState:"running",playbackRate:1.5};
const landscape=layer("[data-layer]");
Object.assign(landscape,{offsetLeft:0,offsetTop:0,offsetWidth:360,offsetHeight:240,getAnimations:()=>[anim]});
stage.children.push(landscape);
scene.tweens={timeScale:1};scene.time={timeScale:2};
const zoom=battleScreenEffects(scene,{...base,screenEffects:[cue("zoom"),...timing]},{target:{x:140,y:40}});
zoom.draw(4);
for(const el of [units,fx,bg]){
 assert.equal(el.style.scale,"1.5");
 assert.equal(el.style.translate,"-40px 20px");
}
assert.equal(ui.style.translate,"");
zoom.setRate(.5);assert.equal(anim.playbackRate,.75);
zoom.setRate(0);assert.equal(anim.playbackRate,0);
assert.equal(scene.time.timeScale,0);assert.equal(scene.tweens.timeScale,0);
zoom.reset();assert.equal(scene.time.timeScale,2);assert.equal(scene.tweens.timeScale,1);assert.equal(anim.playbackRate,1.5);assert.equal(bg.style.translate,"");
const playback=battleScreenEffects(scene,{...base,screenEffects:[{...repeated,seconds:.1}]});
playback.draw(9);
assert.equal(fx.style.filter,"invert(1) brightness(0.625) invert(1)");
playback.draw(6);assert.equal(fx.style.filter,"");
playback.draw(3);assert.equal(fx.style.filter,"invert(1) brightness(0.75) invert(1)");
playback.reset();
const mono=cue("mono","units"),tint={...cue("tint"),color:"#ff0000"};
const sheet={...base,screenEffects:[dark,mono,tint,{...cue("invert"),enabled:false}]};
const track=battleScreenEffects(scene,sheet);
track.draw(6);
assert.match(bg.style.filter,/^brightness\(0.5\) grayscale\(0.5\) url/);
assert.match(units.style.filter,/^grayscale\(0.5\) url/);
assert.match(fx.style.filter,/^url/);
assert.equal(ui.style.filter,"");
assert.equal(svg.child.child.values,"0.5 0 0 0 0.5 0 0.5 0 0 0 0 0 0.5 0 0 0 0 0 1 0");
track.draw(2);
assert.ok(stage.children.every(el=>!el.style.filter));
track.draw(6);track.reset();assert.equal(svg,null);
assert.ok(stage.children.every(el=>!el.style.filter));
const world=layer(".v39-gacha-battle-world"),ground=layer("[data-layer]"),fighter=layer("button");
world.children=[ground,fighter];stage.children=[world,layer(".v39-gacha-battle-effects"),ui];
doc.documentElement.dataset.v39ScreenIntensity="0.5";
const weak=battleScreenEffects(scene,{...base,screenEffects:[dark,mono]});
weak.draw(6);
assert.equal(ground.style.filter,"brightness(0.75) grayscale(0.25)");
assert.equal(fighter.style.filter,"grayscale(0.25)");
weak.reset();
doc.documentElement.classList.contains=()=>true;
assert.equal(battleScreenEffects(scene,base),undefined);
assert.equal(battleScreenEffects(scene,{...base,screenEffects:[cue("flash"),cue("invert")]}),undefined);
doc.documentElement.dataset.v39ScreenIntensity="0";
assert.equal(battleScreenEffects(scene,sheet),undefined);
console.log("Screen effects, targeting, fades, reset and accessibility passed");
