// A variant belongs to the original species, independent of the material or previous variant.
export function gachaEvolutionKey(main,outcome){
  if(!outcome?.className)return "";
  if(outcome.replaceBaseClass)return `result:${outcome.className}`;
  return main?.race?`variant:${main.race}:${outcome.className}`:"";
}

export function gachaFusionHistory(saved,units){
  if(Array.isArray(saved))return [...new Set(saved.filter(key=>typeof key==="string"&&key))];
  // Older draws also carry recipeName and levelsByClass. Neither alone proves a fusion.
  const keys=new Set();
  for(const unit of units){
    const growth=unit.fusionGrowth;
    if(!growth)continue;
    if(growth.recipeName&&(growth.sourceIds?.length||growth.priorSpecies?.length)){
      keys.add(`result:${growth.recipeName}`);
    }
    if(unit.race&&growth.gachaAppearance&&growth.levelsByClass?.[growth.gachaAppearance]>0){
      keys.add(gachaEvolutionKey(unit,{className:growth.gachaAppearance}));
    }
  }
  return [...keys];
}
