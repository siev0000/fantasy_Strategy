import {V39_RESISTANCE_MAX,isV39FlatReduction} from './v39-reduction-keys.js';

export function resolveV39ResistanceReduction(power,level,resistance,penetration=0,key='') {
  const n=value=>Number.isFinite(Number(value))?Number(value):0;
  const baseResistance=isV39FlatReduction(key)?n(resistance):Math.min(V39_RESISTANCE_MAX,n(resistance));
  const effectiveResistance=Math.max(0,baseResistance-Math.max(0,n(penetration)));
  const resistanceRate=isV39FlatReduction(key)?0:Math.min(1,effectiveResistance/100);
  const targetLevel=Math.max(1,Math.floor(n(level)||1));
  const levelReduction=targetLevel/10*effectiveResistance;
  return {effectiveResistance,resistanceRate,targetLevel,levelReduction,reducedPower:Math.max(0,n(power)-levelReduction)};
}
