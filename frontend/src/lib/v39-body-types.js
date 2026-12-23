import {classData,enemyCatalogData} from './game-data-registry.js';
import {resolveV39RaceDefinition} from './v39-race-definitions.js';

const priority=['影体','霊体','精霊体','人造','合成','生体'];
const typesByAbilityClass=new Map(classData.filter(row=>row.体分類).map(row=>[row.名前,resolveV39BodyType(row.体分類)]));
const shapesByClass=new Map(classData.filter(row=>row.体型).map(row=>[row.名前,String(row.体型).trim()]));
const shapesBySpecies=new Map(enemyCatalogData.filter(row=>row.体型).map(row=>[row.種族名,String(row.体型).trim()]));
const shapesBySource=new Map(enemyCatalogData.filter(row=>row.ID&&row.体型).map(row=>[row.ID,String(row.体型).trim()]));

// Use catalog identity, never a player-edited display name.
export function resolveV39UnitBodyShape(unit){
  const species=unit?.fusionGrowth?.recipeName||unit?.fusionGrowth?.gachaCatalogName||unit?.strongFusionResultName
    ||unit?.summon?.catalogName||unit?.summonGrowth?.catalogName;
  const race=unit?.race??unit?.種族;
  return shapesBySpecies.get(species)||shapesBySource.get(unit?.sourceDefinitionId)
    ||shapesByClass.get(resolveV39RaceDefinition(race)?.className??race)||null;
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
