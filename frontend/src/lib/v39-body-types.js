import {classData,enemyCatalogData} from './game-data-registry.js';
import {resolveV39RaceDefinition} from './v39-race-definitions.js';
import {normalizeV39BodyShape} from './v39-body-shapes.js';

const priority=['影体','霊体','精霊体','人造','合成','生体'];
const typesByAbilityClass=new Map(classData.filter(row=>row.体分類).map(row=>[row.名前,resolveV39BodyType(row.体分類)]));
const shapesByClass=new Map(classData.filter(row=>row.体型).map(row=>[row.名前,normalizeV39BodyShape(row.体型,row.名前)]));
const shapesBySpecies=new Map(),shapesBySource=new Map();
for(const row of enemyCatalogData){
  const shape=normalizeV39BodyShape(row.体型,row.種族名);
  if(!shape)continue;
  shapesBySpecies.set(row.種族名,shape);
  if(row.ID)shapesBySource.set(row.ID,shape);
}

// Use catalog identity, never a player-edited display name.
export function resolveV39UnitBodyShape(unit){
  const species=unit?.fusionGrowth?.recipeName||unit?.fusionGrowth?.gachaCatalogName||unit?.strongFusionResultName
    ||unit?.summon?.catalogName||unit?.summonGrowth?.catalogName;
  const race=unit?.race??unit?.種族;
  const className=resolveV39RaceDefinition(race)?.className??race;
  return shapesBySpecies.get(species)||shapesBySource.get(unit?.sourceDefinitionId)
    ||shapesByClass.get(className)||normalizeV39BodyShape(unit?.bodyShape,species||className);
}

export function resolveV39BodyType(candidates) {
  const types=String(candidates??'').split(/[/／]/u).map(type=>type.trim());
  return priority.find(type=>types.includes(type))??null;
}

export function resolveV39UnitBaseBodyType(unit) {
  const race=unit?.race??unit?.種族;
  const abilityClass=resolveV39RaceDefinition(race)?.className??race;
  return resolveV39BodyType(unit?.baseBodyType)
    ??typesByAbilityClass.get(abilityClass)
    ??'生体';
}
