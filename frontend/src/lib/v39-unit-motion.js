const STORAGE_KEY = "v39-unit-motion-v1";

// Coordinates are fractions of a tile. Positive forward follows the attack direction.
const presets = {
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
  evade: {label:"跳んでかわす", poses:[[0,0,0],[.40,1,1],[.65,.8,.4],[1,0,0]]}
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
  melee:["近接武器","lunge","release","attacker",25,12,250],
  body:["肉体攻撃","windupStrike","release","attacker",20,8,260],
  charge:["突撃","charge","release","attacker",30,15,320],
  ranged:["射撃・投擲","wind","release","attacker",12,4,210],
  breath:["ブレス","step","release","attacker",13,3,240],
  magic:["魔法","rise","prepare","attacker",0,11,270],
  support:["回復・支援","crouch","prepare","attacker",0,7,220],
  chargeHit:["突撃が命中","shake","impact","target",12,0,280],
  hit:["被弾","stagger","impact","target",11,6,230],
  guard:["ガード","brace","impact","target",7,10,220],
  dodge:["回避","evade","impact","target",21,15,240]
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

export function getV39UnitMotion(action) {
  const fallback=defaults[action];
  if(!fallback)return null;
  const raw=settings()[action]??{};
  const motion={...fallback};
  if(Object.hasOwn(presets,raw.preset))motion.preset=raw.preset;
  if(Object.hasOwn(V39_UNIT_MOTION_PHASES,raw.phase))motion.phase=raw.phase;
  if(["attacker","target"].includes(raw.actor))motion.actor=raw.actor;
  for(const [key,{min,max}] of Object.entries(V39_UNIT_MOTION_FIELDS)){
    if(raw[key]!=null&&Number.isFinite(Number(raw[key])))motion[key]=Math.min(max,Math.max(min,Math.round(Number(raw[key]))));
  }
  return motion;
}

export function saveV39UnitMotion(action, values) {
  if(!Object.hasOwn(defaults,action))return false;
  saved={...settings(),[action]:values};
  try {globalThis.localStorage?.setItem(STORAGE_KEY,JSON.stringify(saved));return true;}
  catch {return false;}
}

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
  if(results.some(hit=>Number(hit?.guardAbsorbed)>0))return "guard";
  if(Number(entry?.total??entry?.damage)>0||entry?.hits?.some(hit=>Number(hit)>0))return "hit";
  if(Number(entry?.missCount)>0||results.some(hit=>hit?.hit===false))return "dodge";
  return "";
}

export function buildV39UnitMotionFrames(motion, vector, tileSize) {
  const forward=Math.hypot(vector.x,vector.y);
  const dx=forward?vector.x/forward:0,dy=forward?vector.y/forward:0;
  const distance=tileSize*motion.distance/100,height=tileSize*motion.height/100;
  return (presets[motion.preset]?.poses??[]).map(([offset,x,y,angle=0])=>({
    offset,x:x*distance*dx,y:x*distance*dy-y*height,angle:angle*(dx<0?-1:1)*motion.distance/25
  }));
}

export function v39UnitMotionReleaseDelay(action,motion,impactDelay) {
  if(motion.phase!=="release"||!["melee","body","charge"].includes(action))return 0;
  const peak=presets[motion.preset]?.poses.reduce((best,pose)=>Math.abs(pose[1])>Math.abs(best[1])?pose:best,[0,0])?.[0]??0;
  return Math.max(0,impactDelay-motion.duration*peak);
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
export function playV39DomUnitMotion(node,frames,duration) {
  if(!node?.animate||!frames.length||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)return null;
  stopV39DomUnitMotion(node);
  const animation=node.animate(frames.map(({offset,x,y,angle,easing})=>({
    offset,translate:`${x}px ${y}px`,rotate:`${angle}deg`,easing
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
  }});
  return {finished:done,cancel:finish};
}
