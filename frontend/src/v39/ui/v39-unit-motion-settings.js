import { HEX_TILE_CONFIG } from "../../lib/phaser-map-panel-config.js";
import { buildV39ChargeTravelFrames, buildV39UnitMotionFrames, getV39UnitMotion, playV39DomUnitMotion,
  saveV39UnitMotion, stopV39DomUnitMotion, V39_UNIT_MOTION_ACTIONS, V39_UNIT_MOTION_FIELDS,
  V39_UNIT_MOTION_PHASES, V39_UNIT_MOTION_PRESETS, v39UnitMotionReleaseDelay } from "../../lib/v39-unit-motion.js";

const options=entries=>entries.map(([id,label])=>`<option value="${id}">${label}</option>`).join("");
export const v39UnitMotionSettingsMarkup=`
  <label class="v39-effect-setting-row">きっかけ<select data-unit-motion-action>${options(Object.entries(V39_UNIT_MOTION_ACTIONS))}</select></label>
  <label class="v39-effect-setting-row">動く側<select data-unit-motion-value="actor"><option value="attacker">攻撃側</option><option value="target">受ける側</option></select></label>
  <label class="v39-effect-setting-row">動き<select data-unit-motion-value="preset">${options(V39_UNIT_MOTION_PRESETS.map(({id,label})=>[id,label]))}</select></label>
  <label class="v39-effect-setting-row">タイミング<select data-unit-motion-value="phase">${options(Object.entries(V39_UNIT_MOTION_PHASES))}</select></label>
  ${Object.entries(V39_UNIT_MOTION_FIELDS).map(([key,{label,min,max,step}])=>`
    <label class="v39-effect-setting-row" data-unit-motion-field="${key}">
      <span>${label}</span><span class="v39-effect-gradient-height">
        <input type="range" data-unit-motion-slider="${key}" aria-label="${label}" min="${min}" max="${max}" step="${step}">
        <input type="number" data-unit-motion-value="${key}" aria-label="${label}の数値" min="${min}" max="${max}" step="${step}">
      </span>
    </label>`).join("")}
  <p class="v39-effect-settings-note">変更はこのブラウザに保存されます。上の「再生」で動きと着弾を確認できます。</p>`;

function renderControls(panel){
  const action=panel.querySelector("[data-unit-motion-action]").value;
  const motion=getV39UnitMotion(action);
  for(const control of panel.querySelectorAll("[data-unit-motion-value],[data-unit-motion-slider]")){
    control.value=motion[control.dataset.unitMotionValue??control.dataset.unitMotionSlider];
  }
  const chargeTravel=action==="charge"&&motion.preset==="charge"&&motion.actor==="attacker"&&motion.phase==="release";
  for(const key of ["windup","rush"])panel.querySelector(`[data-unit-motion-field="${key}"]`).hidden=!chargeTravel;
}

export function installV39UnitMotionControls(panel,stopPreview,report){
  renderControls(panel);
  panel.addEventListener("input",({target})=>{
    const key=target.dataset.unitMotionSlider;
    if(key)panel.querySelector(`[data-unit-motion-value="${key}"]`).value=target.value;
  });
  panel.addEventListener("change",({target})=>{
    stopPreview();
    if(target.matches("[data-unit-motion-value],[data-unit-motion-slider]")){
      const action=panel.querySelector("[data-unit-motion-action]").value;
      const current=getV39UnitMotion(action);
      const key=target.dataset.unitMotionValue??target.dataset.unitMotionSlider;
      if(!saveV39UnitMotion(action,{...current,[key]:target.value===""?current[key]:target.value})){
        report("ユニット動作を端末に保存できませんでした。",true);
      }
    }
    renderControls(panel);
  });
}

const targetActions=new Set(["hit","chargeHit","guard","dodge"]);
export function createV39UnitMotionPreview(stage,geometry,action,impactDelay){
  const attack=stage.querySelector("[data-preview-attacker] img");
  const target=stage.querySelector("[data-preview-target]:not([hidden]) img");
  const tileSize=HEX_TILE_CONFIG.width*geometry.zoom;
  const vector={x:geometry.target.x-geometry.attacker.x,y:geometry.target.y-geometry.attacker.y};
  const motion=getV39UnitMotion(action);
  const outcome=targetActions.has(action)?action:action==="charge"?"chargeHit":"hit";
  const impactMotion=getV39UnitMotion(outcome);
  const previews=targetActions.has(action)?[motion]:[motion,impactMotion];
  let result;
  let releasePending;
  let impactPending;
  let impactShown=false;
  const playPhase=phase=>previews.filter(item=>item.phase===phase).map(item=>{
    const node=item.actor==="attacker"?attack:target;
    return playV39DomUnitMotion(node,buildV39UnitMotionFrames(item,vector,tileSize),item.duration)?.finished.catch(()=>{});
  });
  const impact=()=>{
    if(impactShown)return;
    impactShown=true;
    playPhase("impact");
    if(!target)return;
    result=document.createElement("span");
    result.className="v39-unit-motion-preview-result";
    result.textContent=outcome==="guard"?"ガード":outcome==="dodge"?"回避":"命中";
    result.style.left=`${geometry.target.x}px`;
    result.style.top=`${geometry.target.y-tileSize*.4}px`;
    stage.append(result);
    const animation=result.animate?.([{opacity:1},{opacity:0}],{duration:480});
    if(animation)animation.finished.catch(()=>{}).then(()=>result?.remove());
    else setTimeout(()=>result?.remove(),480);
  };
  const travelDistance=Math.hypot(vector.x,vector.y);
  const chargeTravel=action==="charge"&&motion.preset==="charge"&&motion.actor==="attacker"&&motion.phase==="release"&&travelDistance>0;
  if(chargeTravel)impactDelay=0;
  return {
    async prepare(){
      if(chargeTravel){
        const travelTime=motion.windup+motion.rush;
        const total=travelTime+impactDelay+motion.duration;
        const travel=buildV39ChargeTravelFrames([-travelDistance*.8/tileSize,0],motion,tileSize);
        const frames=travel.map(({x,y,...frame})=>{
          const fraction=.8+x/travelDistance;
          return {...frame,offset:frame.offset*travelTime/total,x:vector.x*fraction,y:y+vector.y*fraction};
        });
        frames.push({...frames.at(-1),offset:(travelTime+impactDelay)/total},{offset:1,x:0,y:0,angle:0});
        const animation=playV39DomUnitMotion(attack,frames,total);
        if(animation)await Promise.race([animation.finished.catch(()=>{}),new Promise(resolve=>setTimeout(resolve,travelTime))]);
      }
      await Promise.all(playPhase("prepare"));
    },
    release(){
      const delay=targetActions.has(action)?0:v39UnitMotionReleaseDelay(action,motion,impactDelay);
      releasePending=setTimeout(()=>{if(!chargeTravel)playPhase("release");},delay);
      impactPending=setTimeout(impact,impactDelay);
    },
    finish(){
      clearTimeout(releasePending);
      clearTimeout(impactPending);
      impact();
      playPhase("finish");
    },
    stop(){
      clearTimeout(releasePending);
      clearTimeout(impactPending);
      result?.remove();
      stopV39DomUnitMotion(attack);
      stopV39DomUnitMotion(target);
    }
  };
}
