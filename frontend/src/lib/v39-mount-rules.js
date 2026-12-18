import {getHexNeighborCoords} from "./hex-grid.js";
import {getV39UnitFootprint} from "./v39-unit-footprint.js";
import {canUnitEnterV39Tile} from "./v39-terrain-traversal.js";

const alive=unit=>!!unit&&Number(unit.hp??unit.currentHp)>0&&unit.state!=="死亡";
const world=unit=>unit.worldId||"surface";

export function resolveV39MountedPair(faction,unitId){
  const units=faction?.units??[];
  const selected=units.find(unit=>unit.id===unitId);
  const rider=selected?.mountId?selected:units.find(unit=>unit.id===selected?.riderId);
  const mount=units.find(unit=>unit.id===rider?.mountId);
  if(!alive(rider)||!alive(mount)||mount.riderId!==rider.id||world(rider)!==world(mount))return null;
  return {rider,mount};
}

export function mountV39Unit(faction,riderId,mountId){
  const rider=faction.units.find(unit=>unit.id===riderId);
  const mount=faction.units.find(unit=>unit.id===mountId);
  if(!alive(rider)||!alive(mount)||rider===mount||world(rider)!==world(mount)
    ||rider.mountId||rider.riderId||mount.mountId||mount.riderId||rider.boardingPilot||mount.boardingPilot)return null;
  return {...faction,units:faction.units.map(unit=>{
    if(unit===rider)return {...unit,mountId:mount.id,x:mount.x,y:mount.y,position:[mount.x,mount.y]};
    if(unit===mount)return {...unit,riderId:rider.id};
    return unit;
  })};
}

export function releaseV39Mount(faction,unitId){
  const pair=resolveV39MountedPair(faction,unitId);
  if(!pair)return faction;
  return {...faction,units:faction.units.map(unit=>{
    if(unit.id===pair.rider.id){const {mountId,...rest}=unit;return rest;}
    if(unit.id===pair.mount.id){const {riderId,...rest}=unit;return rest;}
    return unit;
  })};
}

export function dismountV39Unit(state,map,playerId,unitId){
  const player=state.players.find(row=>row.id===playerId);
  const pair=resolveV39MountedPair(player?.factionState,unitId);
  if(!pair||state.activePlayerId!==playerId)return {ok:false,state,reason:"騎乗中の個体を選択してください"};
  const occupied=new Set([...state.players.flatMap(row=>row.factionState.units),...(state.enemies??[]),
    ...(state.neutralVillages??[]).flatMap(village=>village.defenseUnits??[])]
    .filter(unit=>alive(unit)&&unit.id!==pair.rider.id&&world(unit)===world(pair.mount))
    .flatMap(unit=>getV39UnitFootprint(unit,map,state).map(tile=>`${tile.x},${tile.y}`)));
  const destination=getHexNeighborCoords(map.w,map.h,pair.mount.x,pair.mount.y,map.worldWrapEnabled===true)
    .find(tile=>getV39UnitFootprint(pair.rider,map,state,tile).every(point=>
      !occupied.has(`${point.x},${point.y}`)&&canUnitEnterV39Tile(map,point.x,point.y,pair.rider)));
  if(!destination)return {ok:false,state,reason:"降車先の空きマスがありません"};
  const faction=releaseV39Mount(player.factionState,unitId);
  return {ok:true,state:{...state,players:state.players.map(row=>row===player?{...row,factionState:{
    ...faction,units:faction.units.map(unit=>unit.id===pair.rider.id?{...unit,x:destination.x,y:destination.y,position:[destination.x,destination.y]}:unit)
  }}:row)}};
}

export function reconcileV39MountedPairs(faction){
  const units=faction?.units??[];
  const next=units.map(unit=>{
    if(!unit.mountId&&!unit.riderId)return unit;
    const pair=resolveV39MountedPair(faction,unit.id);
    if(pair){
      if(unit.id===pair.rider.id&&(unit.x!==pair.mount.x||unit.y!==pair.mount.y)){
        return {...unit,x:pair.mount.x,y:pair.mount.y,position:[pair.mount.x,pair.mount.y]};
      }
      return unit;
    }
    const {mountId,riderId,...rest}=unit;
    return rest;
  });
  return next.some((unit,index)=>unit!==units[index])?{...faction,units:next}:faction;
}
