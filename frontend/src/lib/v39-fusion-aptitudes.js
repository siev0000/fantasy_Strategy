import aptitudeConfig from '../../../config/v39-gacha-fusion-aptitudes.json';
import {getGameDataRows} from './game-data-registry.js';

const aptitudeIdByName=new Map(Object.entries(aptitudeConfig.aptitudeDefinitions).map(([id,{name}])=>[name,id]));
const classesByName=new Map(getGameDataRows('クラス').map(row=>[row.名前,row]));
const hasSheetAptitudes=[...classesByName.values()].some(row=>Array.isArray(row.素養));
const resultNames=new Set(getGameDataRows('モンスター合成').map(row=>row.合成結果));

export function collectV39FusionAptitudes(classNames,result){
  const aptitudes=new Set();
  for(const name of classNames){
    const row=classesByName.get(name);
    if(!row)continue;
    const ids=hasSheetAptitudes
      ?(row.素養||[]).map(value=>aptitudeIdByName.get(value))
      :aptitudeConfig.unitNameAptitudes[name]||[];
    for(const id of ids)if(id)aptitudes.add(id);
  }
  if(resultNames.has(result)){
    for(const id of aptitudeConfig.unitNameAptitudes[result]||[])aptitudes.add(id);
  }
  return aptitudes;
}
