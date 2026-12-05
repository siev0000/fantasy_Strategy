import {classData} from './game-data-registry.js';
import {resolveV39RaceDefinition} from './v39-race-definitions.js';

const priority=['影体','霊体','精霊体','人造','合成','生体'];
const typesByAbilityClass=new Map(classData.filter(row=>row.体分類).map(row=>[row.名前,resolveV39BodyType(row.体分類)]));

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
