export const V39_REDUCTION_KEYS=Object.freeze({
  物理軽減:['物理耐性'],
  魔法軽減:['魔法耐性'],
  遠隔軽減:['射撃耐性','遠隔耐性','射撃軽減']
});
export function normalizeV39ReductionKey(key){
  return Object.keys(V39_REDUCTION_KEYS).find(name=>name===key||V39_REDUCTION_KEYS[name].includes(key))||key;
}
export const isV39FlatReduction=key=>Object.hasOwn(V39_REDUCTION_KEYS,normalizeV39ReductionKey(key));
export function readV39ReductionField(record,key){
  const name=normalizeV39ReductionKey(key);
  for(const candidate of [name,...(V39_REDUCTION_KEYS[name]||[])]){
    if(record?.[candidate]!==null&&record?.[candidate]!==undefined)return record[candidate];
  }
  return undefined;
}
export const V39_RESISTANCE_MAX=100;

export function combineV39Resistance(key,...values){
  const numbers=values.map(Number).filter(value=>Number.isFinite(value)&&value!==0);
  if(isV39FlatReduction(key))return numbers.reduce((sum,value)=>sum+value,0);
  return numbers.length?Math.min(V39_RESISTANCE_MAX,Math.max(...numbers)):0;
}

export function mergeV39Resistances(...sources){
  const result={};
  for(const source of sources)for(const [key,value] of Object.entries(normalizeV39ReductionFields(source))){
    result[key]=combineV39Resistance(key,result[key],value);
  }
  return result;
}

export function readV39UnitResistance(unit,key){
  const status=readV39ReductionField(unit?.status,key);
  const resistance=readV39ReductionField(unit?.resistances,key);
  return isV39FlatReduction(key)?status??resistance:combineV39Resistance(key,status,resistance);
}
// Canonical fields take precedence when a save contains both old and new names.
export function normalizeV39ReductionFields(record={}){
  const result={...record};
  for(const [key,aliases] of Object.entries(V39_REDUCTION_KEYS)){
    const value=readV39ReductionField(record,key);
    for(const alias of aliases)delete result[alias];
    if(value!==undefined)result[key]=value;
  }
  return result;
}
