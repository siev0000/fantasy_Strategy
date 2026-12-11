const STORAGE_KEY = "v39-unit-motion-v1";

// Coordinates are fractions of a tile. Positive forward follows the attack direction.
const presets = {
  heavy:{label:"大きく振りかぶる",poses:[[0,0,0],[.47,-.6,1,-36],[.57,-.6,1,-36],[.74,1,-.3,22],[1,0,0]]},
  thrust:{label:"真っ直ぐ突き出す",poses:[[0,0,0],[.36,-.25,0],[.48,1,0],[.63,1,0],[1,0,0]]},
  flurry:{label:"連続で踏み込む",poses:[[0,0,0],[.2,.75,.2],[.34,.1,0],[.5,.9,.2],[.64,.2,0],[.78,1,.2],[1,0,0]]},
  slam:{label:"飛び上がって叩きつける",poses:[[0,0,0],[.14,0,-.3],[.46,.45,1.8,-18],[.65,1,-.25,20],[.76,1,0],[1,0,0]]},
  spin:{label:"回転する",poses:[[0,0,0],[.25,.5,.4,90],[.5,1,.6,180],[.75,.5,.4,270],[1,0,0,360]]},
  kickback:{label:"反動で後退",poses:[[0,0,0],[.16,.25,0,5],[.28,-1,.35,-16],[1,0,0]]},
  float:{label:"浮遊する",poses:[[0,0,0],[.3,0,1],[.55,0,.7],[.75,0,1],[1,0,0]]},
  gather:{label:"力を溜めて解放",poses:[[0,0,0],[.55,-.35,-.5,0,.82],[.7,.5,1,0,1.24],[1,0,0]]},
  blink:{label:"瞬間移動",poses:[[0,0,0],[.15,0,0,0,.7,0],[.28,1,0,0,.7,0],[.36,1,0],[.68,1,0],[.77,1,0,0,.7,0],[.87,0,0,0,.7,0],[1,0,0]]},
  duck:{label:"身をかがめる",poses:[[0,0,0],[.24,0,-.7,8,.88],[.7,0,-.7,8,.88],[1,0,0]]},
  sidestep:{label:"横にかわす",poses:[[0,0,0],[.24,1,0,-14],[.52,1,0,-14],[1,0,0]]},
  launch:{label:"吹き飛ぶ",poses:[[0,0,0],[.26,1.35,1.45,30],[.52,1.7,0,16],[.66,1.6,.35,10],[1,0,0]]},
  pop:{label:"跳ね上がる",poses:[[0,0,0],[.32,0,1.7],[.65,0,0],[.8,0,.35],[1,0,0]]},
  fall:{label:"崩れ落ちる",poses:[[0,0,0],[.35,.2,.3,14],[.8,.5,-.7,85,.85],[1,.5,-.7,90,.7,0]]},
  grow:{label:"拡大して戻る",poses:[[0,0,0],[.45,0,.45,0,1.35],[1,0,0]]},
  vanish:{label:"縮小して消える",poses:[[0,0,0],[.2,0,.4,0,1.06],[1,0,0,0,.05,0]]},
  bob:{label:"ゆっくり上下する",poses:[[0,0,0],[.25,0,.35],[.5,0,0],[.75,0,-.35],[1,0,0]]},
  none: {label:"なし", poses:[]},
  lunge: {label:"飛びかかる", poses:[[0,0,0],[.2,-.12,.25],[.55,1,1],[1,0,0]]},
  step: {label:"踏み込む", poses:[[0,0,0],[.6,1,0],[1,0,0]]},
  rise: {label:"伸び上がる", poses:[[0,0,0],[.45,0,1],[.65,0,1],[1,0,0]]},
  wind: {label:"引いて構える", poses:[[0,0,0],[.55,-1,.25],[.72,-1,.25],[1,0,0]]},
  recoil: {label:"後退する", poses:[[0,0,0],[.23,-1,.3],[1,0,0]]},
  windupStrike: {label:"ひねって打つ", poses:[[0,0,0,0],[.30,-.3,.25,-12],[.62,1,.1,14],[1,0,0,0]]},
  charge: {label:"低く構えて突進", poses:[[0,0,0],[.35,-.15,-1],[.66,1,-.35],[1,0,0]]},
  crouch: {label:"沈み込む", poses:[[0,0,0],[.42,0,-1],[.68,0,-1],[1,0,0]]},
  stagger: {label:"のけぞる", poses:[[0,0,0,0],[.26,1,.4,12],[.55,.65,.25,8],[1,0,0,0]]},
  shake: {label:"揺れる", poses:[[0,0,0],[.18,.9,0],[.36,-.7,0],[.54,.5,0],[.72,-.25,0],[1,0,0]]},
  brace: {label:"踏ん張る", poses:[[0,0,0],[.25,.16,-1],[.6,.12,-.65],[1,0,0]]},
  evade: {label:"跳んでかわす", poses:[[0,0,0],[.40,1,1],[.65,.8,.4],[1,0,0]]},
  // Special presentation only: no forward travel, no changes to battle coordinates.
  somersault:{label:"宙返り",poses:[[0,0,0],[.12,0,-.25],[.3,0,.9,90],[.5,0,1.5,180],[.72,0,.8,270],[.92,0,0,360],[1,0,0,360]]},
  multiSpin:{label:"連続回転",poses:[[0,0,0],[.25,0,0,180],[.5,0,0,360],[.75,0,0,540],[1,0,0,720]]},
  invertedHold:{label:"反転静止",poses:[[0,0,0],[.28,0,.5,180],[.65,0,.5,180],[.9,0,0,360],[1,0,0,360]]},
  pendulum:{label:"振り子",poses:[[0,0,0],[.2,0,0,-30],[.45,0,0,30],[.68,0,0,-18],[.85,0,0,8],[1,0,0]]},
  pulse:{label:"脈動",poses:[[0,0,0],[.2,0,0,0,1.18],[.36,0,0,0,.94],[.58,0,0,0,1.18],[.75,0,0,0,.94],[1,0,0]]},
  hoverHold:{label:"空中静止",poses:[[0,0,0],[.24,0,1.4],[.72,0,1.4],[1,0,0]]},
  verticalDrop:{label:"垂直落下",poses:[[0,0,0],[.14,0,-.2],[.43,0,1.8],[.63,0,1.8],[.76,0,0],[.84,0,-.2,0,.92],[1,0,0]]},
  burrow:{label:"地中潜行",poses:[[0,0,0],[.23,0,-.5,0,.85,.7],[.42,0,-1,0,.65,0],[.68,0,-1,0,.65,0],[.88,0,-.3,0,.88,.8],[1,0,0]]},
  emerge:{label:"地中から出現",poses:[[0,0,0],[.16,0,-1,0,.7,0],[.33,0,-1,0,.7,0],[.55,0,1.4,0,1.05,1],[.78,0,0],[1,0,0]]},
  flicker:{label:"明滅",poses:[[0,0,0],[.2,0,0,0,1,.35],[.4,0,0],[.6,0,0,0,1,.35],[.8,0,0],[1,0,0]]},
  tremor:{label:"痙攣",poses:[[0,0,0],[.1,0,.08,6],[.2,0,-.08,-5],[.3,0,.06,5],[.4,0,-.06,-4],[.5,0,.04,4],[.6,0,-.04,-3],[.7,0,.02,2],[.8,0,-.02,-1],[1,0,0]]},
  knockdownRecover:{label:"転倒・復帰",poses:[[0,0,0],[.22,0,-.5,85],[.38,0,-.55,90],[.65,0,-.55,90],[.88,0,0,0],[1,0,0]]}
};

export const V39_UNIT_MOTION_PRESETS=Object.entries(presets).map(([id,{label}])=>({id,label}));
export const V39_UNIT_MOTION_PHASES={
  prepare:"発動前", release:"発動時", impact:"命中・結果表示時", finish:"終了時"
};
export const V39_UNIT_MOTION_FIELDS={
  distance:{label:"移動距離（マスの%）",min:0,max:100,step:1},
  height:{label:"跳ね・沈み（マスの%）",min:0,max:100,step:1},
  duration:{label:"動作時間（ms）",min:50,max:900,step:10},
  windup:{label:"突撃の構え（ms）",min:0,max:500,step:10},
  rush:{label:"突撃の移動時間（ms）",min:80,max:900,step:10}
};
const definitions={
  melee:["近接武器","lunge","release","attacker",35,21,310],
  body:["肉体攻撃","windupStrike","release","attacker",28,13,310],
  charge:["突撃","charge","release","attacker",30,15,320],
  ranged:["射撃・投擲","wind","release","attacker",12,4,210],
  breath:["ブレス","step","release","attacker",13,3,240],
  magic:["魔法","rise","prepare","attacker",0,11,270],
  support:["回復・支援","crouch","prepare","attacker",0,7,220],
  chargeHit:["突撃が命中","shake","impact","target",12,0,280],
  critical:["クリティカル被弾","launch","impact","target",28,15,400],
  defeat:["撃破された時","fall","impact","target",15,15,440],
  hit:["被弾","stagger","impact","target",18,9,270],
  guard:["ガード","brace","impact","target",12,17,260],
  dodge:["回避","evade","impact","target",31,21,285]
};
export const V39_UNIT_MOTION_ACTIONS=Object.fromEntries(Object.entries(definitions).map(([id,[label]])=>[id,label]));
const defaults=Object.fromEntries(Object.entries(definitions).map(([id,[,preset,phase,actor,distance,height,duration]])=>[
  id,{preset,phase,actor,distance,height,duration,windup:120,rush:220}
]));
const bodyMethods=new Set(["角","牙","爪","尾","翼","針","肉体","素手","装甲"]);
let saved;
function settings() {
  if(saved)return saved;
  try {saved=JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY)??"{}")??{};}
  catch {saved={};}
  return saved;
}

const validKey=key=>Object.hasOwn(defaults,key)||/^(skill|method):.{1,200}$/u.test(key);
const validPreset=id=>typeof id==="string"&&Object.hasOwn(presets,id);
export function getV39UnitMotion(action,key=action) {
  const fallback=defaults[action];
  if(!fallback)return null;
  const raw=settings()[key]??settings()[action]??{};
  const motion={...fallback};
  if(Object.hasOwn(presets,raw.preset))motion.preset=raw.preset;
  if(Object.hasOwn(V39_UNIT_MOTION_PHASES,raw.phase))motion.phase=raw.phase;
  if(["attacker","target"].includes(raw.actor))motion.actor=raw.actor;
  for(const [key,{min,max}] of Object.entries(V39_UNIT_MOTION_FIELDS)){
    if(raw[key]!=null&&Number.isFinite(Number(raw[key])))motion[key]=Math.min(max,Math.max(min,Math.round(Number(raw[key]))));
  }
  motion.sequence=Array.isArray(raw.sequence)?raw.sequence.filter(validPreset).slice(0,7):[];
  motion.repeat=raw.repeat===true;
  return motion;
}

function persist(next){
  try {globalThis.localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}
  catch {return false;}
  saved=next;
  return true;
}

export function saveV39UnitMotion(key,values){
  if(!validKey(key))return false;
  const next={...settings()};
  if(values===null)delete next[key];
  else next[key]=values;
  return persist(next);
}

export const unitMotionSnapshot=()=>structuredClone(settings());
export const hasUnitMotion=key=>Object.hasOwn(settings(),key);

export function validateUnitMotions(data){
  if(!data||typeof data!=="object"||Array.isArray(data))throw Error("ユニット動作の形式が不正です。");
  for(const [key,value] of Object.entries(data)){
    if(!validKey(key)||!validPreset(value?.preset)||
      (value.sequence!==undefined&&(!Array.isArray(value.sequence)||value.sequence.length>7||!value.sequence.every(validPreset)))){
      throw Error("ユニット動作を確認してください。"+key);
    }
  }
}

export function importUnitMotions(data){
  validateUnitMotions(data);
  if(!persist({...settings(),...data}))throw Error("ユニット動作を保存できませんでした。");
}

export function attackUnitMotion(action,row,count=1){
  const skill="skill:"+String(row?.名前??"").trim();
  const method="method:"+String(row?.攻撃手段??"").trim();
  const motion=getV39UnitMotion(action,hasUnitMotion(skill)?skill:hasUnitMotion(method)?method:action);
  if(motion)motion.count=count;
  return motion;
}

export const usesChargeTravel=m=>m?.preset==="charge"&&m.actor==="attacker"&&m.phase==="release"&&!m.sequence.length&&!m.repeat;

export function resolveV39AttackMotionAction(row, {charge=false,ranged=false,magic=false,support=false}={}) {
  const method=String(row?.攻撃手段??"").trim();
  if(charge||String(row?.名前??"").includes("突撃"))return "charge";
  if(support)return "support";
  if(/吐息|ブレス/.test(method))return "breath";
  if(magic||method==="魔法")return "magic";
  if(bodyMethods.has(method)||row?.身体武器===true)return "body";
  return ranged?"ranged":"melee";
}

export function resolveV39ReactionMotionAction(entry) {
  const results=Array.isArray(entry?.hitResults)?entry.hitResults:[];
  if(entry?.beforeHp>0&&entry.afterHp<=0)return "defeat";
  if((entry?.criticalCount>0||results.some(hit=>hit.critical))&&Number(entry?.total??entry?.damage)>0)return "critical";
  if(results.some(hit=>Number(hit?.guardAbsorbed)>0))return "guard";
  if(Number(entry?.total??entry?.damage)>0||entry?.hits?.some(hit=>Number(hit)>0))return "hit";
  if(Number(entry?.missCount)>0||results.some(hit=>hit?.hit===false))return "dodge";
  return "";
}

export function buildV39UnitMotionFrames(motion, vector, tileSize) {
  const forward=Math.hypot(vector.x,vector.y);
  const dx=forward?vector.x/forward:0,dy=forward?vector.y/forward:0;
  const distance=tileSize*motion.distance/100,height=tileSize*motion.height/100;
  const steps=[motion.preset,...(motion.sequence??[])].filter(id=>validPreset(id)&&id!=="none");
  const repeats=motion.repeat?Math.max(1,Math.min(100,Math.trunc(motion.count)||1)):1;
  const length=steps.length*repeats;
  const frames=[];
  for(let i=0;i<length;i++){
    const id=steps[i%steps.length];
    const poses=presets[id].poses;
    for(const [t,x,y,angle=0,scale=1,alpha=1] of poses){
      if(i&&t===0){
        if(["spin","somersault","multiSpin","invertedHold"].includes(steps[(i-1)%steps.length]))frames.push({offset:i/length,x:0,y:0,angle:0,scale:1,alpha:1});
        continue;
      }
      const reset=i<length-1&&t===1;
      const rotation=angle*(dx<0?-1:1)*(["windupStrike","stagger"].includes(id)?motion.distance/25:1);
      frames.push({offset:(i+t)/length,x:reset?0:x*distance*dx,y:reset?0:x*distance*dy-y*height,
        angle:reset&&id==="fall"?0:rotation,scale:reset?1:scale,alpha:reset?1:alpha});
    }
  }
  return frames;
}

export function buildV39ChargeTravelFrames(offsets,motion,tileSize) {
  const total=motion.windup+motion.rush;
  const start=offsets[0]*tileSize;
  return [
    {offset:0,x:start,y:0,angle:0},
    {offset:motion.windup/total,x:start,y:tileSize*motion.height/100,angle:0,easing:"cubic-bezier(.72,0,.75,1)"},
    ...offsets.slice(1).map((delta,index)=>({
      offset:(motion.windup+motion.rush*(index+1)/(offsets.length-1))/total,x:delta*tileSize,y:0,angle:0
    }))
  ];
}

const playingDom=new WeakMap();
export function stopV39DomUnitMotion(node) {
  if(node)playingDom.get(node)?.cancel();
}
export function playV39DomUnitMotion(node,frames,duration,{preview=false}={}) {
  if(!node?.animate||!frames.length||(!preview&&globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches))return null;
  stopV39DomUnitMotion(node);
  const animation=node.animate(frames.map(({offset,x,y,angle,easing,scale=1,alpha=1})=>({
    offset,translate:`${x}px ${y}px`,rotate:`${angle}deg`,scale:String(scale),opacity:alpha,easing
  })),{duration});
  playingDom.set(node,animation);
  animation.finished.catch(()=>{}).finally(()=>{if(playingDom.get(node)===animation)playingDom.delete(node);});
  return animation;
}

const playingPhaser=new WeakMap();
export function playV39PhaserUnitMotion(marker,frames,duration) {
  const node=marker?.list?.find(child=>child.type==="Image"||child.type==="Sprite")??marker;
  const scene=node?.scene;
  if(!scene?.tweens||!frames.length||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)return null;
  playingPhaser.get(node)?.();
  const x=node.x,y=node.y,angle=node.angle;
  const {scaleX,scaleY,alpha}=node;
  let tween,settle;
  const done=new Promise(resolve=>{settle=resolve;});
  const finish=()=>{
    if(playingPhaser.get(node)!==finish)return;
    playingPhaser.delete(node);
    scene.events?.off("sleep",finish);
    scene.events?.off("shutdown",finish);
    node.off?.("destroy",finish);
    tween?.stop();
    if(node.scene){
      node.setPosition(x,y);
      node.setAngle(angle);
      node.setScale(scaleX,scaleY);
      node.setAlpha(alpha);
    }
    settle();
  };
  playingPhaser.set(node,finish);
  scene.events?.once("sleep",finish);
  scene.events?.once("shutdown",finish);
  node.once?.("destroy",finish);
  tween=scene.tweens.addCounter({from:0,to:1,duration,onComplete:finish,onStop:finish,onUpdate(active){
    if(!node.scene){finish();return;}
    const progress=active.getValue();
    const index=frames.findIndex(frame=>frame.offset>=progress);
    if(index<1)return;
    const from=frames[index-1],to=frames[index];
    const ratio=(progress-from.offset)/(to.offset-from.offset);
    node.setPosition(x+from.x+(to.x-from.x)*ratio,y+from.y+(to.y-from.y)*ratio);
    node.setAngle(angle+from.angle+(to.angle-from.angle)*ratio);
    const scale=from.scale+(to.scale-from.scale)*ratio;
    node.setScale(scaleX*scale,scaleY*scale);
    node.setAlpha(alpha*(from.alpha+(to.alpha-from.alpha)*ratio));
  }});
  return {finished:done,cancel:finish};
}
