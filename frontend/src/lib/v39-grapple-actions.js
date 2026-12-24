import config from '../../../config/v39-restraint.json';
import {getV39ActionBlock,isV39Frenzied} from './v39-control-status.js';
import {isV39UnitWaiting} from './v39-unit-action-rules.js';
import {resolveV39CurrentUnitAbilities} from './v39-current-unit-abilities.js';
import {inspectV39Restraint,isV39GrappleMovementBlocked,releaseV39Grapple,v39GrappleTarget,v39GrappleUpkeep,v39GrappleEscapePower} from './v39-restraint.js';

export function v39GrappleActions(state,unit,map){
  if(!state||!(Number(unit?.hp??unit?.currentHp)>0))return [];
  const turn=state.timeline?.turnNumber;
  const actions=[];
  const held=isV39GrappleMovementBlocked(unit,state,map);
  const target=v39GrappleTarget(unit,state,map);
  if(!held&&!target)return actions;
  const blocked=isV39UnitWaiting(unit,turn)||isV39Frenzied(unit,turn)||!!getV39ActionBlock(unit,turn,'grapple');
  if(held){
    const cost=config.grapple.escapeAp;
    actions.push({key:'escape',label:'振りほどく',cost,meta:'AP '+cost,
      disabled:blocked||Number(unit.ap??unit.currentAp??0)<cost});
  }
  if(target)actions.push({key:'release',label:'組み付き解除',cost:0,meta:'AP 0 / 維持 '+v39GrappleUpkeep(unit,target,state),
    targetId:target.id,disabled:blocked});
  return actions;
}

export function resolveV39GrappleAction(state,map,playerId,unitId,key){
  const owner=state.players.find(p=>p.id===playerId);
  const unit=owner?.factionState.units.find(member=>member.id===unitId);
  const action=v39GrappleActions(state,unit,map).find(row=>row.key===key);
  if(!action||action.disabled)return null;
  let changed,message=action.label;
  if(key==='escape'){
    const {status}=resolveV39CurrentUnitAbilities(unit,{state,mapData:map});
    const reduction=v39GrappleEscapePower(unit,state,status);
    const ap=Number(unit.ap??unit.currentAp)-action.cost;
    const hold=unit.restraint;
    const removed=Math.min(reduction,hold.grappleValue);
    changed={...unit,ap,currentAp:ap,actionPoint:ap,lastActionTurn:state.timeline.turnNumber,
      restraint:{...hold,value:hold.value-removed,grappleValue:hold.grappleValue-removed}};
    if(!changed.restraint.grappleValue||!inspectV39Restraint(changed).stage)changed=releaseV39Grapple(changed);
    message+=' / AP-'+action.cost+' / '+(changed.restraint?.grapplerId?'拘束残り '+Math.ceil(changed.restraint.value):'脱出成功');
  }
  const replace=member=>changed?(member.id===unit.id?changed:member)
    :(member.id===action.targetId?releaseV39Grapple(member):member);
  return {message,players:state.players.map(p=>({...p,factionState:{...p.factionState,units:p.factionState.units.map(replace)}})),
    enemies:state.enemies?.map(replace),neutralVillages:state.neutralVillages?.map(v=>({...v,defenseUnits:v.defenseUnits?.map(replace)}))};
}
