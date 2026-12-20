import { toFiniteNumber as number } from "./finite-number.js";
import { V39_SQUAD_MOVEMENT_BALANCE } from "./v39-gameplay-balance.js";
import {getV39ActionBlock} from './v39-control-status.js';
import { getV39SquadUnitIds, normalizeV39SquadLogistics,resolveV39CargoLoad } from "./v39-logistics-state.js";
import {tradeSpeed} from './v39-trade-state.js';
import { getHexNeighborCoords } from "./hex-grid.js";
import { canUnitEnterV39Tile } from "./v39-terrain-traversal.js";
import { resolveV39CaveFormation, advanceV39RelativeCaveFormation, assignV39CaveFormationStep } from "./v39-cave-formation-rules.js";
import {v39SquadMoveMode} from './v39-squad-coordination.js';
import {applyV39DisasterMovementDamage} from './v39-disaster-damage.js';
import {resolveV39MountedPair,reconcileV39MountedPairs} from './v39-mount-rules.js';

const text = (value, fallback = "") => String(value ?? "").trim() || fallback;
const integer = (value, fallback = 0) => Math.floor(number(value, fallback));

function unitId(unit) {
  return text(unit?.id || unit?.unitId || unit?.characterId);
}

function isLivingUnit(unit) {
  return !!unit
    && text(unit?.state || unit?.statusName) !== "死亡"
    && number(unit?.hp ?? unit?.currentHp, 0) > 0;
}

function unitMovement(unit) {
  const candidates = [unit?.status?.移動, unit?.移動, unit?.movement, unit?.moveRange, unit?.move];
  for (const value of candidates) {
    if (value === null || value === undefined || value === "") continue;
    if (Number.isFinite(Number(value))) return Math.max(1, integer(value, V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile));
  }
  return V39_SQUAD_MOVEMENT_BALANCE.moveStatPerTile;
}

function firstFiniteApValue(values, fallback = 0) {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return Math.floor(parsed);
  }
  return fallback;
}

function unitMaxAp(unit) {
  return Math.max(0, firstFiniteApValue([
    unit?.maxAp,
    unit?.maxActionPoint,
    unit?.status?.AP
  ], 100));
}

export function unitCurrentAp(unit) {
  return Math.max(0, firstFiniteApValue([
    unit?.ap,
    unit?.currentAp,
    unit?.actionPoint
  ], unitMaxAp(unit)));
}

function embeddedSquadMemberIds(unit) {
  return (Array.isArray(unit?.squads) ? unit.squads : [])
    .map(row => text(row?.memberId || row?.id))
    .filter(Boolean);
}

function offsetToAxial(x, y) {
  const row = integer(y);
  return { q:integer(x) - ((row - (row & 1)) / 2), r:row };
}

function axialToOffset(q, r) {
  const row = integer(r);
  return { x:integer(q) + ((row - (row & 1)) / 2), y:row };
}

export function translateV39SquadFormation(group = {}, target = {}) {
  const anchor = offsetToAxial(group?.x, group?.y);
  const destination = offsetToAxial(target?.x, target?.y);
  const deltaQ = destination.q - anchor.q;
  const deltaR = destination.r - anchor.r;
  return (Array.isArray(group?.participants) ? group.participants : []).map(unit => {
    const current = offsetToAxial(unit?.x, unit?.y);
    return { id:unitId(unit), ...axialToOffset(current.q + deltaQ, current.r + deltaR) };
  });
}

function resolveSquadRecord(faction, selected) {
  const selectedId = unitId(selected);
  const selectedSquadId = text(selected?.squadId);
  const squads = Array.isArray(faction?.squads) ? faction.squads : [];
  return squads.find(squad => {
    const squadId = text(squad?.id || squad?.squadId);
    if (!squadId || squadId === "solo" || squadId === "単独") return false;
    return squadId === selectedSquadId || getV39SquadUnitIds(squad).includes(selectedId);
  }) || null;
}

function resolveParticipantIds(faction, selected, squad) {
  const selectedId = unitId(selected);
  const units = Array.isArray(faction?.units) ? faction.units : [];
  const squadId = text(squad?.id || selected?.squadId);
  let ids = squad ? getV39SquadUnitIds(squad) : [];
  if (!ids.length && squadId && squadId !== "solo" && squadId !== "単独") {
    ids = units.filter(unit => text(unit?.squadId) === squadId).map(unitId);
  }
  if (!ids.length && text(selected?.squadLeaderId)) {
    const leaderId = text(selected.squadLeaderId);
    const leader = units.find(unit => unitId(unit) === leaderId) || null;
    ids = [leaderId, ...embeddedSquadMemberIds(leader)];
  }
  if (!ids.length && embeddedSquadMemberIds(selected).length) {
    ids = [selectedId, ...embeddedSquadMemberIds(selected)];
  }
  return [...new Set((ids.length ? ids : [selectedId]).map(text).filter(Boolean))];
}

// 選択キャラとは独立した移動先頭。旧セーブは登録順の先頭へ移行する。
export function resolveV39MovementLeader(squad, participants = []) {
  return participants.find(unit => unitId(unit) === text(squad?.movementLeaderId))
    || getV39SquadUnitIds(squad).map(id => participants.find(unit => unitId(unit) === id)).find(Boolean)
    || participants[0];
}

export function resolveV39SquadMovementGroup(faction = {}, selectedUnitId = "", options = {}) {
  const followFormation = options.followFormation ?? options.caveFormation ?? true;
  const units = Array.isArray(faction?.units) ? faction.units : [];
  const selectedId = text(selectedUnitId);
  const selected = units.find(unit => unitId(unit) === selectedId) || null;
  if (!selected) return { ok:false, reason:"移動対象が見つかりません。" };
  if (!isLivingUnit(selected)) return { ok:false, reason:"死亡したユニットは移動できません。" };
  const mounted=resolveV39MountedPair(faction,selectedId);
  if(mounted){
    const {rider,mount}=mounted;
    const ap=unitCurrentAp(mount);
    return {ok:true,squadId:`mount:${mount.id}`,squad:null,isSquad:false,selected,leader:mount,
      followFormation:false,participants:[mount],participantIds:[mount.id],
      occupancyParticipantIds:[mount.id,rider.id],mountedRiderId:rider.id,
      positions:[{id:mount.id,x:mount.x,y:mount.y}],x:mount.x,y:mount.y,movement:unitMovement(mount),
      moveApMax:unitMaxAp(mount),moveAp:ap,apLimitedBy:{unitId:mount.id,name:mount.name,ap}};
  }

  const instructors=new Set([...Object.values(faction.recruitInstructorByTile || {}),...Object.values(faction.recruitInstructorTransfers || {})].map(row=>row.unitId));
  const automatic = unit => !!unit.transportAssignment || !!unit.tradeAssignment || !!unit.caveDuty || instructors.has(unitId(unit));
  const detached=options.actorOnly||automatic(selected)||v39SquadMoveMode(selected)!=='follow';
  const squad = detached ? null : resolveSquadRecord(faction, selected);
  const participantIds = detached ? [selectedId] : resolveParticipantIds(faction, selected, squad);
  const participantSet = new Set(participantIds);
  const participants = units.filter(unit => participantSet.has(unitId(unit)) && isLivingUnit(unit)
    && (unit.worldId||"surface") === (selected.worldId||"surface")
    && !resolveV39MountedPair(faction,unitId(unit))
    && (unitId(unit) === selectedId || !automatic(unit)&&v39SquadMoveMode(unit)==='follow'));
  if (!participants.length) return { ok:false, reason:"移動可能な部隊員がいません。" };
  const cargoSquad=squad||(faction.squads||[]).find(row=>row.unitIds?.includes(selectedId));
  const load=(squad?resolveV39CargoLoad(cargoSquad?.cargo):0)+participants.reduce((sum,unit)=>sum+resolveV39CargoLoad(cargoSquad?.cargoByUnitId?.[unit.id]),0);
  const speed=tradeSpeed(participants,load,{players:[{factionState:faction}]});
  if(speed<=0)return {ok:false,reason:'積載超過で移動速度0%です。荷下ろし・積み替えが必要です。'};
  for(let i=0;i<participants.length;i++)participants[i]={...participants[i],cargoSpeedMultiplier:speed};

  const leader = followFormation ? resolveV39MovementLeader(squad, participants)
    : participants.find(unit => unitId(unit) === getV39SquadUnitIds(squad)[0]) || selected || participants[0];
  if (followFormation && leader?.movementHold) return {ok:false,reason:"移動先頭がその場待機中です。解除するか、先頭を変更してください。"};
  if (followFormation) {
    for(let index=participants.length-1;index>=0;index--) if(participants[index].movementHold) participants.splice(index,1);
  }
  if (followFormation) {
    const order = [unitId(leader), ...participantIds.filter(id => id !== unitId(leader))];
    participants.sort((left, right) => order.indexOf(unitId(left)) - order.indexOf(unitId(right)));
  }
  const x = integer(leader?.x, -1);
  const y = integer(leader?.y, -1);
  if (x < 0 || y < 0) return { ok:false, reason:"部隊位置が未確定です。" };
  if (participants.some(unit => integer(unit?.x, -1) < 0 || integer(unit?.y, -1) < 0)) {
    return { ok:false, reason:"部隊員の位置が未確定です。" };
  }

  const isSquad = !!squad || participants.length > 1;
  const squadId = isSquad
    ? text(squad?.id || selected?.squadId || participants[0]?.squadId, `squad-${unitId(participants[0])}`)
    : `solo:${selectedId}`;
  const moveApMax = participants.reduce(
    (minimum, unit) => Math.min(minimum, unitMaxAp(unit)),
    Number.POSITIVE_INFINITY
  );
  const participantAp = participants.map(unit => ({ unit, ap:unitCurrentAp(unit) }));
  const moveAp = participantAp.reduce(
    (minimum, row) => Math.min(minimum, row.ap),
    Number.POSITIVE_INFINITY
  );
  const apLimitedBy = participantAp.reduce(
    (limited, row) => !limited || row.ap < limited.ap ? row : limited,
    null
  );
  const movement = participants.reduce((minimum, unit) => Math.min(minimum, unitMovement(unit)), Number.POSITIVE_INFINITY);
  return {
    ok:true,
    squadId,
    squad,
    isSquad,
    selected,
    leader,
    followFormation,
    ...(followFormation ? resolveV39CaveFormation(squad || {},participants.map(unitId)) : {}),
    participants,
    participantIds:participants.map(unitId),
    positions:participants.map(unit => ({ id:unitId(unit), x:integer(unit?.x), y:integer(unit?.y) })),
    x,
    y,
    movement:Number.isFinite(movement) ? movement : 1,
    moveApMax:Number.isFinite(moveApMax) ? moveApMax : V39_SQUAD_MOVEMENT_BALANCE.moveApMax,
    moveAp:Number.isFinite(moveAp) ? moveAp : 0,
    apLimitedBy:apLimitedBy ? {
      unitId:unitId(apLimitedBy.unit),
      name:text(apLimitedBy.unit?.name || apLimitedBy.unit?.displayName, unitId(apLimitedBy.unit)),
      ap:apLimitedBy.ap
    } : null
  };
}

export function advanceV39CaveFormation(data, formation, destination, group, occupied = new Set()) {
  if (group?.formationType) {
    const relative=advanceV39RelativeCaveFormation(data,formation,destination,group,occupied);
    if(relative)return relative;
    // 曲がった1マス通路では直線の相対スロットが岩壁になるため、通路沿いの縦列へ縮める。
  }
  const members = new Map(group.participants.map(unit => [unitId(unit), unit]));
  const key = tile => `${tile.x},${tile.y}`;
  const next = [{ ...formation[0], x:destination.x, y:destination.y }];
  for (let index = 1; index < formation.length; index++) {
    const current = formation[index], target = formation[index - 1];
    const member = members.get(current.id);
    const blocked = new Set([...occupied, ...next.map(key), ...formation.slice(index + 1).map(key)]);
    const queue = [{ ...current, first:null }], visited = new Set([key(current)]);
    let step = null;
    // 離れている後続も壁を抜けず、前のキャラの旧位置へ通路沿いに1歩だけ合流する。
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const node = queue[cursor];
      if (key(node) === key(target)) { step = node.first || current; break; }
      for (const tile of getHexNeighborCoords(data.w, data.h, node.x, node.y, !data.isUnderground && data.worldWrapEnabled === true)) {
        if (visited.has(key(tile)) || blocked.has(key(tile)) || !canUnitEnterV39Tile(data, tile.x, tile.y, member)) continue;
        visited.add(key(tile));
        queue.push({ ...tile, first:node.first || tile });
      }
    }
    if (!step) return assignV39CaveFormationStep(data,formation,
      [{...destination,id:formation[0].id},...formation.slice(1).map((position,index)=>({...formation[index],id:position.id}))],
      group.participants,occupied);
    next.push({ id:current.id, x:step.x, y:step.y });
  }
  const destinations = new Set();
  for (const position of next) {
    const tileKey = key(position);
    if (destinations.has(tileKey) || occupied.has(tileKey)
      || !canUnitEnterV39Tile(data, position.x, position.y, members.get(position.id))) return null;
    destinations.add(tileKey);
  }
  return next;
}

export function applyV39SquadMovement(faction = {}, group = {}, target = {}, moveApCost = 0, state = null) {
  if (!group?.ok) return { ok:false, faction, reason:group?.reason || "部隊を確定できません。" };
  const turn=state?.timeline?.turnNumber;
  if(turn!=null&&group.participants?.some(unit=>getV39ActionBlock(unit,turn,'move'))){
    return {ok:false,faction,reason:'状態異常で移動できないキャラクターがいます。'};
  }
  const x = integer(target?.x, -1);
  const y = integer(target?.y, -1);
  const cost = Math.max(0, integer(moveApCost));
  if (x < 0 || y < 0) return { ok:false, faction, reason:"移動先が不正です。" };
  if (cost > group.moveAp) return {
    ok:false,
    faction,
    reason:group?.apLimitedBy?.name
      ? `${group.apLimitedBy.name}のAPが不足しています。`
      : "APが不足しています。"
  };

  const participantSet = new Set(group.participantIds);
  const targetPositions = Array.isArray(target?.positions) && target.positions.length
    ? target.positions
    : translateV39SquadFormation(group, target);
  const targetPositionById = new Map(targetPositions.map(row => [text(row?.id), {
    x:integer(row?.x, -1),
    y:integer(row?.y, -1)
  }]));
  if (group.participantIds.some(id => {
    const position = targetPositionById.get(id);
    return !position || position.x < 0 || position.y < 0;
  })) return { ok:false, faction, reason:"部隊員の移動先が不正です。" };
  const nextMoveAp = Math.max(0, group.moveAp-cost);
  let units = (Array.isArray(faction?.units) ? faction.units : []).map(unit => {
    if(unit.id===group.mountedRiderId){
      const position=targetPositionById.get(group.leader.id);
      return {...unit,x:position.x,y:position.y,position:[position.x,position.y],lastMovedTurn:turn??unit.lastMovedTurn};
    }
    if (!participantSet.has(unitId(unit))) return unit;
    const position = targetPositionById.get(unitId(unit));
    const ap = Math.max(0, unitCurrentAp(unit) - cost);
    const moved={ ...unit, x:position.x, y:position.y, position:[position.x,position.y], ap, currentAp:ap, actionPoint:ap };
    if(!state)return moved;
    const route=target.frames?target.frames.flatMap(frame=>frame.filter(row=>text(row.id)===unitId(unit))):[position];
    return applyV39DisasterMovementDamage({...moved,x:unit.x,y:unit.y},route,state).unit;
  });
  if(group.mountedRiderId){
    const horse=units.find(unit=>unit.id===group.leader.id);
    units=units.map(unit=>unit.id===group.mountedRiderId?{...unit,x:horse.x,y:horse.y,position:[horse.x,horse.y]}:unit);
  }
  let squadFound = false;
  const squads = (Array.isArray(faction?.squads) ? faction.squads : []).map(raw => {
    if (!group.isSquad || text(raw?.id || raw?.squadId) !== group.squadId) return raw;
    squadFound = true;
    return normalizeV39SquadLogistics({ ...raw, x, y,...(raw.rallyPoint?{rallyPoint:{x,y,worldId:group.selected.worldId||'surface'}}:{}) });
  });
  if (group.isSquad && !squadFound) {
    squads.push(normalizeV39SquadLogistics({
      id:group.squadId,
      label:text(group?.leader?.squadName, group.squadId),
      unitIds:[...group.participantIds],
      x,
      y
    }));
  }
  return { ok:true, faction:reconcileV39MountedPairs({ ...faction, units, squads }), moveAp:nextMoveAp };
}

export function restoreV39SquadMovementForTurn(faction = {}) {
  // 移動と戦闘は同じAPを使う。共通AP自体の回復はターン処理の restoreUnitForTurn が行う。
  return { ...faction };
}

if (typeof window !== "undefined") {
  window.resolveV39SquadMovementGroup = resolveV39SquadMovementGroup;
  window.applyV39SquadMovement = applyV39SquadMovement;
  window.translateV39SquadFormation = translateV39SquadFormation;
  window.restoreV39SquadMovementForTurn = restoreV39SquadMovementForTurn;
}
