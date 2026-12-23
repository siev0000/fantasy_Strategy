export function normalizeV39HitEffect(raw = {}) {
  return { hitEffectMode:['common','specified'].includes(raw.hitEffectMode)?raw.hitEffectMode:'none',
    hitEffectName:typeof raw.hitEffectName==='string'?raw.hitEffectName.trim():'' };
}

export function resolveV39AttackEffectCount(entries, configuredCount = 1) {
  if (!Array.isArray(entries)) return 1;
  const actualCount = entries.reduce((max,entry) => {
    if (entry.forcedMovementCollision || entry.chainStage > 0) return max;
    const hits = entry.hitResults?.filter(hit => !(hit.chainStage > 0)).length ?? 0;
    return Math.max(max,hits);
  },0);
  return actualCount || Math.max(1,Math.floor(Number(configuredCount) || 1));
}

export function resolveV39HitTargets(entries = [],resolvePoint) {
  const found = new Map();
  for(const entry of entries){
    const hits=entry?.hitResults;
    const hit=Array.isArray(hits)?hits.some(item=>item.hit===true):Number(entry?.total)>0;
    if(!hit || !Number.isFinite(entry.x) || !Number.isFinite(entry.y))continue;
    const point=resolvePoint?.(entry);
    const tile={x:entry.x,y:entry.y};
    // Multiple fighters can share a column at different altitudes.
    if(point)found.set(`body:${point.x},${point.y}`,{...tile,point});
    else found.set(`${entry.x},${entry.y}`,tile);
  }
  return [...found.values()];
}
