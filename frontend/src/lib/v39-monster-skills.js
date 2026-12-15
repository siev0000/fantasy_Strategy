import {getGameDataRows} from './game-data-registry.js';
import {isV39InvalidDataToken} from './v39-class-rules.js';

let skillsByResult;
export function getV39MonsterSkills(resultName){
  if(!resultName)return [];
  if(!skillsByResult){
    skillsByResult=new Map();
    for(const row of getGameDataRows('モンスター合成')){
      const result=row.合成結果?.trim();
      if(!result||!row.獲得スキル)continue;
      const skills=skillsByResult.get(result)??new Set();
      for(const name of String(row.獲得スキル).split(/[,、\n]/).map(value=>value.trim())){
        if(!isV39InvalidDataToken(name))skills.add(name);
      }
      skillsByResult.set(result,skills);
    }
  }
  return [...(skillsByResult.get(resultName)??[])];
}

export function getV39UnitMonsterSkills(unit){
  // Composite monsters often share a base race. Only use the result or summon identity.
  const result=unit.fusionGrowth?.recipeName||unit.fusionGrowth?.gachaCatalogName
    ||unit.summon?.catalogName||unit.summonGrowth?.catalogName
    ||((unit.gachaRarity||unit.summonGrowth||unit.summon||unit.id==='summon-preview')?unit.name:null);
  return getV39MonsterSkills(result);
}
