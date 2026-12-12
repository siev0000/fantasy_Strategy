import {teamComparison,selectComparison} from "./v39-gacha-comparison.js";
import {io} from "socket.io-client";
import {escapeHtml as esc} from "../../lib/escape-html.js";
import {drawV39GachaUnits} from "../../lib/v39-gacha-rules.js";
import {V39_GACHA_EXPLORATION} from "../../lib/v39-gacha-exploration.js";
import fields from "../../../../config/v39-gacha-field.json";
import {resolveGachaDuel} from "../combat/v39-gacha-duel.js";
import {renderV39UnitCard} from "../unit/v39-unit-card.js";
import {openV39PrebattleFusion,closeV39PrebattleFusion} from "../unit/v39-fusion-modal.js";
import {createV39GachaBattlePreview} from "./v39-gacha-battle-preview.js";
import {renderV39CompactHeader,renderV39TwoPanes} from "./v39-screen-layout.js";
import {V39_SCREEN_HELP_COPY} from "./v39-screen-help-copy.js";
import "./v39-gacha-duel-lobby.css";

const storageKey="v39-gacha-duel-rejoin";
const modes={owned:"所持ユニット対戦",draw:"即席召喚対戦"};
const living=unit=>unit.hp>0&&unit.state!=="死亡";

function drawParty(seed){
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  return drawV39GachaUnits({...V39_GACHA_EXPLORATION.drawBoxes[0],random,count:6});
}

export function openGachaDuel(screen,owned,party,onExit){
  const panel=document.createElement("section");
  panel.className="v39-duel-lobby";
  screen.append(panel);
  const url=import.meta.env.VITE_SOCKET_URL||window.location.origin;
  const socket=io(new URL("/gacha-duel",url).href,{path:"/socket.io",autoConnect:false});
  let credentials=null,room=null,roster=[],ids=[],preview=null,duel=null;
  let resultOpen=false,leaving=false,fusionSource=null,waitingReady=false;
  try{credentials=JSON.parse(sessionStorage.getItem(storageKey));}catch{}
  function remember(value){
    credentials=value;
    try{
      if(value)sessionStorage.setItem(storageKey,JSON.stringify(value));
      else sessionStorage.removeItem(storageKey);
    }catch{}
  }
  function notice(message){
    const output=panel.querySelector("output");
    if(output)output.textContent=message;
    if(duel)duel.update(duel.frame,[],message);
  }
  function disposeBattle(){
    duel?.dispose();
    preview?.remove();
    preview=null;
    duel=null;
    panel.hidden=false;
  }
  function exit(message=""){
    if(leaving)return;
    leaving=true;
    closeV39PrebattleFusion(fusionSource);
    remember(null);
    socket.disconnect();
    disposeBattle();
    panel.remove();
    onExit(message);
  }
  function leave(){
    if(socket.connected&&credentials){
      socket.emit("leave");
      return;
    }
    exit();
  }
  function layout(title,body,actions){
    const previous=panel.querySelector(".v39-duel-body")?.scrollTop??0;
    const paneSelector=".v39-duel-preparation > section";
    const paneTops=Array.from(panel.querySelectorAll(paneSelector),pane=>pane.scrollTop);
    const active=document.activeElement;
    const focusedUnit=panel.contains(active)?active.dataset.duelUnit:null;
    panel.innerHTML=`${renderV39CompactHeader({title,helpTitle:"対戦",help:V39_SCREEN_HELP_COPY.gachaDuel})}
      <div class="v39-duel-body">${body}</div>
      <footer><output role="status"></output><div class="v39-duel-buttons">
        <button data-duel="leave">${room?"退室":"拠点へ"}</button>${actions}
      </div></footer>`;
    panel.querySelector(".v39-duel-body").scrollTop=previous;
    panel.querySelectorAll(paneSelector).forEach((pane,index)=>{pane.scrollTop=paneTops[index]??0;});
    if(focusedUnit){
      Array.from(panel.querySelectorAll("button[data-duel-unit]:enabled"))
        .find(button=>button.dataset.duelUnit===focusedUnit)?.focus({preventScroll:true});
    }
  }
  function entry(){
    layout("対戦",`<label>プレイヤー名<input maxlength="20" value="プレイヤー" data-name></label>
      <div class="v39-duel-entry"><fieldset><legend>部屋を作る</legend>
        <label>モード<select data-mode><option value="owned">${modes.owned}</option><option value="draw">${modes.draw}</option></select></label>
        <label>地形<select data-field>${fields.names.map(name=>`<option>${esc(name)}</option>`).join("")}</select></label>
        <button data-duel="create">部屋を作る</button>
      </fieldset>
      <fieldset><legend>部屋に参加</legend>
        <label>部屋番号<input inputmode="numeric" maxlength="8" placeholder="8桁" data-code></label>
        <button data-duel="join">参加する</button>
      </fieldset></div>`,"");
    notice(credentials?"対戦に再接続しています。":"サーバーに接続しています。");
  }
  function sendParty(ready){
    const team=ids.map(id=>roster.find(unit=>unit.id===id)).filter(Boolean);
    const draft=room.mode==="draw"?{units:roster,ids}:{ids};
    socket.emit("prepare",{round:room.round,draft,team:ready?team:null});
  }
  const comparison=[];
  const teams=()=>[room.side,1-room.side].map(i=>{
    const {units,selectedUnitId}=room.frame.match.state.players[i].factionState;
    return [...units].sort((a,b)=>Number(b.id===selectedUnitId)-Number(a.id===selectedUnitId));
  });
  function roomView(){
    const self=room.members[room.side];
    const other=room.members[1-room.side];
    const label=member=>!member.online?"再接続待ち":member.confirmed?"確認済み":member.ready?"準備完了":"編成中";
    const info=`<div class="v39-duel-info"><strong>${modes[room.mode]} · ${esc(room.field)}</strong>
      <span>${esc(self.name)}（自分） · ${label(self)}</span>
      <span>${other?esc(other.name)+" · "+label(other):"対戦相手の参加待ち"}</span></div>`;
    if(room.frame&&!room.started){
      const offline=!other?.online||!socket.connected;
      layout("対戦開始前確認",info+teamComparison(teams(),comparison,"出撃編成 · 比較のみ"),
        `<button data-duel="confirm" ${offline||self.confirmed?"disabled":""}>${self.confirmed?"確認済み":"対戦開始を確認"}</button>`);
      notice(offline?"再接続待ち":self.confirmed?"相手の確認を待っています":"両者が確認すると開始します。");
      return;
    }
    if(resultOpen){
      const alive=room.frame.match.state.players.map(p=>p.factionState.units.some(living));
      const result=alive[0]===alive[1]?"引き分け":alive[room.side]?"勝利":"敗北";
      layout("対戦結果",`<h2>${result}</h2>${teams().map((team,i)=>`<p>${esc((i?other:self).name)} · 生存 ${team.filter(living).length} / ${team.length}体</p>`).join("")}
        <p>${other.rematch?"相手が再戦を希望しています。":"同じモードと地形で再戦できます。"}</p>`,
        `<button data-duel="rematch" ${self.rematch?"disabled":""}>${self.rematch?"再戦待ち":"再戦する"}</button>`);
      return;
    }
    const cards=roster.map(unit=>{
      const index=ids.indexOf(unit.id);
      const status=index<0?"未編成":index===0?"1 · 先発":(index+1)+" · 控え";
      return renderV39UnitCard(unit,{portrait:true,snapshot:true,attribute:"data-duel-unit",
        selected:index>=0,interactive:!self.ready&&living(unit),collapseUnselected:false,
        position:living(unit)?status:"戦闘不能",dead:!living(unit)});
    }).join("");
    const slots=Array.from({length:6},(_,i)=>{
      const unit=roster.find(u=>u.id===ids[i]);
      const label=unit?`${i===0?"先発":"控え"} · ${esc(unit.name)}`:"空き";
      return `<span>${i+1} · ${label}</span>`;
    }).join("");
    layout("部屋 "+room.id,`<div class="v39-duel-room-info">${info}<button data-duel="copy">部屋番号をコピー</button></div>
      ${renderV39TwoPanes(`<section aria-label="出撃編成" tabindex="0"><h3>出撃編成 ${ids.length} / 6</h3>
        <div class="v39-duel-slots">${slots}</div>
        <p>${self.ready?"両者の準備後に編成を確認します。":"選んだ順に出撃します。もう一度押すと外れます。"}</p></section>`,
        `<section aria-label="出撃候補" tabindex="0"><h3>出撃候補</h3>
        <div class="v39-duel-cards">${cards||"出撃できるユニットがいません。"}</div></section>`,
        {className:"v39-duel-preparation"})}`,
      (room.mode==="draw"?`<button data-duel="fusion" ${self.ready||roster.length<2?"disabled":""}>合体</button>`:"")+
      `<button data-duel="ready" ${ids.length?"":"disabled"}>${self.ready?"準備を取り消す":"準備完了"}</button>`);
  }
  function battleView(events){
    const connected=room.members.every(m=>m.online);
    if(duel){
      duel.connected=connected;
      duel.update(room.frame,events);
      return;
    }
    duel={side:room.side,connected,frame:room.frame,send(command){
      socket.emit("action",{command,round:room.round,revision:duel.frame.revision});
    }};
    const {match,history}=room.frame;
    const [host,guest]=match.state.players.map(player=>player.factionState);
    preview=createV39GachaBattlePreview(host.units,host.selectedUnitId,guest.units,()=>{
      if(!room.frame.finished){leave();return;}
      resultOpen=true;
      preview.remove();
      preview=null;
      duel=null;
      panel.hidden=false;
      roomView();
    },{duel,initialField:room.field,checkpoint:{match,history,message:history[0]}});
    panel.hidden=true;
    screen.append(preview);
  }
  socket.on("connect",()=>{
    if(credentials)socket.emit("enter",credentials);
    else notice("サーバー接続済み");
  });
  socket.on("connect_error",()=>notice("対戦サーバーに接続できません。再試行中です。"));
  socket.on("disconnect",()=>{
    if(duel)duel.connected=false;
    if(room&&!room.started)roomView();
    notice("切断されました。再接続しています。");
  });
  socket.on("joined",remember);
  socket.on("closed",exit);
  socket.on("notice",message=>{
    if(room&&(!room.started||waitingReady))roomView();
    waitingReady=false;
    notice(message);
  });
  socket.on("resolve",(input,reply)=>{
    try{
      const result=resolveGachaDuel(input,window.getV39GameSettings?.());
      reply(JSON.parse(JSON.stringify(result)));
    }catch(error){
      console.error("対戦の判定に失敗しました。",error);
      reply(null);
    }
  });
  socket.on("room",next=>{
    if(room?.round!==next.round){
      comparison.length=0;
      disposeBattle();
      resultOpen=false;
      const draw=next.mode==="draw";
      roster=draw?(next.draft?.units??drawParty(next.seed)):structuredClone(owned);
      ids=(next.draft?.ids??(draw?roster:party).map(u=>u.id)).filter(id=>roster.some(u=>u.id===id&&living(u))).slice(0,6);
    }
    waitingReady=false;
    room=next;
    if(room.frame&&room.started&&!resultOpen)battleView(room.events);
    else roomView();
  });
  panel.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(!button||button.disabled)return;
    const action=button.dataset.duel;
    if(action==="leave"){leave();return;}
    if(!socket.connected){notice("サーバーに再接続しています。");return;}
    if(!room){
      if(credentials||!["create","join"].includes(action))return;
      const value=key=>panel.querySelector("[data-"+key+"]").value.trim();
      if(action==="join"&&!/^\d{8}$/.test(value("code"))){notice("部屋番号を8桁の数字で入力してください。");return;}
      socket.emit("enter",{name:value("name"),create:action==="create",mode:value("mode"),field:value("field"),id:value("code")});
      return;
    }
    if(action==="copy"){
      if(!navigator.clipboard){notice("部屋番号を手動でコピーしてください。");return;}
      navigator.clipboard.writeText(String(room.id)).then(()=>notice("部屋番号をコピーしました。"),()=>notice("部屋番号を手動でコピーしてください。"));
      return;
    }
    if(room.frame&&!room.started){
      if(selectComparison(button,teams(),comparison)){roomView();return;}
      if(action==="confirm"&&!room.members[room.side].confirmed&&room.members.every(m=>m.online)){
        button.disabled=true;
        notice("確認を送信中です。");
        socket.emit("confirm",{round:room.round,revision:room.frame.revision});
      }
      return;
    }
    if(action==="rematch"){socket.emit("rematch");return;}
    if(room.frame||waitingReady)return;
    const ready=room.members[room.side].ready;
    if(action==="ready"){waitingReady=true;button.disabled=true;sendParty(!ready);return;}
    if(ready)return;
    const id=button.dataset.duelUnit;
    if(id){
      if(ids.includes(id))ids=ids.filter(value=>value!==id);
      else if(ids.length<6)ids.push(id);
      else {notice("6体までです。先に出撃枠を外してください。");return;}
      roomView();
      sendParty(false);
    }
    if(action==="fusion"&&room.mode==="draw"&&roster.length>=2){
      fusionSource={
        getState:()=>({gachaPreparation:true,activePlayerId:"gacha-player",activeWorldId:"surface",timeline:{phase:"player",turnNumber:1},
          players:[{id:"gacha-player",factionState:{units:roster.map((unit,x)=>({...unit,x,y:0,worldId:"surface"}))}}]}),
        commit(state){
          if(leaving)return;
          const faction=state.players[0].factionState;
          roster=faction.units;
          ids=ids.filter(id=>roster.some(unit=>unit.id===id));
          if(!ids.includes(faction.selectedUnitId))ids.push(faction.selectedUnitId);
          roomView();
          sendParty(false);
        }
      };
      openV39PrebattleFusion(fusionSource);
    }
  });
  entry();
  socket.connect();
}
