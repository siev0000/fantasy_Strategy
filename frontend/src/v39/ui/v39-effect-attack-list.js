import { getV39AttackCountEffect,setV39AttackCountEffect,v39AttackEffectMethod } from "../../lib/v39-attack-count-effect-settings.js";
import { getV39EffectSettingsCatalog,isV39EffectSettingsTarget } from "../../lib/v39-effect-settings.js";
import { openEffectImagePicker } from "./v39-effect-image-picker.js";
import { skillData } from "../../lib/game-data-registry.js";
import { isV39SupportSkill } from "../../lib/v39-combat-engine.js";
import { resolveV39AttackPreview } from "../combat/v39-effect-player.js";
import { setV39EffectAttackPreview,setV39EffectPreviewSpeed } from "./v39-effect-settings.js";

let groups;
function attackGroups() {
  if(groups)return groups;
  groups=new Map();
  const seen=new Set();
  for(const row of skillData){
    const name=String(row.名前??"").trim();
    const method=String(row.攻撃手段??"").trim();
    if(!name||row.行動!=="A"||!method||method==="魔法"||isV39SupportSkill(row,{}))continue;
    const group=v39AttackEffectMethod(method);
    const key=String(row.ID??"").trim()||JSON.stringify([group,name,row.系統,row.Lv,row.判定,row.攻撃回数,row.アニメ]);
    if(seen.has(key))continue;
    seen.add(key);
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push({key,name,row});
  }
  for(const entries of groups.values())entries.sort((a,b)=>a.name.localeCompare(b.name,"ja"));
  return groups;
}

const targetMethods=["ブレス","爪","牙","尾"];
let selectedMethod="";
let selectedSkill="";
const element=id=>document.getElementById("v39-effect-attack-"+id);
const readCount=()=>Number(element("count").value);
const validCount=count=>Number.isSafeInteger(count)&&count>=1;
function changeCountEffect(method,count,name,onChange){
  if(!setV39AttackCountEffect(method,count,name)){
    document.getElementById("v39-effect-settings-status").textContent="攻撃回数別の設定を端末に保存できませんでした。";
    return;
  }
  onChange();
}
export function installV39EffectAttackList(toolbar,before,onChange) {
  if(document.getElementById("v39-effect-attack-selectors"))return;
  const group=document.createElement("div");
  group.id="v39-effect-attack-selectors";
  group.hidden=true;
  group.innerHTML=`
    <select id="v39-effect-attack-method" aria-label="攻撃手段"></select>
    <div id="v39-effect-attack-navigation">
      <button type="button" id="v39-effect-attack-prev" aria-label="前の技" disabled>‹</button>
      <select id="v39-effect-attack-skill" aria-label="攻撃スキル"></select>
      <button type="button" id="v39-effect-attack-next" aria-label="次の技" disabled>›</button>
    </div>
    <output id="v39-effect-attack-result"></output>`;
  group.firstElementChild.addEventListener("change",event=>{
    selectedMethod=event.target.value;
    selectedSkill="";
    element("count").value="";
    onChange();
  });
  const skillSelect=group.querySelector("#v39-effect-attack-skill");
  for(const [id,step] of [["prev",-1],["next",1]]){
    group.querySelector(`#v39-effect-attack-${id}`).addEventListener("click",()=>{
      const next=skillSelect.selectedIndex+step;
      if(next<0||next>=skillSelect.options.length)return;
      skillSelect.selectedIndex=next;
      skillSelect.dispatchEvent(new Event("change",{bubbles:true}));
    });
  }
  skillSelect.addEventListener("change",event=>{
    selectedSkill=event.target.value;
    element("count").value="";
    onChange();
  });
  toolbar.insertBefore(group,before);
  element("count").addEventListener("change",()=>{
    if(!validCount(readCount()))element("count").value="";
    onChange();
  });
  const picker=element("count-picker");
  picker.addEventListener("click",()=>{
    const count=readCount(),method=selectedMethod;
    if(!method||!validCount(count))return;
    openEffectImagePicker({
      catalog:getV39EffectSettingsCatalog(),
      selected:getV39AttackCountEffect(method,count),
      returnFocus:picker,
      onSelect:name=>{
        if(isV39EffectSettingsTarget(name))changeCountEffect(method,count,name,onChange);
      }
    });
  });
  element("count-reset").addEventListener("click",()=>{
    const count=readCount();
    if(validCount(count))changeCountEffect(selectedMethod,count,"",onChange);
  });
}

export function activateV39EffectAttackList() {
  const methods=attackGroups();
  const methodSelect=document.getElementById("v39-effect-attack-method");
  const skillSelect=document.getElementById("v39-effect-attack-skill");
  const result=document.getElementById("v39-effect-attack-result");
  const methodNames=[...methods.keys()].sort((a,b)=>a.localeCompare(b,"ja"));
  const methodOrder=[...targetMethods.filter(name=>methods.has(name)),...methodNames.filter(name=>!targetMethods.includes(name))];
  if(!methods.has(selectedMethod))selectedMethod=methodOrder[0]??"";
  methodSelect.replaceChildren(...methodOrder.map(name=>new Option(name,name)));
  methodSelect.value=selectedMethod;

  const attacks=methods.get(selectedMethod)??[];
  const counts=new Map();
  for(const {name} of attacks)counts.set(name,(counts.get(name)??0)+1);
  if(!attacks.some(({key})=>key===selectedSkill))selectedSkill=attacks[0]?.key??"";
  skillSelect.replaceChildren(...attacks.map(({key,name,row})=>{
    const suffix=counts.get(name)>1?`（${[row.系統,row.Lv==null?"":`Lv${row.Lv}`,row.判定,row.ID].filter(Boolean).join("・")}）`:"";
    return new Option(name+suffix,key);
  }));
  skillSelect.value=selectedSkill;
  skillSelect.disabled=!attacks.length;
  const selectedIndex=skillSelect.selectedIndex;
  document.getElementById("v39-effect-attack-prev").disabled=selectedIndex<=0;
  document.getElementById("v39-effect-attack-next").disabled=selectedIndex<0||selectedIndex>=attacks.length-1;

  const skill=attacks.find(({key})=>key===selectedSkill);
  const countInput=element("count");
  if(!validCount(readCount()))countInput.value=String(Math.max(1,Math.floor(Number(skill?.row.攻撃回数)||1)));
  const count=readCount();
  const chosen=getV39AttackCountEffect(selectedMethod,count);
  const registered=isV39EffectSettingsTarget(chosen);
  countInput.disabled=!selectedMethod;
  element("count-picker").disabled=!selectedMethod;
  element("count-reset").disabled=!chosen;
  element("count-image").textContent=registered?chosen:chosen?`自動（保存済みの画像「${chosen}」が見つかりません）`:"自動";
  const preview=skill&&resolveV39AttackPreview(skill.row,count);
  element("count-note").textContent=preview?.effect.dedicated
    ? "選択中の技は専用素材を使用します。共通画像はほかの対応する技に適用されます。"
    : "同じ攻撃手段・回数の技に適用します。";
  setV39EffectAttackPreview(preview?{...preview,name:skill.name}:{descriptor:null,name:"攻撃一覧"});
  result.textContent=preview
    ? `${preview.effect.attackClips?.map(clip=>clip.effectName).join(" ＋ ")||preview.effect.effectName}${preview.attackCount>1?` · ${preview.attackCount}回攻撃`:""}`
    : "再生できる攻撃がありません。";
  if(preview&&skill.row.攻撃手段==="武器"&&!skill.row.装備元)result.textContent+=" · 装備なしの基準";
  result.title=result.textContent;
  if(preview)setV39EffectPreviewSpeed(preview.effect.settings?.playbackSpeedPercent,preview.effect.settings?.damageMomentPercent);
  return !!preview;
}
