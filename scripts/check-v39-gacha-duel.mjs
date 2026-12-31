import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {Server} from "socket.io";
import {io} from "socket.io-client";
import {createServer as createVite} from "vite";
import {installGachaDuel} from "../server/v39-gacha-duel.cjs";

globalThis.HTMLElement=class {};
globalThis.window={addEventListener(){},dispatchEvent(){},setTimeout(){}};
globalThis.document={getElementById:()=>null,addEventListener(){},querySelector:()=>null};
globalThis.localStorage={getItem(){return null;},setItem(){}};
const vite=await createVite({configFile:false,root:"frontend",server:{middlewareMode:true,hmr:false},optimizeDeps:{noDiscovery:true,include:[]},appType:"custom"});
const server=createServer();
const sockets=new Server(server,{maxHttpBufferSize:16*1024*1024});
let serial=20000000;
installGachaDuel(sockets,()=>String(++serial));
server.listen(0,"127.0.0.1");
await once(server,"listening");
const clients=[];
function connect(){
  const socket=io("http://127.0.0.1:"+server.address().port+"/gacha-duel",{forceNew:true});
  clients.push(socket);
  return socket;
}
function wait(socket,event,check=()=>true){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error("Timeout: "+event+" "+check)),6000);
    function receive(value){
      if(!check(value))return;
      socket.off(event,receive);
      clearTimeout(timer);
      resolve(value);
    }
    socket.on(event,receive);
  });
}
try{
  const {resolveGachaDuel}=await vite.ssrLoadModule("/src/v39/combat/v39-gacha-duel.js");
  const {createV39GachaMatch}=await vite.ssrLoadModule("/src/v39/combat/v39-gacha-match.js");
  const {drawV39GachaUnits}=await vite.ssrLoadModule("/src/lib/v39-gacha-rules.js");
  const {buildV39UnitEntity}=await vite.ssrLoadModule("/src/lib/v39-unit-creation-rules.js");
  const fusion=await vite.ssrLoadModule("/src/lib/v39-monster-fusion.js");
  const unit=(race,level)=>buildV39UnitEntity({id:"same",name:race,race,className:race,level,raceOnly:true,isNamed:false,unitType:"通常ユニット"});
  for(const mode of ["owned","draw"]){
    const host=connect();
    let guest=connect();
    host.on("resolve",(input,reply)=>reply(JSON.parse(JSON.stringify(resolveGachaDuel(input)))));
    const created=wait(host,"joined");
    host.emit("enter",{create:true,mode,field:"平地",name:"host"});
    const {id}=await created;
    const joined=wait(guest,"joined");
    guest.emit("enter",{id,name:"guest"});
    const auth=await joined;
    const third=connect();
    const denied=wait(third,"notice");
    third.emit("enter",{id,name:"third"});
    await denied;
    const teams=[[unit("ライオン",60)],[unit("ウルフ",1)]];
    if(mode==="draw"){
      // Draw a main with room to grow. Single-class Lv10 units are already capped.
      const units=drawV39GachaUnits({count:6,random:()=>.9}).map((unit,x)=>({...unit,x,y:0,worldId:"surface"}));
      const state={gachaPreparation:true,activePlayerId:"gacha-player",activeWorldId:"surface",
        timeline:{phase:"player",turnNumber:1},players:[{id:"gacha-player",factionState:{units}}]};
      const request={mode:"prebattle",playerId:"gacha-player",
        recipeId:fusion.V39_GACHA_EXP_FUSION_ID,materialIds:units.slice(0,2).map(unit=>unit.id)};
      const {outcomes}=fusion.inspectV39MonsterFusion(state,request);
      const outcome=outcomes.find(({id})=>fusion.inspectV39MonsterFusion(state,{...request,outcomeId:id}).available);
      assert(outcome,"draw produces a valid fusion outcome");
      const result=fusion.executeV39MonsterFusion(state,{...request,outcomeId:outcome.id});
      assert(result.ok,result.reason);
      const fused=result.state.players[0].factionState.units;
      assert.equal(fused.length,5);
      const saved=wait(guest,"room",r=>r.draft?.units?.length===5);
      guest.emit("prepare",{round:1,team:null,draft:{units:fused,ids:fused.map(unit=>unit.id)}});
      const draft=(await saved).draft;
      guest.disconnect();
      guest=connect();
      const restored=wait(guest,"room");
      guest.emit("enter",auth);
      assert.deepEqual((await restored).draft,draft);
    }
    teams[1].push({...unit("ウルフ",1),id:"reserve"});
    const starting=[host,guest].map(client=>wait(client,"room",data=>data.frame));
    for(const [side,client] of [host,guest].entries()){
      const draft={units:[...teams[side],...drawV39GachaUnits({count:6-teams[side].length})],ids:["same"]};
      const partial=side===0?wait(guest,"room",r=>r.members[0].ready):null;
      client.emit("prepare",{round:1,team:teams[side],draft});
      if(partial){
        const lobby=await partial;
        assert.equal(lobby.frame,null);
        assert(!("team" in lobby.members[0])&&!("draft" in lobby.members[0]));
      }
    }
    const [left,right]=await Promise.all(starting);
    assert.deepEqual(left.frame,right.frame);
    let frame=left.frame;
    assert.equal(frame.side,0);
    assert.equal(left.started,false);
    const approval={round:left.round,revision:frame.revision};
    async function rejectCommand(event,payload){
      const denied=wait(host,"notice");
      host.emit(event,payload);
      await denied;
    }
    await rejectCommand("prepare",{round:left.round,team:null});
    await rejectCommand("confirm",{...approval,round:0});
    await rejectCommand("confirm",{...approval,revision:0});
    const one=wait(guest,"room",r=>r.members[0].confirmed);
    host.emit("confirm",approval);
    assert.equal((await one).started,false);
    await rejectCommand("confirm",approval);
    await rejectCommand("action",{...approval,command:{type:"end"}});
    const invalid=wait(guest,"notice");
    guest.emit("action",{round:1,revision:1,command:{type:"end"}});
    await invalid;
    const disconnected=wait(host,"room",r=>!r.members[1].online);
    guest.disconnect();
    await disconnected;
    guest=connect();
    const resumed=wait(guest,"room");
    guest.emit("enter",auth);
    const restored=await resumed;
    assert.deepEqual(restored.frame,frame);
    assert.deepEqual(restored.members.map(m=>m.confirmed),[true,false]);
    const approvals=[host,guest].map(client=>wait(client,"room",r=>r.started));
    guest.emit("confirm",approval);
    for(const r of await Promise.all(approvals))assert.deepEqual(r.frame,frame);
    await rejectCommand("confirm",approval);
    async function act(command){
      const revision=frame.revision;
      const waiting=[host,guest].map(client=>wait(client,"room",r=>r.frame?.revision===revision+1));
      const client=[host,guest][frame.side];
      client.emit("action",{round:1,revision,command});
      const [a,b]=await Promise.all(waiting);
      assert.deepEqual(a.frame,b.frame);
      assert.deepEqual(a.events,b.events);
      frame=a.frame;
      return a.events;
    }
    await act({type:"end"});
    assert.equal(frame.side,1);
    await act({type:"end"});
    assert.equal(frame.match.state.timeline.turnNumber,2);
    let attacks=0,replacements=0;
    for(let step=0;step<80&&!frame.finished;step++){
      const match=createV39GachaMatch([],null,[],()=>{},{savedMatch:structuredClone(frame.match)});
      const side=frame.side;
      if(match.active(side).hp<=0||match.active(side).state==="死亡"){
        const actor=frame.actor;
        const reserve=match.faction(side).units.find(unit=>unit.hp>0&&unit.state!=="死亡");
        await act({type:"swap",id:reserve.id});
        assert.equal(frame.side,actor);
        replacements++;
        continue;
      }
      const target=match.active(1-side);
      assert.notEqual(target.id,match.active(side).id);
      let command={type:"end"};
      for(const skill of match.chargeActions(side)){
        const targets=match.chargeTargets(side,skill);
        const tile=match.footprint(target).find(p=>targets.has(p.x+",0"));
        if(tile&&match.canAim(side,skill)){
          command={type:"charge",tile:tile.x,name:skill.名前};
          break;
        }
      }
      const events=await act(command);
      if(command.type==="charge"){
        attacks++;
        assert(events.some(event=>event.type==="log"));
        assert(events.some(event=>event.type==="effect"));
      }
    }
    assert(attacks>0&&frame.finished);
    assert.equal(replacements,1);
    const next=wait(host,"room",r=>r.round===2);
    host.emit("rematch");
    guest.emit("rematch");
    const reset=await next;
    assert.equal(reset.frame,null);
    assert(!reset.started&&reset.members.every(m=>!m.confirmed));
    assert.notEqual(reset.seed,left.seed);
    const done=wait(host,"closed");
    guest.emit("leave");
    await done;
    console.log(mode,"duel passed");
  }
}finally{
  clients.forEach(client=>client.disconnect());
  sockets.close();
  await vite.close();
}
