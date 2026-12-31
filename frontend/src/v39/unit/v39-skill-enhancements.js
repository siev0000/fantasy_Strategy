import {hasAttackMethod} from "../../lib/v39-attack-methods.js";
import {escapeHtml} from "../../lib/escape-html.js";
import {grantValue} from "../../lib/v39-attack-grants.js";
import {preparationEffects} from "../../lib/v39-attack-preparation.js";
import {skillModifiers} from "./v39-skill-summary.js";

// 戦闘で条件を満たしたPだけを使う。常時の基礎能力補正は各技の強化に含めない。
function enhancementList(context,unit){
  const {skillRow:skill,passiveRows=[],passiveGrants=[]}=context;
  const entries=[];
  for(const passive of passiveRows){
    const row={...passive};
    const effects=[];
    const refs=[row.判定&&"判定:"+row.判定,row.追加威力&&"追加威力:"+row.追加威力].filter(Boolean);
    let scaled=false;
    for(const grant of passiveGrants){
      if(Number(row[grant.key])>0)delete row[grant.key];
      if(grant.source!==row.名前||grant.value<=0)continue;
      const group=skill.__attackGrants?.find(item=>item.key===grant.key);
      const power=group?.parts?group.parts.find(item=>item.source===grant.source)?.power:group?.power;
      const hit=power!=null&&power!==grant.value?`（1Hit ${grantValue(power)}）`:"";
      const stack=grant.stackPercent!=null?`（重複 ${grant.stackPercent}%）`:"";
      const base=(grant.flat||grant.damage)&&refs.length?`${grantValue(grant.base)} → `:"";
      if(base)scaled=true;
      effects.push(`${grant.key} ${base}${grantValue(grant.value)}${stack}${hit}`);
    }
    if(scaled)effects.push(...refs);
    const scoped=row.攻撃手段||row.条件系統||row.条件&&(skill.名前===row.条件||hasAttackMethod(skill,row.条件));
    const modifiers=skillModifiers(row,unit,{actionOnly:!scoped});
    if(skill.念動武装&&row.名前==="念動武装")effects.push("判定に精神の80%を使用");
    if(skill.無刀元&&row.名前==="無刀")effects.push("素手で攻撃");
    if(!effects.length&&!modifiers.some(effect=>!effect.negative))continue;
    for(const {label,value} of modifiers)effects.push(label+" "+value);
    entries.push([row.名前,effects.join("　")]);
  }
  for(const q of context.preparations??[]){
    const effects=preparationEffects(q,skill).map(({label,value})=>label+" "+value);
    entries.push(["Q　"+q.名前,effects.join("　")]);
  }
  return entries;
}

export function skillIconMarkup(icon,accent,name,context,unit){
  const entries=context?enhancementList(context,unit):[];
  const control=context?` role="button" tabindex="0" aria-haspopup="dialog" aria-label="${escapeHtml(name)}の強化一覧（${entries.length}件）" data-skill-enhancements="${escapeHtml(JSON.stringify(entries))}"`:"";
  const count=context?.preparations?.length??0;
  const badge=(entries.length>count?'<span class="skill-badge passive-boost" aria-hidden="true">＋</span>':"")
    +(count?`<span class="skill-badge preparation-boost" aria-hidden="true">+${count}</span>`:"");
  return `<span class="technique-icon ${accent}" data-attack-category="${escapeHtml(icon.category)}" title="${escapeHtml(icon.title)}${context?"・強化一覧":""}"${control}>${icon.markup}${badge}</span>`;
}

function openEnhancements(event){
  const icon=event.target.closest?.("[data-skill-enhancements]");
  if(!icon)return;
  if(event.type==="keydown"&&event.key!=="Enter"&&event.key!==" ")return;
  event.preventDefault();
  event.stopPropagation();
  if(event.repeat)return;
  const entries=JSON.parse(icon.dataset.skillEnhancements);
  const name=icon.closest(".technique-summary").querySelector(".technique-name").textContent;
  const dialog=document.createElement("dialog");
  dialog.className="v39-skill-enhancements";
  dialog.setAttribute("aria-label",name+"の強化一覧");
  dialog.innerHTML=`<form method="dialog"><h3>強化一覧</h3><button autofocus>閉じる</button></form>
    <strong>${escapeHtml(name)}</strong>
    ${entries.length?`<dl>${entries.map(([source,effects])=>
      `<dt>${escapeHtml(source)}</dt><dd>${escapeHtml(effects)}</dd>`).join("")}</dl>`
      :"<p>適用中の強化パッシブはありません。</p>"}`;
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
}

// 各画面のカード選択・技発動より先にアイコン操作だけを受け取る。
if(globalThis.document?.addEventListener){
  document.addEventListener("click",openEnhancements,true);
  document.addEventListener("keydown",openEnhancements,true);
}
