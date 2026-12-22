import {getV39PassiveRows} from './v39-passive-rules.js';

const recovering = '不滅再生中';

// Nonpositive HP keeps the unit out of the existing action, target and victory lists.
// Only corpse processing and turn regeneration need to distinguish it from death.
export const isV39RevenantDown = unit => unit?.state === recovering;

export function v39RevenantDownPatch(unit, hp) {
  if (!(hp <= 0) || !(Number(unit?.hp ?? unit?.currentHp) > 0) || unit.state === '死亡') return null;
  const maxHp = Number(unit.maxHp ?? unit.status?.HP);
  if (!(maxHp > 0) || hp * 10 < -maxHp) return null;
  if (!getV39PassiveRows(unit).some(row => row.効果 === '不滅（レヴナント）')) return null;
  return {hp, currentHp:hp, state:recovering};
}

export function regenerateV39Revenant(unit, healing) {
  const hp = Math.min(Number(unit.maxHp ?? unit.status?.HP), Number(unit.hp ?? unit.currentHp) + healing);
  return {...unit, hp, currentHp:hp, state:hp >= 1 ? '生存' : recovering};
}
