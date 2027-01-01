import {unitCurrentAp} from '../../lib/v39-squad-movement-rules.js';
import {settleV39CarryAp,settleV39CastingActions} from '../../lib/v39-casting-rules.js';

export const AP_INTERVAL=100;
export const AP_IDLE_WAIT=10;
const balance=unit=>unitCurrentAp(unit)-(unit.apDamageDebt??0);

export function recoverAp(unit,elapsed){
  const {apDamageDebt,...rest}=unit;
  const value=balance(unit)+elapsed;
  const ap=Math.min(AP_INTERVAL,Math.max(0,value));
  return {...rest,ap,currentAp:ap,actionPoint:ap,...(value<0?{apDamageDebt:-value}:{})};
}

// Combat stores absolute turn numbers. Keep the remaining time constant on a
// world tick (+1), then count down only the acting unit on its own turn (-1).
export function shiftPersonalTimers(owner,delta,actorId){
  const runtime={...owner.combatRuntime};
  const affected=id=>actorId==null||String(actorId)===id;
  const cooldowns={...runtime.cooldownsByUnitId};
  for(const [id,skills] of Object.entries(cooldowns)){
    if(affected(id))cooldowns[id]=Object.fromEntries(Object.entries(skills).map(([name,end])=>[name,end+delta]));
  }
  const pending={...runtime.pendingActionsByUnitId};
  for(const [id,action] of Object.entries(pending)){
    if(!affected(id))continue;
    const updated={...action};
    for(const key of ['startedTurn','resolvesAtTurn','lastPaymentTurn','lastMaintenanceTurn']){
      if(Number.isFinite(updated[key]))updated[key]+=delta;
    }
    pending[id]=updated;
  }
  return {...owner,combatRuntime:{...runtime,cooldownsByUnitId:cooldowns,pendingActionsByUnitId:pending}};
}

export function settlePersonalCast(owner,id,turn,starting){
  const unit=owner.units.find(member=>member.id===id);
  if(!unit||!owner.combatRuntime.pendingActionsByUnitId?.[id])return owner;
  const settle=starting?settleV39CarryAp:settleV39CastingActions;
  const result=settle({...owner,units:[unit]},turn);
  return {...result,units:owner.units.map(member=>member===unit?result.units[0]:member)};
}

// A checkpoint without a clock started under the original faction-turn rules.
export function usesGachaApOrder({duel,checkpoint,apOrder=true}={}){
  return !duel&&(checkpoint?.match?!!checkpoint.match.apOrder:apOrder);
}

export function validGachaApOrder(saved,players){
  const {actor,acted,serial,elapsed}=saved;
  if(!Number.isSafeInteger(serial)||serial<1||!Number.isFinite(elapsed)||elapsed<0||elapsed>=AP_INTERVAL
    ||![0,1].includes(actor?.side)||!players[actor.side].factionState.units.some(unit=>unit.id===actor.id)
    ||!Array.isArray(acted)||!acted.every(pair=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'
      &&Number.isSafeInteger(pair[1])&&pair[1]>=1&&pair[1]<=serial))return false;
  const history=new Map(acted);
  return history.size===acted.length&&history.get(actor.id)===serial;
}

export function createGachaApOrder(saved){
  const acted=new Map(saved?.acted);
  let current=saved?.actor??null,serial=saved?.serial??0,elapsed=saved?.elapsed??0;
  function queue(teams,preview){
    return teams.flatMap((team,side)=>team.map((unit,index)=>({
      side,id:unit.id,name:unit.name,index,
      wait:preview&&side===current?.side&&unit.id===current.id&&balance(unit)>=AP_INTERVAL
        ?AP_IDLE_WAIT:Math.max(0,AP_INTERVAL-balance(unit)),
      priority:acted.get(unit.id)??-Infinity
    }))).sort((a,b)=>a.wait-b.wait||a.priority-b.priority||a.index-b.index||a.side-b.side);
  }
  return {
    queue,
    snapshot:()=>({actor:current,serial,elapsed,acted:[...acted]}),
    get actor(){return current;},
    get serial(){return serial;},
    get elapsed(){return elapsed;},
    begin({side,id}){
      current={side,id};
      acted.set(id,++serial);
    },
    switchActor(id){
      current={...current,id};
      acted.set(id,serial);
    },
    advance(amount){
      elapsed+=amount;
      if(elapsed<AP_INTERVAL)return false;
      elapsed-=AP_INTERVAL;
      return true;
    }
  };
}
