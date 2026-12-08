import {escapeHtml as esc} from "../../lib/escape-html.js";
import {createV39GachaEncounter,equipV39GachaExplorationReward,getV39GachaExplorationRecipes,getV39GachaParty,
  V39_GACHA_EXPLORATION as config} from "../../lib/v39-gacha-exploration.js";
import {canV39ChangeUnitEquipmentSlot,getV39EquipmentSlotCandidates} from "../../lib/v39-equipment-rules.js";
import "./v39-gacha-exploration-dialog.css";

export function openV39GachaExplorationDialog(screen,{progress,units,save,start,returnToBase,updateUnits}) {
  if(screen.querySelector(".v39-gacha-expedition"))return;
  const dialog=document.createElement("dialog");
  dialog.className="v39-gacha-expedition";
  dialog.setAttribute("aria-label","地域探索");
  dialog.innerHTML=`<header><h2>地域探索</h2><button type="button" data-action="close" autofocus>戻る</button></header>
    <nav aria-label="地域探索の表示"><button type="button" data-tab="search">探索先</button>
    <button type="button" data-tab="party">編成</button><button type="button" data-tab="loot">所持品・レシピ</button></nav>
    <div class="v39-gacha-expedition-body"></div><output role="status"></output>`;
  const body=dialog.querySelector(".v39-gacha-expedition-body");
  const status=dialog.querySelector("output");
  let tab="search", region=Object.keys(config.regions)[0], depth=config.regions[region].min, equipmentKey="";
  const party=()=>getV39GachaParty(progress,units);
  function renderSearch() {
    const expedition=progress.expedition;
    if(expedition?.encounter){
      const encounter=expedition.encounter;
      return `<h3>${esc(encounter.label)}</h3><p>${esc(encounter.region)} · 深度${encounter.depth}</p>
        <ul>${encounter.enemies.map(unit=>`<li>${esc(unit.name)} Lv${unit.level}</li>`).join("")}</ul>
        <button type="button" data-action="battle">戦闘開始</button>`;
    }
    if(expedition){
      return `<p>${esc(expedition.region)} · 深度${expedition.depth} 攻略</p>
        <p>持ち帰り予定のチケット ${expedition.loot?.tickets??0}枚</p>
        <button type="button" data-action="continue"${expedition.finished?" disabled":""}>探索を続ける</button>
        <button type="button" data-action="return">帰還する</button>`;
    }
    const terrain=config.regions[region];
    return `<p>編成${progress.activeParty+1} · ${party().length}体</p>
      <label>地域<select data-region>${Object.keys(config.regions).map(name=>`<option${name===region?" selected":""}>${esc(name)}</option>`).join("")}</select></label>
      <label>深度<select data-depth>${Array.from({length:terrain.max-terrain.min+1},(_,index)=>terrain.min+index)
        .map(value=>`<option${value===depth?" selected":""}>${value}</option>`).join("")}</select></label>
      <button type="button" data-action="scout"${party().length?"":" disabled"}>探索する</button>
      <h3>四大神域</h3><ul>${config.shrines.map(shrine=>{
        const done=progress.shrines.includes(shrine.id);
        const open=progress.clearedDepths[shrine.region]>=config.regions[shrine.region].max;
        return `<li><button type="button" data-shrine="${shrine.id}"${open&&party().length?"":" disabled"}>${esc(shrine.name)} · ${esc(shrine.guardian)} Lv40${done?" · 攻略済み":""}</button>
          ${open?`<small>配下 Lv${config.shrineMinionLevel} ×${config.shrineMinionCount}</small>`:""}
          ${open?"":`<small>${esc(shrine.region)} 深度${config.regions[shrine.region].max}の攻略で解放</small>`}</li>`;
      }).join("")}</ul>
      ${progress.cleared?"<p>ゲームクリア</p>":progress.shrines.length>=config.shrines.length
        ?`<button type="button" data-action="final"${config.finalBoss&&party().length?"":" disabled"}>最終決戦 Lv50</button>
          ${config.finalBoss?"":"<p>最終決戦の敵編成は未設定です。</p>"}`:""}`;
  }
  function renderParty() {
    const ids=progress.parties[progress.activeParty];
    return `<label>編成パターン<select data-party${progress.expedition?" disabled":""}>${progress.parties.map((_,i)=>
      `<option value="${i}"${i===progress.activeParty?" selected":""}>編成${i+1}</option>`).join("")}</select></label>
      <label><input type="checkbox" data-revival${progress.automaticRevival?" checked":""}${progress.expedition?" disabled":""}>帰還時自動復活</label>
      <p>${ids.length} / ${config.partyLimit}体</p>
      <ul>${units.map(unit=>{
        const index=ids.indexOf(unit.id), dead=unit.hp<=0||unit.state==="死亡";
        return `<li><span>${esc(unit.name)} Lv${unit.level}${dead?" · 戦闘不能":index===0?" · 先発":index>0?" · 控え":""}</span>
          <button type="button" data-member="${esc(unit.id)}"${progress.expedition||index<0&&(dead||ids.length>=config.partyLimit)?" disabled":""}>${index<0?"追加":"外す"}</button>
          ${index>0&&!dead?`<button type="button" data-leader="${esc(unit.id)}"${progress.expedition?" disabled":""}>先発にする</button>`:""}</li>`;
      }).join("")}</ul>`;
  }
  function renderLoot() {
    const recipes=getV39GachaExplorationRecipes().filter(row=>progress.recipes.includes(row.合成結果));
    const selected=progress.inventory.find(item=>item.key===equipmentKey);
    const slots=selected?getV39EquipmentSlotCandidates(selected.item.source||selected.name):[];
    const candidates=units.flatMap(unit=>unit.hp>0?slots.filter(slot=>canV39ChangeUnitEquipmentSlot(unit,slot,{allowHero:true}))
      .map(slot=>({id:unit.id,name:unit.name,slot})):[]);
    const equip=selected&&!progress.expedition?`<label>装備先<select data-equip-target>${candidates.map(({id,name,slot})=>
      `<option value="${esc(id)}" data-slot="${esc(slot)}">${esc(name)} · ${esc(slot)}</option>`).join("")}</select></label>
      <button type="button" data-action="equip"${candidates.length?"":" disabled"}>装備する</button>`:"";
    const equipped=units.flatMap(unit=>(unit.equipment??[]).filter(item=>canV39ChangeUnitEquipmentSlot(unit,item.slot,{allowHero:true}))
      .map(item=>`<li><span>${esc(unit.name)} · ${esc(item.slot)} · ${esc(item.name)}</span>
        <button type="button" data-unit="${esc(unit.id)}" data-unequip="${esc(item.slot)}">外す</button></li>`));
    return `<p>ガチャチケット ${progress.tickets}枚</p>
      <h3>装備</h3><ul>${progress.inventory.map(item=>`<li><button type="button" data-item="${esc(item.key)}" aria-pressed="${equipmentKey===item.key}"${progress.expedition?" disabled":""}>
        ${esc(item.name)} · ${esc(item.qualityLabel)} ×${item.count}</button></li>`).join("")||"<li>なし</li>"}</ul>${equip}
      ${!progress.expedition&&equipped.length?`<h3>装備中</h3><ul>${equipped.join("")}</ul>`:""}
      <h3>発見した合成レシピ</h3><ul>${recipes.map(row=>`<li>${esc(row.合成結果)} · ${esc(row.素材)}</li>`).join("")||"<li>なし</li>"}</ul>`;
  }
  function render(){
    dialog.querySelectorAll("[data-tab]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.tab===tab)));
    body.innerHTML=tab==="party"?renderParty():tab==="loot"?renderLoot():renderSearch();
  }
  function scout(request){
    if(!party().length)return;
    const encounter=createV39GachaEncounter(request,progress);
    if(!encounter){status.textContent="この条件で出現する敵編成を作れませんでした。";return;}
    progress.started=true;
    progress.expedition={...progress.expedition,region:encounter.region,depth:encounter.depth,
      partyIds:progress.expedition?.partyIds??party().map(unit=>unit.id),encounter};
    save();
    render();
  }
  dialog.addEventListener("change",event=>{
    const target=event.target;
    if(target.matches("[data-region]")){region=target.value;depth=config.regions[region].min;}
    if(target.matches("[data-depth]"))depth=Number(target.value);
    if(target.matches("[data-party]")){progress.activeParty=Number(target.value);save();}
    if(target.matches("[data-revival]")){progress.automaticRevival=target.checked;save();}
    render();
  });
  dialog.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button||button.disabled)return;
    status.textContent="";
    const {action,member,leader,shrine}=button.dataset;
    if(button.dataset.tab){tab=button.dataset.tab;render();return;}
    if(button.dataset.item){equipmentKey=button.dataset.item;render();return;}
    if(action==="equip"||button.dataset.unequip){
      const target=body.querySelector("[data-equip-target]")?.selectedOptions[0];
      const item=progress.inventory.find(row=>row.key===equipmentKey);
      const removal=button.dataset.unequip;
      if(!removal&&(!target||!item))return;
      const result=equipV39GachaExplorationReward(progress,units,removal?{unitId:button.dataset.unit,slot:removal}
        :{unitId:target.value,slot:target.dataset.slot,name:item.name,rarity:item.quality,inventoryKey:item.key});
      if(!result.ok){status.textContent=result.reason;return;}
      units=result.units;
      updateUnits(units);
      status.textContent=removal?"外した装備を所持品へ戻しました。":`${item.name}を装備しました。`;
      render();return;
    }
    if(member||leader){
      const current=progress.parties[progress.activeParty];
      if(leader)progress.parties[progress.activeParty]=[leader,...current.filter(id=>id!==leader)];
      else if(current.includes(member))progress.parties[progress.activeParty]=current.filter(id=>id!==member);
      else current.push(member);
      save();render();return;
    }
    if(shrine){scout({shrineId:shrine});return;}
    if(action==="close")dialog.close();
    if(action==="scout")scout({region,depth});
    if(action==="final")scout({final:true});
    if(action==="continue")scout({region:progress.expedition.region,depth:progress.expedition.depth});
    if(action==="return"){dialog.close();returnToBase();}
    if(action==="battle"){dialog.close();start();}
  });
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  screen.append(dialog);
  render();
  dialog.showModal();
}
