import {escapeHtml} from "../../lib/escape-html.js";
import {getGameDataRows} from "../../lib/game-data-registry.js";
import {buildV39GachaFusionPreview,projectV39GachaFusionBands} from "../../lib/v39-gacha-tier-lineup.js";
import {renderV39CompactHeader,renderV39TwoPanes} from "./v39-screen-layout.js";

// UI draft only. A listed slot is not a promise that a matching summon pool exists.
const groups=[
  {id:"standard",label:"通常",tiers:[1]},
  {id:"animals",label:"動物（古代種含む）",tiers:[1,2]},
  {id:"insects",label:"蟲",tiers:[1,2]},
  {id:"mythic",label:"魔獣・魔蟲・聖獣・聖蟲",tiers:[2,3]},
  {id:"spirits",label:"精霊",tiers:[1,2,3]},
  {id:"angels",label:"天使",tiers:[1,2,3]},
  {id:"demons",label:"悪魔",tiers:[1,2,3]},
  {id:"slimes",label:"スライム系",tiers:[2,3]},
  {id:"undead",label:"不死者",tiers:[1,2,3]},
  {id:"demihumans",label:"亜人",tiers:[1,2,3]}
];

export function resolveV39GachaTierPreview(groupId,tier){
  const group=groups.find(row=>row.id===groupId)??groups[0];
  return {group,tier:group.tiers.includes(tier)?tier:group.tiers[0]};
}

export function renderV39GachaTierPreview(){
  const esc=escapeHtml;
  const groupButtons=groups.map(({id,label})=>
    `<button type="button" class="v39-choice" data-preview-group="${esc(id)}" aria-pressed="false"><b>${esc(label)}</b></button>`
  ).join("");
  const tierButtons=[1,2,3].map(tier=>
    `<button type="button" class="v39-choice" data-preview-tier="${tier}" aria-pressed="false" hidden><b>★${tier}</b></button>`
  ).join("");
  return `
    ${renderV39CompactHeader({title:"券ガチャの画面プレビュー",titleId:"v39-gacha-tier-preview-title"})}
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
          <strong>合成由来の候補（開発用）</strong>
          <p data-preview-bands aria-live="polite"></p>
          <p>基本種・職業枠は未接続です。実際の提供割合ではありません。</p>
        </div>
      </section>`,{className:"v39-gacha-box-panes"}
    )}
    <form method="dialog" class="v39-gacha-actions">
      <button type="button" class="v39-gacha-primary" disabled>召喚できません（開発用）</button>
      <button type="submit">現行の券ガチャに戻る</button>
    </form>`;
}

export function openV39GachaTierPreview(screen,trigger){
  let dialog=screen.querySelector("[data-v39-gacha-tier-preview]");
  if(!dialog){
    dialog=document.createElement("dialog");
    dialog.className="v39-gacha-reward-choice v39-gacha-tier-preview";
    dialog.dataset.v39GachaTierPreview="";
    dialog.setAttribute("aria-labelledby","v39-gacha-tier-preview-title");
    dialog.innerHTML=renderV39GachaTierPreview();
    const groupButtons=[...dialog.querySelectorAll("[data-preview-group]")];
    const tierButtons=[...dialog.querySelectorAll("[data-preview-tier]")];
    let selection=resolveV39GachaTierPreview();
    const lineup=buildV39GachaFusionPreview({
      recipeRows:getGameDataRows("モンスター合成"),
      enemyRows:getGameDataRows("出現敵"),
      classRows:getGameDataRows("クラス"),
      summonRows:getGameDataRows("召喚モンスターリスト")
    });
    const formatRate=new Intl.NumberFormat("ja-JP",{maximumSignificantDigits:5});
    function bandSummary(label,band,canEstimate){
      if(band.status==="scope-pending")return label+"：候補範囲が未確定";
      if(band.status==="empty")return label+"：0種"+(band.probability===0?"（0%）":"");
      return label+"："+band.candidates.length+"種"+
        (canEstimate?"（枠"+formatRate.format(band.probability)+"%、1種あたり約"+formatRate.format(band.perCandidateProbability)+"%）":"");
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
      const {status,normal,hit}=projectV39GachaFusionBands(lineup,selection.group.id,selection.tier);
      const canEstimate=status==="normal-only"||status==="normal-and-hit";
      dialog.querySelector("[data-preview-bands]").textContent=
        bandSummary("通常",normal,canEstimate)+" ／ "+bandSummary("当たり",hit,canEstimate);
    }
    for(const button of groupButtons)
      button.addEventListener("click",()=>select(button.dataset.previewGroup,selection.tier));
    for(const button of tierButtons)
      button.addEventListener("click",()=>select(selection.group.id,Number(button.dataset.previewTier)));
    dialog.addEventListener("close",()=>{
      if(trigger.isConnected)trigger.focus({preventScroll:true});
    });
    select(selection.group.id,selection.tier);
    screen.append(dialog);
  }
  if(!dialog.open){
    dialog.showModal();
    dialog.querySelector('[data-preview-group][aria-pressed="true"]').focus({preventScroll:true});
  }
}
