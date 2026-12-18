const escape=value=>String(value).replace(/[&<>"]/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[char]));

export function formatV39MoveSummary(distance,cost,remaining) {
  return `距離 ${distance} / 消費AP ${cost} / 残りAP ${remaining}`;
}

export function formatV39MoveConfirmLabel(cost) {
  return Number.isFinite(cost)&&cost>=0?`移動確定（${cost} AP）`:"移動確定";
}

export function renderV39MoveConfirmation({instruction="",summary="",cost,ready=false,hidden=false,fieldIds=false}={}) {
  return `<div class="v39-move-confirm"${fieldIds?' id="moveConfirm"':''}${hidden?' hidden':''} role="region" aria-label="移動確認">
    <p${fieldIds?' id="moveInstruction"':''} aria-live="polite">${escape(instruction)}</p>
    <p${fieldIds?' id="moveText"':''}${summary?'':' hidden'}>${escape(summary)}</p>
    <div class="v39-move-confirm-actions">
      <button type="button" ${fieldIds?'id="moveCancel"':'data-v39-battle-cancel'}>取消</button>
      <button type="button" class="primary" ${fieldIds?'id="moveOk"':'data-v39-battle-confirm-move'}${ready?'':' disabled'}>${formatV39MoveConfirmLabel(ready?cost:undefined)}</button>
    </div>
  </div>`;
}
