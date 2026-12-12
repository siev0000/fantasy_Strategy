import {scaleV39TransformationHp} from './v39-transformation.js';
import {resolveV39DefenseFootprint,v39DefenseNeighbors} from './v39-defense-rules.js';
import {getV39GeneratedWeapon} from './v39-generated-weapon.js';

export const isV39SustainedSkill = row => String(row?.効果時間 ?? '').trim() === '持続';
export const isV39SustainedTornado = row => isV39SustainedSkill(row) && String(row?.効果 ?? '').split(/[\s/／,，、|]+/u).includes('竜巻');
export const v39TornadoTiles = (map,area) => resolveV39DefenseFootprint(map,area.center,{範囲:'三角形'},area.facing);
export function moveV39SustainedTornado(map,area){
  if(!area.moving)return area;
  const next=v39DefenseNeighbors(area.center)[area.facing];
  if(!next||!map?.grid?.[next.y]?.[next.x])return area;
  return {...area,center:{x:next.x,y:next.y}};
}

export function v39SustainCost(row) {
  return {
    ap: Math.ceil(Math.max(0, Number(row?.AP消費) || 0) / 2),
    hp: Math.ceil(Math.max(0, Number(row?.HP消費) || 0) / 2)
  };
}

const generatedWeaponUpkeepAp = weapon => v39SustainCost({AP消費:weapon?.activationAp}).ap;

export function getV39SustainApByUnit(faction, turn) {
  const units = new Map((faction?.units ?? []).map(unit => [String(unit.id), unit]));
  const costs = new Map();
  for (const [id, unit] of units) {
    if (unit.state === '死亡' || Number(unit.hp ?? unit.currentHp) <= 0) continue;
    costs.set(id, generatedWeaponUpkeepAp(getV39GeneratedWeapon(unit)));
  }
  for (const [targetId, effects] of Object.entries(faction?.combatRuntime?.activeEffectsByUnitId ?? {})) {
    if (!units.has(targetId) || !Array.isArray(effects)) continue;
    for (const effect of effects) {
      if (!effect?.sustained || (effect.expiresAtTurn && effect.expiresAtTurn <= turn)) continue;
      const payerId = String(effect.sustainOwnerId || targetId);
      if (costs.has(payerId)) costs.set(payerId, costs.get(payerId) + v39SustainCost(effect.skillRow).ap);
    }
  }
  return costs;
}

export function cancelV39SustainedEffect(player, unitId, key, skillName, turn) {
  const faction=player.factionState;
  const target=faction.units.find(unit=>unit.id===unitId);
  if (!target || Number(target.hp??target.currentHp)<=0) return null;
  const replaceUnit=next=>faction.units.map(unit=>unit.id===unitId?next:unit);
  if (key==='weapon') {
    if (getV39GeneratedWeapon(target)?.name!==skillName) return null;
    return {...faction,units:replaceUnit({...target,generatedWeapon:null})};
  }
  const runtime=faction.combatRuntime||{},effects=runtime.activeEffectsByUnitId?.[unitId]||[];
  const index=Number(key),effect=effects[index];
  if (!effect?.sustained || effect.skillName!==skillName || effect.expiresAtTurn&&effect.expiresAtTurn<=turn
    || !faction.units.some(unit=>unit.id===(effect.sustainOwnerId||unitId))) return null;
  const activeEffectsByUnitId={...runtime.activeEffectsByUnitId};
  const remaining=effects.filter((_,i)=>i!==index);
  if (remaining.length) activeEffectsByUnitId[unitId]=remaining;
  else delete activeEffectsByUnitId[unitId];
  const units=effect.stackGroup==='transformation'&&effect.baseMaxHp
    ? replaceUnit(scaleV39TransformationHp(target,effect.baseMaxHp)) : faction.units;
  return {...faction,units,combatRuntime:{...runtime,activeEffectsByUnitId}};
}

export function advanceV39SustainedEffects(player, resolveNextTurnAp) {
  const faction = player.factionState;
  const runtime = faction?.combatRuntime || {};
  const effectsById = { ...(runtime.activeEffectsByUnitId || {}) };
  let changed = false;
  const unitById = new Map((faction?.units || []).map(unit => [unit.id,unit]));
  // 竜巻などのターン終了処理が済むまで、回復対象の現在APは先に更新しない。
  const nextTurnAp = new Map();
  const availableAp = unit => {
    if (!nextTurnAp.has(unit.id)) nextTurnAp.set(unit.id,resolveNextTurnAp(unit));
    const budget = nextTurnAp.get(unit.id);
    return budget == null
      ? Number(unit.ap ?? unit.currentAp) || 0
      : Math.max(0,budget-(Number(unit.sustainApPaid)||0));
  };
  const payAp = (unit,cost,ap) => {
    if (nextTurnAp.get(unit.id) == null) {
      const remaining = ap-cost;
      return {...unit,ap:remaining,currentAp:remaining,actionPoint:remaining};
    }
    return {...unit,sustainApPaid:(Number(unit.sustainApPaid)||0)+cost};
  };
  for (const [targetId,effects] of Object.entries(effectsById)) {
    if (!Array.isArray(effects) || !effects.some(effect => effect.sustained)) continue;
    const remaining = [];
    let restoreMaxHp = null;
    for (const effect of effects) {
      if (!effect.sustained) { remaining.push(effect); continue; }
      const payerId=effect.sustainOwnerId || targetId;
      const payer=unitById.get(payerId);
      const cost = v39SustainCost(effect.skillRow);
      const hp=Number(payer?.hp ?? payer?.currentHp) || 0;
      const ap=payer&&hp>0?availableAp(payer):0;
      if (payer && unitById.has(targetId) && hp > 0 && ap >= cost.ap && hp > cost.hp) {
        unitById.set(payerId,{...payAp(payer,cost.ap,ap),hp:hp-cost.hp,currentHp:hp-cost.hp});
        remaining.push(effect);
        changed = true;
      } else {
        if (effect.stackGroup === 'transformation') restoreMaxHp = effect.baseMaxHp;
        changed = true;
      }
    }
    if (remaining.length) effectsById[targetId] = remaining;
    else delete effectsById[targetId];
    if (restoreMaxHp)unitById.set(targetId,scaleV39TransformationHp(unitById.get(targetId),restoreMaxHp));
  }
  const units=(faction?.units || []).map(({id})=>{
    const unit=unitById.get(id);
    if (!unit.generatedWeapon) return unit;
    const weapon=getV39GeneratedWeapon(unit);
    const cost=generatedWeaponUpkeepAp(weapon);
    const ap=weapon?availableAp(unit):0;
    changed=true;
    if (!weapon || ap<cost) return {...unit,generatedWeapon:null};
    return payAp(unit,cost,ap);
  });
  return changed ? { ...player, factionState:{...faction,units,combatRuntime:{...runtime,activeEffectsByUnitId:effectsById}} } : player;
}
