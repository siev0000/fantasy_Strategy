// Run: node scripts/check-v39-unit-motion-special.mjs
import * as api from "../frontend/src/lib/v39-unit-motion.js";
function run(api){
const ids=["somersault","multiSpin","invertedHold","pendulum","pulse","hoverHold","verticalDrop","burrow","emerge","flicker","tremor","knockdownRecover"];
let assertions=0;
function check(ok,msg){assertions++;if(!ok)throw Error(msg);}
const {V39_UNIT_MOTION_PRESETS:presets,V39_UNIT_MOTION_ACTIONS:actions,getV39UnitMotion:get,buildV39UnitMotionFrames:build,validateUnitMotions:validate,usesChargeTravel,playV39DomUnitMotion:playDom,playV39PhaserUnitMotion:playPhaser}=api;
const baseMotion={...get("melee"),distance:35,height:25};
check(new Set(presets.map(p=>p.id)).size===presets.length,"duplicate preset IDs");
for(const preset of ids){
  check(presets.some(p=>p.id===preset),preset+" missing");
  const motion={...baseMotion,preset};
  validate({"skill:test":motion});
  check(!usesChargeTravel(motion),preset+" unexpected travel");
  for(const direction of [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:0}]){
    const f=build(motion,direction,100);
    check(f[0].offset===0&&f.at(-1).offset===1,preset+" endpoints");
    check(f.every((k,i)=>Object.values(k).every(Number.isFinite)&&k.x===0&&k.alpha>=0&&k.alpha<=1&&k.scale>0&&(!i||k.offset>=f[i-1].offset)),preset+" finite, monotonic, presentation-only axis");
    const last=f.at(-1);
    check(last.x===0&&last.y===0&&last.angle%360===0&&last.alpha===1&&last.scale===1,preset+" neutral endpoint");
    const chain=build({...motion,sequence:["step",preset,"recoil"],repeat:true,count:3},direction,100);
    check(chain[0].offset===0&&chain.at(-1).offset===1&&chain.every((k,i)=>Object.values(k).every(Number.isFinite)&&(!i||k.offset>=chain[i-1].offset)),preset+" chain");
    for(let i=1;i<chain.length;i++)if(chain[i].offset===chain[i-1].offset)check(chain[i].angle===0&&chain[i-1].angle%360===0,preset+" rotation reset");
  }
}
for(const preset of ["somersault","multiSpin","invertedHold"]){
  const m={...baseMotion,preset,sequence:["step"],repeat:true,count:2};
  const f=build(m,{x:1,y:0},100);
  check(f.some((k,i)=>i&&k.offset===f[i-1].offset&&k.angle===0&&f[i-1].angle>=360),preset+" complete-turn reset");
}
for(const preset of ["burrow","emerge"])check(build({...baseMotion,preset},{x:1,y:0},100).some(k=>k.alpha===0),preset+" concealment");
for(const preset of ["hoverHold","invertedHold"])check(build({...baseMotion,preset},{x:1,y:0},100).some((k,i,f)=>i&&k.y!==0&&k.y===f[i-1].y&&k.angle===f[i-1].angle),preset+" hold");
return assertions;
}
console.log("Special unit motion checks passed:",run(api));
