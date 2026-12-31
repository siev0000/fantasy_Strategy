import {getV39GachaEnabledBoxTiers} from "../../lib/v39-gacha-tier-lineup.js";
import {compareV39SummonCandidates} from "./v39-monster-order.js";
import {escapeHtml} from "../../lib/escape-html.js";
import {getV39GachaTierTicketBox,getV39GachaTierTicketLineup} from "../../lib/v39-gacha-tier-tickets.js";
import {renderV39CompactHeader,renderV39TwoPanes} from "./v39-screen-layout.js";

// A listed slot may still lack an eligible normal candidate.
export const v39GachaTicketGroups=[
  {id:"standard",label:"通常"},
  {id:"animals",label:"動物（古代種含む）"},
  {id:"insects",label:"蟲"},
  {id:"mythic",label:"魔獣・魔蟲・聖獣・聖蟲"},
  {id:"spirits",label:"精霊"},
  {id:"angels",label:"天使"},
  {id:"demons",label:"悪魔"},
  {id:"slimes",label:"スライム系"},
  {id:"undead",label:"不死者"},
  {id:"demihumans",label:"亜人"}
].map(group=>({...group,tiers:getV39GachaEnabledBoxTiers(group.id)}))
  .filter(group=>group.tiers.length);

export function resolveV39GachaTierPreview(groupId,tier){
  const group=v39GachaTicketGroups.find(row=>row.id===groupId)??v39GachaTicketGroups[0];
  return {group,tier:group.tiers.includes(tier)?tier:group.tiers[0]};
}

export function renderV39GachaTierPreview({testMode=false}={}){
  const esc=escapeHtml;
  const groupButtons=v39GachaTicketGroups.map(({id,label})=>
    `<button type="button" class="v39-choice" data-preview-group="${esc(id)}" aria-pressed="false"><b>${esc(label)}</b></button>`
  ).join("");
  const tierButtons=[1,2,3].map(tier=>
    `<button type="button" class="v39-choice" data-preview-tier="${tier}" aria-pressed="false" hidden><b>★${tier}</b></button>`
  ).join("");
  return `
    ${renderV39CompactHeader({title:testMode?"券ガチャ（テスト）":"券ガチャ",titleId:"v39-gacha-tier-preview-title"})}
    ${renderV39TwoPanes(
      `<section class="v39-gacha-box-choices" tabindex="0" aria-label="系統と星ランク">
        <h3>1. 系統</h3>
        <nav class="v39-gacha-box-tabs" aria-label="系統">${groupButtons}</nav>
        <h3>2. 星ランク</h3>
        <nav class="v39-gacha-box-tabs" aria-label="星ランク">${tierButtons}</nav>
      </section>`,
      `<section class="v39-gacha-banner" tabindex="0" aria-label="選択した券ガチャ">
        <h3 data-preview-selection role="status"></h3>
        <div class="v39-gacha-tier-preview-placeholder">
          <strong>召喚候補と提供割合</strong>
          <p data-preview-bands aria-live="polite"></p>
          <p data-preview-cost></p>
          <details><summary>候補一覧</summary><div data-preview-candidates></div></details>
        </div>
      </section>`,{className:"v39-gacha-box-panes"}
    )}
    <form method="dialog" class="v39-gacha-actions">
      <button type="button" class="v39-gacha-primary" data-preview-draw disabled>1体召喚</button>
      <label>回数 <input type="number" data-preview-count value="2" min="2" step="1" disabled></label>
      <button type="button" data-preview-batch disabled>まとめて召喚</button>
      <button type="submit">拠点に戻る</button>
    </form>`;
}

export function openV39GachaTierPreview(screen,trigger,{getLimit,draw,testMode=false,wallet}={}){
  let dialog=screen.querySelector("[data-v39-gacha-tier-preview]");
  if(!dialog){
    dialog=document.createElement("dialog");
    dialog.className="v39-gacha-reward-choice v39-gacha-tier-preview";
    dialog.dataset.v39GachaTierPreview="";
    dialog.setAttribute("aria-labelledby","v39-gacha-tier-preview-title");
    dialog.innerHTML=renderV39GachaTierPreview({testMode});
    const groupButtons=[...dialog.querySelectorAll("[data-preview-group]")];
    const tierButtons=[...dialog.querySelectorAll("[data-preview-tier]")];
    let selection=resolveV39GachaTierPreview();
    const lineup=getV39GachaTierTicketLineup(),cache=new Map();
    const drawButton=dialog.querySelector("[data-preview-draw]");
    const batchButton=dialog.querySelector("[data-preview-batch]");
    const countInput=dialog.querySelector("[data-preview-count]");
    let box=null;
    const costText=cost=>testMode?"消費なし":`${cost}枚`;
    function refreshControls(){
      const limit=getLimit?.(box)??0;
      drawButton.disabled=limit<1;
      drawButton.textContent=`1体召喚（${costText(box.ticketCost)}）`;
      countInput.disabled=limit<2;
      countInput.max=String(Math.max(2,limit));
      const count=countInput.valueAsNumber;
      const valid=Number.isInteger(count)&&count>=2&&count<=limit;
      batchButton.disabled=!valid;
      batchButton.textContent=valid?`${count}体召喚（${costText(count*box.ticketCost)}）`:"まとめて召喚";
    }
    function submit(count){
      const close=()=>{dialog.dataset.drawn="true";dialog.close();};
      if(!draw?.(box,count,close))refreshControls();
    }
    countInput.addEventListener("input",refreshControls);
    drawButton.addEventListener("click",()=>submit(1));
    batchButton.addEventListener("click",()=>submit(countInput.valueAsNumber));
    const formatRate=new Intl.NumberFormat("ja-JP",{maximumSignificantDigits:5});
    function bandSummary(label,band,canEstimate){
      if(band.status==="empty")return label+"：0種"+(band.probability===0?"（0%）":"");
      const scope=band.fixedProbability===null?"1種あたり":`スライム${formatRate.format(band.fixedProbability)}%、ほか1種あたり`;
      return label+"："+band.candidates.length+"種"+
        (canEstimate?"（枠"+formatRate.format(band.probability)+"%、"+scope+"約"+formatRate.format(band.perCandidateProbability)+"%）":"");
    }
    function select(groupId,tier){
      selection=resolveV39GachaTierPreview(groupId,tier);
      for(const button of groupButtons)
        button.setAttribute("aria-pressed",String(button.dataset.previewGroup===selection.group.id));
      for(const button of tierButtons){
        const value=Number(button.dataset.previewTier);
        button.hidden=!selection.group.tiers.includes(value);
        button.setAttribute("aria-pressed",String(value===selection.tier));
      }
      dialog.querySelector("[data-preview-selection]").textContent=`${selection.group.label} ★${selection.tier}`;
      const key=`${selection.group.id}:${selection.tier}`;
      if(!cache.has(key))cache.set(key,getV39GachaTierTicketBox(lineup,selection.group.id,selection.tier));
      box=cache.get(key);
      const {status,normal,hit}=box;
      const canEstimate=status==="normal-only"||status==="normal-and-hit";
      dialog.querySelector("[data-preview-bands]").textContent=
        bandSummary("通常",normal,canEstimate)+" ／ "+bandSummary("当たり",hit,canEstimate);
      const holder=dialog.querySelector("[data-preview-candidates]");
      holder.replaceChildren();
      const entries=[["通常",normal],["当たり",hit]].flatMap(([label,band])=>
        band.candidates.map(({name,probability})=>({name,probability,label,tier:band.tier,level:band.totalLevel})));
      for(const {name,probability:rate,label,level} of entries.sort(compareV39SummonCandidates)){
        const row=document.createElement("p");
        const probability=canEstimate?` · 約${formatRate.format(rate)}%`:"";
        row.textContent=`${label} · ${name} Lv${level}${probability}`;
        holder.append(row);
      }
      dialog.querySelector("[data-preview-cost]").textContent=!canEstimate
        ?(status==="distribution-unavailable"?"スライム以外の通常候補がないため召喚できません。":"通常候補がないため召喚できません。")
        :testMode?"テストモードでは券を消費しません。":`1回 ${box.ticketCost}枚 ／ 所持 ${wallet?.()??0}枚`;
      countInput.value="2";
      refreshControls();
    }
    for(const button of groupButtons)
      button.addEventListener("click",()=>select(button.dataset.previewGroup,selection.tier));
    for(const button of tierButtons)
      button.addEventListener("click",()=>select(selection.group.id,Number(button.dataset.previewTier)));
    dialog.addEventListener("close",()=>{
      if(trigger.isConnected&&!dialog.dataset.drawn)trigger.focus({preventScroll:true});
    });
    dialog.addEventListener("v39-tier-refresh",()=>select(selection.group.id,selection.tier));
    screen.append(dialog);
  }
  if(!dialog.open){
    delete dialog.dataset.drawn;
    dialog.dispatchEvent(new Event("v39-tier-refresh"));
    dialog.showModal();
    dialog.querySelector('[data-preview-group][aria-pressed="true"]').focus({preventScroll:true});
  }
}
