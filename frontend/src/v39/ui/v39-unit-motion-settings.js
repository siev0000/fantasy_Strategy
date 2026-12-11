import {skillData} from "../../lib/game-data-registry.js";
import {hasUnitMotion,unitMotionSnapshot,usesChargeTravel} from "../../lib/v39-unit-motion.js";
import { HEX_TILE_CONFIG } from "../../lib/phaser-map-panel-config.js";
import { buildV39ChargeTravelFrames, buildV39UnitMotionFrames, getV39UnitMotion, playV39DomUnitMotion,
  saveV39UnitMotion, stopV39DomUnitMotion, V39_UNIT_MOTION_ACTIONS, V39_UNIT_MOTION_FIELDS,
  V39_UNIT_MOTION_PHASES, V39_UNIT_MOTION_PRESETS } from "../../lib/v39-unit-motion.js";

const options=entries=>entries.map(([id,label])=>`<option value="${id}">${label}</option>`).join("");
export const v39UnitMotionSettingsMarkup=`
  <label class="v39-effect-setting-row">設定対象<select data-unit-motion-scope><option value="common">共通動作</option><option value="method">攻撃手段別</option><option value="skill">スキル別</option></select></label>
  <label class="v39-effect-setting-row" data-unit-motion-name-row hidden>対象名<input type="text" maxlength="200" data-unit-motion-name list="v39-motion-names" autocomplete="off"></label>
  <datalist data-unit-motion-names id="v39-motion-names"></datalist>
  <label class="v39-effect-setting-row">きっかけ<select data-unit-motion-action>${options(Object.entries(V39_UNIT_MOTION_ACTIONS))}</select></label>
  <div class="v39-effect-setting-row"><span data-unit-motion-status></span><button type="button" data-unit-motion-reset>設定を解除</button></div>
  <fieldset data-unit-motion-editor style="border:0;padding:0;margin:0;min-width:0;display:grid;gap:8px">
  <label class="v39-effect-setting-row">動く側<select data-unit-motion-value="actor"><option value="attacker">攻撃側</option><option value="target">受ける側</option></select></label>
  <label class="v39-effect-setting-row">動き<select data-unit-motion-value="preset">${options(V39_UNIT_MOTION_PRESETS.map(({id,label})=>[id,label]))}</select></label>
  <div data-unit-motion-steps></div>
  <button type="button" data-unit-motion-add>＋ 動きをつなぐ</button>
  <label><input type="checkbox" data-unit-motion-repeat> 攻撃回数分くり返す</label>
  <label><input type="checkbox" data-unit-motion-trail> 残像を表示する</label>
  <label class="v39-effect-setting-row" data-unit-motion-count-row hidden>プレビュー回数<input type="number" min="1" max="100" value="2" data-unit-motion-count></label>
  <label class="v39-effect-setting-row">タイミング<select data-unit-motion-value="phase">${options(Object.entries(V39_UNIT_MOTION_PHASES))}</select></label>
  ${Object.entries(V39_UNIT_MOTION_FIELDS).map(([key,{label,min,max,step}])=>`
    <label class="v39-effect-setting-row" data-unit-motion-field="${key}">
      <span>${label}</span><span class="v39-effect-gradient-height">
        <input type="range" data-unit-motion-slider="${key}" aria-label="${label}" min="${min}" max="${max}" step="${step}">
        <input type="number" data-unit-motion-value="${key}" aria-label="${label}の数値" min="${min}" max="${max}" step="${step}">
      </span>
    </label>`).join("")}
  </fieldset>
  <p class="v39-effect-settings-note">スキル別 → 攻撃手段別 → 共通動作の順に優先します。個別設定では「きっかけ」を動作のひな形に使います。動作時間は連結・繰り返しを含めた全体の長さです。</p>
  <p class="v39-effect-settings-note">変更はこのブラウザに保存されます。上の「再生」で動きと着弾を確認できます。</p>`;

const find=(panel,key)=>panel.querySelector("[data-unit-motion-"+key+"]");
const targetActions=new Set(["hit","chargeHit","guard","dodge","critical","defeat"]);
function selection(panel){
  const action=find(panel,"action").value;
  const scope=find(panel,"scope").value;
  const name=find(panel,"name").value.trim();
  return {action,scope,key:scope==="common"?action:name?scope+":"+name:""};
}
export function readMotionPreview(panel){
  const {action,key}=selection(panel);
  const motion=getV39UnitMotion(action,key);
  motion.count=Number(find(panel,"count").value)||1;
  return {action,motion};
}
function populate(panel){
  const {scope}=selection(panel);
  const input=find(panel,"name");
  input.value="";
  const list=find(panel,"names");
  list.replaceChildren();
  if(scope==="common")return;
  const names=new Set(scope==="method"?["角","牙","爪","尾","翼","針","肉体","素手","装甲","ブレス","吐息","魔法"]:[]);
  for(const row of skillData){
    if(row.行動!=="A")continue;
    const name=String((scope==="skill"?row.名前:row.攻撃手段)??"").trim();
    if(name)names.add(name);
  }
  for(const key of Object.keys(unitMotionSnapshot()))if(key.startsWith(scope+":"))names.add(key.slice(scope.length+1));
  for(const name of [...names].sort((a,b)=>a.localeCompare(b,"ja")))list.append(new Option(name,name));
}
export function refreshMotionControls(panel){
  const {action,key,scope}=selection(panel);
  const motion=getV39UnitMotion(action,key);
  find(panel,"name-row").hidden=scope==="common";
  find(panel,"name").placeholder=scope==="skill"?"スキル名を検索・入力":"攻撃手段を検索・入力";
  for(const option of find(panel,"action").options)option.disabled=scope!=="common"&&targetActions.has(option.value);
  find(panel,"editor").disabled=!key;
  find(panel,"reset").disabled=!key||!hasUnitMotion(key);
  find(panel,"status").textContent=!key?"対象を指定してください。":hasUnitMotion(key)?"個別設定済み":"共通設定を使用";
  for(const control of panel.querySelectorAll("[data-unit-motion-value],[data-unit-motion-slider]")){
    control.value=motion[control.dataset.unitMotionValue??control.dataset.unitMotionSlider];
  }
  const area=find(panel,"steps");
  area.replaceChildren();
  motion.sequence.forEach((id,i)=>{
    const row=document.createElement("div");
    row.className="v39-effect-setting-row";
    const select=find(panel,"value=preset").cloneNode(true);
    delete select.dataset.unitMotionValue;
    select.dataset.motionStep=i;
    select.setAttribute("aria-label",(i+2)+"番目の動き");
    select.value=id;
    const remove=document.createElement("button");
    remove.type="button";
    remove.dataset.removeStep=i;
    remove.textContent="削除";
    row.append(select,remove);
    area.append(row);
  });
  find(panel,"add").disabled=motion.sequence.length>=7||motion.preset==="none";
  find(panel,"repeat").checked=motion.repeat;
  find(panel,"trail").checked=motion.trail;
  for(const name of ["trailCount","trailOpacity","trailInterval"])find(panel,"field="+name).hidden=!motion.trail;
  find(panel,"count-row").hidden=!motion.repeat;
  for(const name of ["windup","rush"])find(panel,"field="+name).hidden=action!=="charge"||!usesChargeTravel(motion);
}

export function installV39UnitMotionControls(panel,stopPreview,report){
  const render=()=>refreshMotionControls(panel);
  function save(value){
    const {key}=selection(panel);
    if(!saveV39UnitMotion(key,value))report("ユニット動作を端末に保存できませんでした。",true);
    render();
  }
  render();
  panel.addEventListener("input",({target})=>{
    const key=target.dataset.unitMotionSlider;
    if(key)find(panel,"value="+key).value=target.value;
    if(target===find(panel,"name"))render();
  });
  panel.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button||button.disabled)return;
    stopPreview();
    const {action,key}=selection(panel);
    const motion=getV39UnitMotion(action,key);
    if(button===find(panel,"reset"))return save(null);
    if(button===find(panel,"add"))motion.sequence.push("recoil");
    else if(button.dataset.removeStep!==undefined)motion.sequence.splice(Number(button.dataset.removeStep),1);
    else return;
    save(motion);
  });
  panel.addEventListener("change",({target})=>{
    stopPreview();
    const {action,key,scope}=selection(panel);
    if(target===find(panel,"scope")){
      if(scope!=="common"&&targetActions.has(action))find(panel,"action").value="melee";
      populate(panel);
    }
    const current=getV39UnitMotion(action,key);
    const field=target.dataset.unitMotionValue??target.dataset.unitMotionSlider;
    if(field)current[field]=target.value===""?current[field]:target.value;
    else if(target.dataset.motionStep!==undefined)current.sequence[Number(target.dataset.motionStep)]=target.value;
    else if(target===find(panel,"repeat"))current.repeat=target.checked;
    else if(target===find(panel,"trail"))current.trail=target.checked;
    else return render();
    save(current);
  });
}

export function createV39UnitMotionPreview(stage,geometry,{action,motion},impactDelay){
  const attack=stage.querySelector("[data-preview-attacker] img");
  const target=stage.querySelector("[data-preview-target]:not([hidden]) img");
  const tileSize=HEX_TILE_CONFIG.width*geometry.zoom;
  const vector={x:geometry.target.x-geometry.attacker.x,y:geometry.target.y-geometry.attacker.y};

  const outcome=targetActions.has(action)?action:action==="charge"?"chargeHit":"hit";
  const impactMotion=targetActions.has(action)?motion:getV39UnitMotion(outcome);
  const previews=targetActions.has(action)?[motion]:[motion,impactMotion];
  let result;
  let impactPending;
  let impactShown=false;
  const playPhase=phase=>previews.filter(item=>item.phase===phase).map(item=>{
    const node=item.actor==="attacker"?attack:target;
    return playV39DomUnitMotion(node,buildV39UnitMotionFrames(item,vector,tileSize),item.duration,{preview:true,motion:item})?.finished.catch(()=>{});
  });
  const impact=()=>{
    if(impactShown)return;
    impactShown=true;
    playPhase("impact");
    if(!target)return;
    result=document.createElement("span");
    result.className="v39-unit-motion-preview-result";
    result.textContent=outcome==="critical"?"クリティカル":outcome==="defeat"?"撃破":outcome==="guard"?"ガード":outcome==="dodge"?"回避":"命中";
    result.style.left=`${geometry.target.x}px`;
    result.style.top=`${geometry.target.y-tileSize*.4}px`;
    stage.append(result);
    const animation=result.animate?.([{opacity:1},{opacity:0}],{duration:480});
    if(animation)animation.finished.catch(()=>{}).then(()=>result?.remove());
    else setTimeout(()=>result?.remove(),480);
  };
  const travelDistance=Math.hypot(vector.x,vector.y);
  const chargeTravel=action==="charge"&&usesChargeTravel(motion)&&travelDistance>0;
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
        const animation=playV39DomUnitMotion(attack,frames,total,{preview:true,motion});
        if(animation)await Promise.race([animation.finished.catch(()=>{}),new Promise(resolve=>setTimeout(resolve,travelTime))]);
      }
      await Promise.all(playPhase("prepare"));
    },
    release(){
      if(!chargeTravel)playPhase("release");
      impactPending=setTimeout(impact,impactDelay);
    },
    finish(){
      clearTimeout(impactPending);
      impact();
      playPhase("finish");
    },
    stop(){
      clearTimeout(impactPending);
      result?.remove();
      stopV39DomUnitMotion(attack);
      stopV39DomUnitMotion(target);
    }
  };
}
