import config from "../../../config/v39-gacha-weather.json";

const {profiles,aliases,choices}=config;
const known=name=>Object.hasOwn(profiles,name)||Object.hasOwn(aliases,name);

export function gachaWeatherCondition(condition){
  const name=condition.replace(/^天候_/,"");
  return known(name)?name:null;
}

export function gachaWeatherChange(row,map){
  if(row?.行動!=="A")return null;
  const effects=String(row.効果??"").split(/[/／]/);
  // 極渦などの既存データでは「吹雪/凍結」。技名から天候を推測しない。
  const kind=effects.find(token=>token.startsWith("天候_"))?.slice(3)
    ??(effects.includes("天候変更")?row.天候:effects.includes("吹雪")?"吹雪":null);
  if(!kind||!known(kind)&&!Object.hasOwn(choices,kind))return null;
  const duration=String(row.効果時間??"").match(/^([1-9]\d*)t?$/i);
  if(!duration)return null;
  const options=kind==="選択"&&map?.grid?.[0]?.[0]==="砂漠"?[...choices.選択,"砂嵐"]:choices[kind];
  return {kind,options,turns:Number(duration[1]),weatherOnly:["戦場","自身","自分"].includes(row.対象)};
}

// Route field-only casts through the normal self-target AP, casting and CT path.
export function gachaWeatherCommand(row){
  return row.対象==="戦場"&&gachaWeatherChange(row)
    ?{...row,対象:"自身",範囲:"単体",射程:0}:row;
}

export function gachaWeatherAt(map){
  return map?.gachaWeather?.kind??map?.gachaBaseWeather??null;
}
