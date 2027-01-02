import {createV39GachaMatch} from "./v39-gacha-match.js";
import fieldConfig from "../../../../config/v39-gacha-field.json";

const living = unit => unit.hp > 0 && unit.state !== "死亡";

// Only the host resolves commands. Each transition starts at the last acknowledged frame.
export function resolveGachaDuel({teams,field,frame,command},gameSettings={}) {
  const events=[];
  const history=frame?.history.slice()??[];
  const report=message=>events.push({type:"message",message});
  const parties=teams?.map((team,side)=>team.map((unit,index)=>({...unit,id:"duel-"+side+"-"+index})));
  const match=createV39GachaMatch(parties?.[0]??[],parties?.[0][0].id,parties?.[1]??[],report,{
    savedMatch:frame?.match,gameSettings,
    playEffect(request){
      const index=events.length;
      events.push({type:"effect",request,index});
    },
    onMovement(side,path,destination,options){
      events.push({type:"move",side,path,destination,options});
    },
    onCombatLog(entry,turn){
      const effect=events.findLast(e=>e.type==="effect" && e.request.hitEntries===entry.entries);
      events.push({type:"log",entry,turn,effect:effect?.index});
      history.unshift("T"+turn+" "+entry.summary);
    }
  });
  if(!frame){
    const selection=fieldConfig.visuals?.[field];
    match.setField(selection?.combatField??field);
    match.map.gachaBaseWeather=selection?.weather??null;
  }
  const first=match.prepareStart({randomTie:true});
  let actor=frame?.actor??first;
  const side=frame?.side??actor;
  if(frame){
    if(frame.finished||!command)return null;
    const {type,tile,name,id}=command;
    if(match.frenzied(side)&&type!=="end")return null;
    if(!living(match.active(side))&&type!=="swap")return null;
    if(type==="end"){
      match.endFactionTurn(actor);
      if(actor!==first)match.nextTurn(first);
      else match.startFactionTurn(1-actor);
      actor=1-actor;
    }else if(type==="swap"){
      if(!match.swap(side,id))return null;
    }else if(type==="prepareSkill"){
      const row=match.commandNamed(side,name);
      if(!row||!match.prepareSkill(side,row))return null;
    }else if(type==="cancelPreparation"){
      if(!match.cancelPreparation(side))return null;
    }else if(type==="cancelSustain"){
      if(!match.cancelSustain(side,command.key,name))return null;
    }else if(type==="escape"||type==="release"){
      if(!match.grapple(side,type))return null;
    }else if(type==="dismount"){
      if(!match.dismount(side))return null;
    }else if(type==="ascend"||type==="descend"){
      if(!match.changeFlight(side,type==="ascend"))return null;
    }else if(type==="move"){
      const height=command.altitude??(typeof command.airborne==="boolean"?Number(command.airborne):undefined);
      if(!Number.isInteger(tile)||!match.move(side,tile,height))return null;
    }else if(type==="attack"||type==="charge"){
      const rows=type==="charge"?match.chargeActions(side):match.actions(side);
      const row=rows.find(skill=>skill.名前===name)??(type==="attack"?match.commandNamed(side,name):null);
      if(!Number.isInteger(tile)||!row||!match.canAim(side,row)||!match[type](side,row,tile,command.shares,command.targetUnitId,command.altitude,command.segmentStart,command.weatherChoice))return null;
    }else return null;
  }
  if(match.needsFrenzyTurn(actor))match.frenzyTurn(actor);
  const finished=[0,1].some(index=>!match.faction(index).units.some(living));
  // A defeated unit is replaced by its owner before the interrupted turn resumes.
  const replacement=[actor,1-actor].find(index=>!living(match.active(index)));
  return {events,frame:{
    match:match.snapshot(),history:history.slice(0,100),actor,side:replacement??actor,
    revision:(frame?.revision??0)+1,finished
  }};
}
