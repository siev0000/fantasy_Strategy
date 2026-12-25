import {v39HexRay} from './v39-combat-ray.js';
import {getV39ActionBlock} from './v39-control-status.js';
import {isV39UnitWaiting} from './v39-unit-action-rules.js';
import {applyV39SquadMovement,resolveV39SquadMovementGroup} from './v39-squad-movement-rules.js';
import {collectV39MovementOccupancy} from './v39-movement-occupancy-rules.js';
import {getV39AttackFootprint,getV39UnitFootprint,isV39FootprintOnMap,v39FootprintKey,v39MapHexDistance} from './v39-unit-footprint.js';
import {canUnitEnterV39Tile,resolveV39UnitMovementStepCost,resolveV39UnitMovementValue,resolveV39UnitWeatherMovement} from './v39-terrain-traversal.js';
import {V39_SQUAD_MOVEMENT_BALANCE} from './v39-gameplay-balance.js';
import {hasV39CaveLineOfSight} from './v39-cave-spatial-rules.js';
import {resolveAttackApCost,resolveAttackRange} from './v39-combat-engine.js';
import {getV39UnitCast,isV39PaidCastRelease,v39OpeningAp} from './v39-casting-rules.js';
import {resolveV39ChargePlan,resolveV39RetreatPercent,v39MinimumChargeDistance} from './v39-charge-rules.js';
import {resolveV39PassiveContext} from './v39-passive-rules.js';
import {resolveV39CurrentUnitAbilities} from './v39-current-unit-abilities.js';

export function planV39ChargePower(unit,row,distance,state,map){
  const actor=resolveV39CurrentUnitAbilities(unit,{state,mapData:map});
  const action=row.系統==='突撃'?resolveV39PassiveContext(actor,row,{mapData:map}).action:row;
  return resolveV39ChargePlan(action,distance);
}

export function attackMovementValue(mover,state,map){
  const current=resolveV39CurrentUnitAbilities(mover,{state,mapData:map});
  if(map?.isGachaAirborne?.(mover))return Math.floor(resolveV39UnitWeatherMovement(current,map).flight);
  // 通常の移動AP計算に使う最低値1を移動可否の判定には使わない。
  if(resolveV39UnitMovementValue(current,{minimum:0})===0)return 0;
  return Math.floor(resolveV39UnitWeatherMovement(current,map).movement);
}

// 射線上だけを進む。通常移動の最短経路では障害物や高コスト地形を迂回できてしまう。
function* straightSteps(state,map,unit,target,reserve,retreatPercent){
  const owner=state.players?.find(p=>p.factionState?.units?.some(u=>u.id===unit.id));
  if(!owner&&!state.enemies?.some(u=>u.id===unit.id))return;
  const faction=owner?.factionState??{units:state.enemies};
  const group=resolveV39SquadMovementGroup(faction,unit.id,{followFormation:false,actorOnly:true});
  if(!group.ok)return;
  const mover=group.participants[0],turn=state.timeline?.turnNumber;
  if(isV39UnitWaiting(mover,turn)||getV39ActionBlock(mover,turn,'move'))return;
  const movement=attackMovementValue(mover,state,map);
  if(!movement)return;
  const limit=retreatPercent?Math.floor(movement*retreatPercent/(100*V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile)):null;
  if(limit===0)return;
  const budget=group.moveAp-(mover.id===unit.id?reserve:0);
  const occupied=collectV39MovementOccupancy({...state,activePlayerId:owner?.id??state.activePlayerId},
    group.occupancyParticipantIds??group.participantIds,map);
  const path=[{x:unit.x,y:unit.y}],frames=[group.positions];
  let cost=0,from=getV39UnitFootprint(mover,map,state);
  for(const point of v39HexRay(map,unit,target,limit,{reverse:!!retreatPercent})){
    const to=getV39UnitFootprint(mover,map,state,point);
    const overlaps=to.some(p=>occupied.stopBlocked.has(v39FootprintKey(p)));
    if(!isV39FootprintOnMap(to,map)||overlaps&&!map.isGachaAirborne?.(mover)
      ||to.some(p=>occupied.blocked.has(v39FootprintKey(p))||!canUnitEnterV39Tile(map,p.x,p.y,mover)))break;
    cost+=Math.max(...to.map((p,i)=>resolveV39UnitMovementStepCost(map,from[i].x,from[i].y,p.x,p.y,mover,state)));
    if(!Number.isFinite(cost)||cost>budget)break;
    path.push(point);
    const positions=[{id:mover.id,...point}];
    frames.push(positions);
    from=to;
    if(overlaps)continue;
    // The last legal landing may precede an occupied section of the flight path.
    const end=path.length,stepCost=cost;
    yield {point,cost,path,apply(){
      const moved=applyV39SquadMovement(faction,group,{...point,positions,frames:frames.slice(0,end)},stepCost,state);
      if(!moved.ok)return null;
      const next=owner?{...state,players:state.players.map(p=>p===owner?{...p,factionState:moved.faction}:p)}
        :{...state,enemies:moved.faction.units};
      return {state:next,unit:moved.faction.units.find(u=>u.id===unit.id),path:path.slice(0,end),cost:stepCost};
    }};
  }
}

export function planV39Retreat(state,map,unit,row,target,reserve=0){
  const percent=resolveV39RetreatPercent(row);
  if(!percent||!target||!unit||!(Number(unit.hp??unit.currentHp)>0))return null;
  let last;
  for(const step of straightSteps(state,map,unit,target,reserve,percent))last=step;
  return last?.apply()??null;
}

export function planV39FieldCharge(state,map,unit,row,target){
  const pending=getV39UnitCast(state,unit.id);
  const paid=isV39PaidCastRelease(pending,unit.id,row.名前,state.timeline?.turnNumber);
  const ap=paid?0:v39OpeningAp(unit,resolveAttackApCost(row,unit));
  if(Number(unit.ap??unit.currentAp)<ap)return null;
  const range=resolveAttackRange(row,unit,map,state);
  const reaches=actor=>getV39AttackFootprint(actor,map,state).some(p=>v39MapHexDistance(map,p,target)<=range
    &&hasV39CaveLineOfSight(map,p,target,{ignorePlacedWalls:true,showWall:true}));
  const minimum=v39MinimumChargeDistance(row);
  if(!minimum&&reaches(unit))return {state,unit,cost:0,path:[{x:unit.x,y:unit.y}]};
  for(const step of straightSteps(state,map,unit,target,ap,0)){
    if(step.path.length-1<minimum||!reaches({...unit,...step.point}))continue;
    const moved=step.apply();
    if(!moved||!(Number(moved.unit.hp??moved.unit.currentHp)>0)||!paid&&Number(moved.unit.ap??moved.unit.currentAp)<v39OpeningAp(moved.unit,resolveAttackApCost(row,moved.unit)))return null;
    return moved;
  }
  return null;
}

export function planV39ChargeAgainstUnit(state,map,unit,row,target){
  for(const tile of getV39AttackFootprint(target,map,state).sort((a,b)=>v39MapHexDistance(map,unit,a)-v39MapHexDistance(map,unit,b))){
    const move=planV39FieldCharge(state,map,unit,row,tile);
    if(move)return {...move,tile};
  }
  return null;
}
